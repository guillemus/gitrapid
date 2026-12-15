import { Hono, type Context } from 'hono'
import { csrf } from 'hono/csrf'
import { HTTPException } from 'hono/http-exception'
import type { AppEnv } from './app-env'
import { connect } from './db'
import {
    decodeBase64,
    github,
    GitHubError,
    type Contents,
    type FileContent,
    type GitHub,
} from './github'
import { renderer, streamPage } from './renderer'
import { clearSessionId, getSessionId, pgSessionStore, setSessionId } from './sessions'
import {
    codeHref,
    CodePage,
    FileViewer,
    parentDirs,
    TreePartial,
    type CodeParams,
    type FileView,
    type Listings,
} from './views/code'
import { Conversation, DetailLayout, type Detail, type TimelineComment } from './views/conversation'
import { DiffViewer } from './views/diff'
import { ListPage } from './views/lists'
import { RepoLayout } from './views/repo-layout'
import { DashboardPage, OwnerPage } from './views/repos'
import { TokenPage } from './views/token'
import { Await, ErrorBox, PageContainer } from './views/ui'

const app = new Hono<AppEnv>()

app.use(async (c, next) => {
    const sql = connect(c.env.HYPERDRIVE.connectionString)
    c.set('store', pgSessionStore(sql))
    try {
        await next()
    } finally {
        c.executionCtx.waitUntil(sql.end())
    }
})
app.use(csrf())
app.use(renderer)

app.get('/favicon.ico', (c) => c.redirect('/favicon.png', 301))

function safeNext(next: unknown) {
    return typeof next === 'string' &&
        next.startsWith('/') &&
        !next.startsWith('//') &&
        !next.startsWith('/\\')
        ? next
        : '/'
}

app.post('/_/token', async (c) => {
    const body = await c.req.parseBody()
    const token = typeof body.token === 'string' ? body.token.trim() : ''
    const next = safeNext(body.next)

    let user
    try {
        user = await github(token).viewer()
    } catch (error) {
        const message =
            error instanceof GitHubError && error.status === 401
                ? 'GitHub rejected that token.'
                : `Could not check the token: ${String(error)}`
        c.status(400)
        return c.render(<TokenPage next={next} error={message} />, {
            title: 'Sign in',
        })
    }

    const id = crypto.randomUUID()
    await c.var.store.set(id, { token, login: user.login, name: user.name })
    setSessionId(c, id)
    return c.redirect(next, 303)
})

app.post('/_/logout', async (c) => {
    const id = getSessionId(c)
    if (id) {
        await c.var.store.delete(id)
    }
    clearSessionId(c)
    return c.redirect('/', 303)
})

app.use(async (c, next) => {
    const id = getSessionId(c)
    const session = id ? await c.var.store.get(id) : null

    if (!session) {
        if (c.req.path.startsWith('/_/')) {
            return c.text('Not signed in', 401)
        }
        const url = new URL(c.req.url)
        return c.render(<TokenPage next={url.pathname + url.search} />, {
            title: 'Sign in',
        })
    }

    c.set('session', session)
    c.set('gh', github(session.token))
    await next()
})

const pageParam = (c: Context) => Math.max(1, Number(c.req.query('page')) || 1)

const stateParam = (c: Context) => (c.req.query('state') === 'closed' ? 'closed' : 'open')

function entriesOf(contents: Contents) {
    return contents.kind === 'dir' ? contents.entries : []
}

function fileView(p: CodeParams, file: FileContent): FileView {
    const tooLarge = !file.content && file.encoding === 'none'
    return {
        kind: 'file',
        path: file.path,
        tooLarge,
        text: file.content ? decodeBase64(file.content) : tooLarge ? null : '',
        githubUrl: `https://github.com/${p.owner}/${p.repo}/blob/${p.ref ?? 'HEAD'}/${file.path}`,
    }
}

// The selected path, or the README when nothing is selected.
async function loadFileView(gh: GitHub, p: CodeParams): Promise<FileView> {
    if (!p.path) {
        const readme = await gh.readme(p.owner, p.repo, p.ref)
        return readme ? fileView(p, readme) : { kind: 'none' }
    }
    const contents = await gh.contents(p.owner, p.repo, p.path, p.ref)
    return contents.kind === 'dir'
        ? { kind: 'dir', path: p.path, entries: contents.entries }
        : fileView(p, contents.file)
}

function codeParams(c: Context<AppEnv>): CodeParams {
    return {
        owner: c.req.param('owner') ?? '',
        repo: c.req.param('repo') ?? '',
        ref: c.req.query('ref') || undefined,
        path: c.req.query('path')?.replace(/^\/+|\/+$/g, '') || undefined,
    }
}

const COMMENT_PAGES = 10

// Fetches the first page alongside `total`, then the rest in parallel.
async function allPages<T>(
    total: Promise<number>,
    fetch: (page: number) => Promise<T[]>,
): Promise<{ items: T[]; truncated: boolean }> {
    const [first, count] = await Promise.all([fetch(1), total])
    const pages = Math.ceil(count / 100)
    const rest = await Promise.all(
        Array.from({ length: Math.min(pages, COMMENT_PAGES) - 1 }, (_, i) => fetch(i + 2)),
    )
    return { items: [first, ...rest].flat(), truncated: pages > COMMENT_PAGES }
}

async function loadComments(
    gh: GitHub,
    owner: string,
    repo: string,
    number: number,
    detail: Promise<Detail>,
) {
    const [issueComments, reviewComments] = await Promise.all([
        allPages(
            detail.then((d) => d.data.comments ?? 0),
            (page) => gh.issueComments(owner, repo, number, page),
        ),
        allPages(
            detail.then((d) => (d.kind === 'pull' ? (d.data.review_comments ?? 0) : 0)),
            (page) =>
                detail.then((d) =>
                    d.kind === 'pull' ? gh.reviewComments(owner, repo, number, page) : [],
                ),
        ),
    ])

    const comments: TimelineComment[] = [
        ...issueComments.items.map((c) => ({
            kind: 'issue' as const,
            id: c.id,
            body: c.body ?? '',
            created_at: c.created_at,
            user: c.user,
        })),
        ...reviewComments.items.map((c) => ({
            kind: 'review' as const,
            id: c.id,
            body: c.body ?? '',
            created_at: c.created_at,
            user: c.user,
            path: c.path,
            line: c.line,
            diff_hunk: c.diff_hunk,
        })),
    ].sort((a, b) => a.created_at.localeCompare(b.created_at))

    return { comments, truncated: issueComments.truncated || reviewComments.truncated }
}

// Datastar partials. They answer 200 even on errors, because Datastar ignores other statuses.

app.get('/_/go', (c) => {
    const input = (c.req.query('repo') ?? '')
        .trim()
        .replace(/^(https?:\/\/)?(www\.)?github\.com\//, '')
    const [owner, repo] = input.split('/').filter(Boolean)
    if (!owner) {
        return c.redirect('/')
    }
    return c.redirect(repo ? `/${owner}/${repo}` : `/${owner}`)
})

app.get('/_/tree/:owner/:repo', async (c) => {
    const p = codeParams(c)
    const dir = p.path ?? ''
    const depth = Number(c.req.query('depth')) || 0
    try {
        const contents = await c.var.gh.contents(p.owner, p.repo, dir, p.ref)
        return await c.html(
            <TreePartial p={p} dir={dir} depth={depth} entries={entriesOf(contents)} />,
        )
    } catch (error) {
        return c.html(<TreePartial p={p} dir={dir} depth={depth} entries={[]} error={error} />)
    }
})

app.get('/_/file/:owner/:repo', async (c) => {
    const p = codeParams(c)
    try {
        return await c.html(<FileViewer view={await loadFileView(c.var.gh, p)} />)
    } catch (error) {
        return c.html(
            <div id="file-viewer" class="min-w-0 flex-1 p-6">
                <ErrorBox error={error} />
            </div>,
        )
    }
})

// Pages start every request at once and stream in document order (see `streamPage`).

// Marks a promise as handled; whoever awaits it still sees the rejection.
function started<T>(promise: Promise<T>) {
    promise.catch(() => {})
    return promise
}

app.get('/', (c) => {
    const repos = started(c.var.gh.myRepos())
    return streamPage(c, <DashboardPage session={c.var.session} repos={repos} />, 'Dashboard')
})

app.get('/:owner', (c) => {
    const owner = c.req.param('owner')
    const page = pageParam(c)
    const repos = started(c.var.gh.ownerRepos(owner, page))
    return streamPage(
        c,
        <OwnerPage session={c.var.session} owner={owner} page={page} repos={repos} />,
        owner,
    )
})

app.get('/:owner/:repo', (c) => {
    const p = codeParams(c)
    const gh = c.var.gh
    const dirs = ['', ...parentDirs(p.path)]
    const info = started(gh.repoInfo(p.owner, p.repo))
    const refs = started(gh.refs(p.owner, p.repo))
    const file = started(loadFileView(gh, p))
    const listings = started(
        Promise.all(dirs.map((dir) => gh.contents(p.owner, p.repo, dir, p.ref))).then(
            async (contents) => {
                const map: Listings = new Map(
                    contents.map((dirContents, i) => [dirs[i] ?? '', entriesOf(dirContents)]),
                )
                const target = await file.catch(() => null)
                if (target?.kind === 'dir') {
                    map.set(target.path, target.entries)
                }
                return map
            },
        ),
    )

    const githubUrl =
        p.ref || p.path
            ? `https://github.com/${p.owner}/${p.repo}/tree/${p.ref ?? 'HEAD'}/${p.path ?? ''}`
            : `https://github.com/${p.owner}/${p.repo}`

    return streamPage(
        c,
        <RepoLayout
            session={c.var.session}
            owner={p.owner}
            repo={p.repo}
            tab="code"
            info={info}
            githubUrl={githubUrl}
        >
            <CodePage p={p} info={info} refs={refs} listings={listings} file={file} />
        </RepoLayout>,
        p.path ? `${p.path} · ${p.owner}/${p.repo}` : `${p.owner}/${p.repo}`,
    )
})

// GitHub-style URLs: the ref and the path can both contain slashes, so match against the real refs.
app.get('/:owner/:repo/:kind{blob|tree}/:rest{.+}', async (c) => {
    const { owner, repo, rest } = c.req.param()
    const segments = rest.split('/').filter(Boolean).map(decodeURIComponent)

    let ref = segments[0]
    let path = segments.slice(1).join('/')
    try {
        const refs = await c.var.gh.refs(owner, repo)
        const all = new Set([...refs.branches, ...refs.tags])
        for (let i = segments.length; i >= 1; i--) {
            const candidate = segments.slice(0, i).join('/')
            if (all.has(candidate)) {
                ref = candidate
                path = segments.slice(i).join('/')
                break
            }
        }
    } catch {
        // Fall back to treating the first segment as the ref.
    }

    return c.redirect(codeHref({ owner, repo, ref }, path || undefined))
})

function listRoute(kind: 'pull' | 'issue') {
    return (c: Context<AppEnv>) => {
        const owner = c.req.param('owner') ?? ''
        const repo = c.req.param('repo') ?? ''
        const state = stateParam(c)
        const page = pageParam(c)
        const gh = c.var.gh
        const tab = kind === 'pull' ? 'pulls' : 'issues'
        const info = started(gh.repoInfo(owner, repo))
        const items = started(
            (kind === 'pull'
                ? gh.pulls(owner, repo, state, page)
                : gh.issues(owner, repo, state, page)
            ).then((items) => ({
                items: items.filter((i) => kind === 'pull' || !('pull_request' in i)),
                hasNext: items.length === 25,
            })),
        )

        return streamPage(
            c,
            <RepoLayout
                session={c.var.session}
                owner={owner}
                repo={repo}
                tab={tab}
                info={info}
                githubUrl={`https://github.com/${owner}/${repo}/${tab}`}
            >
                <ListPage
                    kind={kind}
                    owner={owner}
                    repo={repo}
                    state={state}
                    page={page}
                    items={items}
                />
            </RepoLayout>,
            `${kind === 'pull' ? 'Pull requests' : 'Issues'} · ${owner}/${repo}`,
        )
    }
}

app.get('/:owner/:repo/pulls', listRoute('pull'))
app.get('/:owner/:repo/issues', listRoute('issue'))

function conversationRoute(kind: 'pull' | 'issue') {
    return (c: Context<AppEnv>) => {
        const owner = c.req.param('owner') ?? ''
        const repo = c.req.param('repo') ?? ''
        const number = Number(c.req.param('number'))
        const gh = c.var.gh
        const info = started(gh.repoInfo(owner, repo))
        const detail: Promise<Detail> = started(
            kind === 'pull'
                ? gh.pull(owner, repo, number).then((data) => ({ kind, data }))
                : gh.issue(owner, repo, number).then((data) => ({ kind, data })),
        )
        const comments = started(loadComments(gh, owner, repo, number, detail))
        const githubUrl = `https://github.com/${owner}/${repo}/${kind === 'pull' ? 'pull' : 'issues'}/${number}`

        return streamPage(
            c,
            <RepoLayout
                session={c.var.session}
                owner={owner}
                repo={repo}
                tab={kind === 'pull' ? 'pulls' : 'issues'}
                info={info}
                githubUrl={githubUrl}
            >
                <DetailLayout
                    detail={detail}
                    owner={owner}
                    repo={repo}
                    tab={kind === 'pull' ? 'conversation' : undefined}
                >
                    <Conversation detail={detail} comments={comments} githubUrl={githubUrl} />
                </DetailLayout>
            </RepoLayout>,
            `#${number} · ${owner}/${repo}`,
        )
    }
}

app.get('/:owner/:repo/pull/:number{[0-9]+}', conversationRoute('pull'))
app.get('/:owner/:repo/issues/:number{[0-9]+}', conversationRoute('issue'))

app.get('/:owner/:repo/pull/:number{[0-9]+}/files', (c) => {
    const { owner, repo } = c.req.param()
    const number = Number(c.req.param('number'))
    const gh = c.var.gh
    const info = started(gh.repoInfo(owner, repo))
    const pull = started(gh.pull(owner, repo, number))
    const files = started(
        pull.then((pr) => gh.pullFiles(owner, repo, number, pr.changed_files ?? 0)),
    )

    return streamPage(
        c,
        <RepoLayout
            session={c.var.session}
            owner={owner}
            repo={repo}
            tab="pulls"
            info={info}
            githubUrl={`https://github.com/${owner}/${repo}/pull/${number}/files`}
        >
            <DetailLayout
                detail={pull.then((data) => ({ kind: 'pull' as const, data }))}
                owner={owner}
                repo={repo}
                tab="files"
            >
                {/* The header above already shows a failed pull request. */}
                <Await
                    promise={pull.then(
                        () => files,
                        () => null,
                    )}
                    render={(files) => files && <DiffViewer files={files} />}
                />
            </DetailLayout>
        </RepoLayout>,
        `Files · #${number} · ${owner}/${repo}`,
    )
})

app.notFound((c) => {
    c.status(404)
    return c.render(
        <PageContainer>
            <div class="py-16 text-center">
                <h1 class="mb-2 text-2xl font-semibold">Page not found</h1>
                <a href="/" class="text-link hover:underline">
                    Back to dashboard
                </a>
            </div>
        </PageContainer>,
        { title: 'Not found' },
    )
})

app.onError((error, c) => {
    if (error instanceof HTTPException) {
        return error.getResponse()
    }
    console.error(error)
    c.status(error instanceof GitHubError ? (error.status as 400) : 500)
    return c.render(
        <PageContainer>
            <ErrorBox error={error} />
            <a href="/" class="mx-4 text-link hover:underline">
                Back to dashboard
            </a>
        </PageContainer>,
        { title: 'Error' },
    )
})

export default app
