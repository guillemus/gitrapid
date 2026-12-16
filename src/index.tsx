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
    type Kind,
} from './github'
import { isMarkdown } from './lib/file-kind'
import { renderer, streamPage } from './renderer'
import { clearSessionId, getSessionId, pgSessionStore, setSessionId } from './sessions'
import {
    codeHref,
    CodePage,
    DirectoryCommits,
    FileError,
    FileInfo,
    FileViewer,
    parentDirs,
    RefList,
    TreePartial,
    type CodeParams,
    type FileView,
    type Listings,
} from './views/code'
import {
    CommitOptions,
    DiffError,
    DiffPage,
    ExpandedLines,
    type DiffParams,
    type ExpandParams,
} from './views/diff'
import { HomeLayout, RepoLayout } from './views/layout'
import {
    FilterOptions,
    isSort,
    listBase,
    ListPage,
    listTitle,
    threadHref,
    type ListParams,
} from './views/lists'
import { DashboardPage, OwnerPage } from './views/repos'
import { moreId, Queue, ThreadPage, TimelineItems, type ThreadParams } from './views/thread'
import { TokenPage } from './views/token'
import { Button, ErrorRecovery, Recovery } from './views/ui'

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
                ? 'GitHub rejected this token. Check its expiration or create a new one.'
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

// These end up in URLs and in GitHub queries, so only let real names through.
function repoParams(c: Context<AppEnv>) {
    const owner = c.req.param('owner') ?? ''
    const repo = c.req.param('repo') ?? ''
    if (!/^[\w-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) {
        throw new GitHubError(404, 'Repository not found')
    }
    return { owner, repo }
}

const kindParam = (c: Context): Kind => (c.req.param('kind') === 'pull' ? 'pull' : 'issue')
const pageParam = (c: Context) => Math.max(1, Number(c.req.query('page')) || 1)
const stateParam = (c: Context) => (c.req.query('state') === 'closed' ? 'closed' : 'open')

function codeParams(c: Context<AppEnv>): CodeParams {
    return {
        ...repoParams(c),
        ref: c.req.query('ref') || undefined,
        path: c.req.query('path')?.replace(/^\/+|\/+$/g, '') || undefined,
        view: c.req.query('view') === 'source' ? 'source' : undefined,
    }
}

function listParams(c: Context<AppEnv>, kind: Kind): ListParams {
    const sort = c.req.query('sort')
    return {
        ...repoParams(c),
        kind,
        state: stateParam(c),
        page: pageParam(c),
        sort: isSort(sort) ? sort : 'updated',
        q: c.req.query('q')?.trim() ?? '',
    }
}

const threadParams = (c: Context<AppEnv>, kind: Kind): ThreadParams => ({
    ...repoParams(c),
    kind,
    number: Number(c.req.param('number')),
})

function diffParams(c: Context<AppEnv>): DiffParams {
    const commit = c.req.query('commit') ?? ''
    return {
        ...threadParams(c, 'pull'),
        split: c.req.query('view') === 'split',
        commit: /^[0-9a-f]{7,40}$/.test(commit) ? commit : undefined,
    }
}

const entriesOf = (contents: Contents) => (contents.kind === 'dir' ? contents.entries : [])

function textView(file: FileContent): FileView {
    const { path, size } = file
    if (!file.content) {
        return file.encoding === 'none'
            ? { kind: 'large', path }
            : { kind: 'text', path, size, text: '' }
    }
    const text = decodeBase64(file.content)
    return text === null ? { kind: 'binary', path } : { kind: 'text', path, size, text }
}

// The selected path, or the README when nothing is selected.
async function loadFileView(gh: GitHub, p: CodeParams): Promise<FileView> {
    const { owner, repo, ref, path } = p
    if (!path) {
        const [readme, html] = await Promise.all([
            gh.readme(owner, repo, ref),
            p.view === 'source'
                ? null
                : gh.contentsHtml(owner, repo, undefined, ref).catch(() => null),
        ])
        if (!readme) {
            return { kind: 'none' }
        }
        return html !== null && isMarkdown(readme.path)
            ? { kind: 'markdown', path: readme.path, html }
            : textView(readme)
    }
    if (isMarkdown(path) && p.view !== 'source') {
        return { kind: 'markdown', path, html: await gh.contentsHtml(owner, repo, path, ref) }
    }
    const contents = await gh.contents(owner, repo, path, ref)
    return contents.kind === 'dir'
        ? { kind: 'dir', path, entries: contents.entries }
        : textView(contents.file)
}

// Data for the client script's palettes.

app.get('/_/repos', async (c) => {
    const q = c.req.query('q')
    const repos = q ? await c.var.gh.searchRepos(q) : await c.var.gh.myRepos(100)
    c.header('Cache-Control', 'private, max-age=60')
    return c.json(repos.map((repo) => ({ name: repo.full_name, avatar: repo.owner.avatar_url })))
})

app.get('/_/paths/:owner/:repo', async (c) => {
    const p = codeParams(c)
    c.header('Cache-Control', 'private, max-age=60')
    return c.json(await c.var.gh.paths(p.owner, p.repo, p.ref))
})

const imageTypes: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    avif: 'image/avif',
    svg: 'image/svg+xml',
}

// The file comes from anyone's repository, so the headers keep it from running as a page of ours.
app.get('/_/raw/:owner/:repo', async (c) => {
    const p = codeParams(c)
    const path = p.path ?? ''
    const res = await c.var.gh.rawContents(p.owner, p.repo, path, p.ref)
    const type = imageTypes[path.slice(path.lastIndexOf('.') + 1).toLowerCase()]
    return new Response(res.body, {
        headers: {
            'Content-Type': type ?? 'text/plain; charset=utf-8',
            'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'private, max-age=60',
        },
    })
})

app.get('/_/avatar/:login{[\\w-]+}', async (c) => {
    const size = Math.min(Number(c.req.query('s')) || 96, 96)
    const res = await fetch(`https://github.com/${c.req.param('login')}.png?size=${size}`)
    const type = res.headers.get('Content-Type') ?? ''
    if (!res.ok || !/^image\/(png|jpeg|gif|webp)$/.test(type)) {
        return c.body(null, 404)
    }
    return new Response(res.body, {
        headers: {
            'Content-Type': type,
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'private, max-age=86400, stale-while-revalidate=604800',
        },
    })
})

app.get('/_/go', (c) => {
    const input = (c.req.query('repo') ?? '')
        .trim()
        .replace(/^(https?:\/\/)?(www\.)?github\.com\//, '')
    const [owner, repo] = input.split('/').filter(Boolean)
    if (!owner) {
        return c.redirect('/')
    }
    const target = [owner, repo?.replace(/\.git$/, '')].filter((part) => part !== undefined)
    return c.redirect(`/${target.map(encodeURIComponent).join('/')}`)
})

// Datastar partials. They answer 200 even on errors, because Datastar ignores other statuses.

const Failed = (props: { id?: string; class?: string }) => (
    <p id={props.id} class={`px-3 py-2 text-[13px] text-red ${props.class ?? ''}`}>
        Could not load this. Reload the page to try again.
    </p>
)

app.get('/_/tree/:owner/:repo', async (c) => {
    const p = codeParams(c)
    const dir = p.path ?? ''
    const props = {
        p,
        dir,
        depth: Number(c.req.query('depth')) || 0,
        selected: c.req.query('selected') === '1',
    }
    try {
        const contents = await c.var.gh.contents(p.owner, p.repo, dir, p.ref)
        return await c.html(<TreePartial {...props} entries={entriesOf(contents)} />)
    } catch (error) {
        return c.html(<TreePartial {...props} entries={[]} error={error} />)
    }
})

app.get('/_/file/:owner/:repo', async (c) => {
    const p = codeParams(c)
    try {
        return await c.html(<FileViewer p={p} view={await loadFileView(c.var.gh, p)} />)
    } catch (error) {
        return c.html(<FileError p={p} error={error} />)
    }
})

app.get('/_/refs/:owner/:repo', async (c) => {
    const p = codeParams(c)
    const id = c.req.query('id') === 'mobile' ? 'mobile' : 'side'
    const kind = c.req.query('kind') === 'tags' ? 'tags' : 'branches'
    const q = c.req.query('q') ?? ''
    try {
        const { refs, defaultBranch } = await c.var.gh.refs(p.owner, p.repo, kind, q)
        return await c.html(
            <RefList
                p={p}
                id={id}
                kind={kind}
                refs={refs}
                current={c.req.query('current') ?? ''}
                defaultBranch={defaultBranch}
            />,
        )
    } catch {
        return c.html(
            <p id={`refs-${id}-${kind}`} class="py-2.5 text-center text-[13px] text-red">
                Could not load the {kind}
            </p>,
        )
    }
})

const MAX_DIRECTORY_COMMITS = 100

app.get('/_/commits/:owner/:repo', async (c) => {
    const p = codeParams(c)
    const path = p.path ?? ''
    const gh = c.var.gh
    const [latest, commits] = await Promise.all([
        gh.lastCommits(p.owner, p.repo, p.ref, [path]).catch(() => null),
        gh
            .contents(p.owner, p.repo, path, p.ref)
            .then((contents) =>
                gh.lastCommits(
                    p.owner,
                    p.repo,
                    p.ref,
                    entriesOf(contents)
                        .map((entry) => entry.path)
                        .slice(0, MAX_DIRECTORY_COMMITS),
                ),
            )
            .catch(() => null),
    ])
    return c.html(
        <DirectoryCommits
            p={p}
            path={path}
            latest={latest?.get(path)}
            commits={commits ?? new Map()}
        />,
    )
})

app.get('/_/info/:owner/:repo', async (c) => {
    const p = codeParams(c)
    const path = p.path ?? ''
    const [references, commits] = await Promise.all([
        // Code search allows few requests per minute. Without it the group just isn't there.
        c.var.gh.referencedBy(p.owner, p.repo, path).catch(() => []),
        c.var.gh.lastCommits(p.owner, p.repo, p.ref, [path]).catch(() => null),
    ])
    return c.html(<FileInfo p={p} references={references} commit={commits?.get(path)} />)
})

app.get('/_/filters/:owner/:repo/:kind', async (c) => {
    const p = listParams(c, kindParam(c))
    const gh = c.var.gh
    // The list page has two of these menus, one for each screen size.
    c.header('datastar-selector', '.filter-options')
    try {
        const options =
            p.kind === 'issue'
                ? (await gh.labelFilters(p.owner, p.repo, p.state)).map((label) => ({ label }))
                : (await gh.pullFilters(p.owner, p.repo, p.state)).map((review) => ({ review }))
        return await c.html(<FilterOptions p={p} options={options} />)
    } catch {
        return c.html(<Failed class="filter-options" />)
    }
})

const QUEUE_SIZE = 20

app.get('/_/queue/:owner/:repo/:kind/:number{[0-9]+}', async (c) => {
    const p = threadParams(c, kindParam(c))
    const state = stateParam(c)
    const { items } = await c.var.gh
        .threads(p.owner, p.repo, p.kind, state, { first: QUEUE_SIZE })
        .catch(() => ({ items: null }))
    return c.html(<Queue p={p} state={state} items={items} />)
})

app.get('/_/timeline/:owner/:repo/:kind/:number{[0-9]+}', async (c) => {
    const p = threadParams(c, kindParam(c))
    const after = c.req.query('after') ?? ''
    const id = moreId(after)
    try {
        const timeline = await c.var.gh.timeline(p.owner, p.repo, p.kind, p.number, after)
        return await c.html(
            <div id={id}>
                <TimelineItems p={p} timeline={timeline} left={Number(c.req.query('left')) || 0} />
            </div>,
        )
    } catch {
        return c.html(<Failed id={id} />)
    }
})

app.get('/_/commit-options/:owner/:repo/:number{[0-9]+}', async (c) => {
    const p = diffParams(c)
    try {
        const { commits } = await c.var.gh.commits(p.owner, p.repo, p.number)
        return await c.html(<CommitOptions p={p} commits={commits} />)
    } catch {
        return c.html(<Failed id="commit-options" />)
    }
})

app.get('/_/expand/:owner/:repo/:number{[0-9]+}', async (c) => {
    const p = diffParams(c)
    const query = c.req.query()
    const params: ExpandParams = {
        p,
        path: query.path ?? '',
        sha: query.sha ?? '',
        from: Number(query.from) || 1,
        to: Number(query.to) || 0,
        offset: Number(query.offset) || 0,
        range: query.range ?? '',
        section: query.section ?? '',
    }
    try {
        const res = await c.var.gh.rawContents(p.owner, p.repo, params.path, params.sha)
        return await c.html(<ExpandedLines {...params} text={await res.text()} />)
    } catch {
        return c.html(<DiffError path={params.path} to={params.to} />)
    }
})

// Pages start every request at once and stream in document order (see `streamPage`).

// Marks a promise as handled; whoever awaits it still sees the rejection.
function started<T>(promise: Promise<T>) {
    promise.catch(() => {})
    return promise
}

app.get('/', (c) => {
    const repos = started(c.var.gh.myRepos(6))
    return streamPage(c, <DashboardPage session={c.var.session} repos={repos} />, 'Repositories')
})

app.get('/:owner', (c) => {
    const owner = c.req.param('owner')
    if (!/^[\w-]+$/.test(owner)) {
        return c.notFound()
    }
    const page = pageParam(c)
    const { session, gh } = c.var
    const isViewer = owner.toLowerCase() === session.login.toLowerCase()
    const result = started(gh.ownerRepos(owner, page, isViewer))
    return streamPage(
        c,
        <OwnerPage session={session} owner={owner} page={page} result={result} />,
        owner,
    )
})

app.get('/:owner/:repo', (c) => {
    const p = codeParams(c)
    const gh = c.var.gh
    const dirs = ['', ...parentDirs(p.path)]
    const info = started(gh.repoInfo(p.owner, p.repo))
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
            gitRef={p.ref}
            tab="code"
            info={info}
            githubUrl={githubUrl}
        >
            <CodePage p={p} info={info} listings={listings} file={file} />
        </RepoLayout>,
        p.path ? `${p.path} · ${p.owner}/${p.repo}` : `${p.owner}/${p.repo}`,
    )
})

// GitHub-style URLs: the ref and the path can both contain slashes, so match against the real refs.
app.get('/:owner/:repo/:kind{blob|tree}/:rest{.+}', async (c) => {
    const { owner, repo } = repoParams(c)
    const segments = c.req.param('rest').split('/').filter(Boolean).map(decodeURIComponent)
    // Commit hashes aren't refs, so without a match the first segment is the ref.
    const length = (await c.var.gh.resolveRef(owner, repo, segments).catch(() => 0)) || 1
    const ref = segments.slice(0, length).join('/')
    const path = segments.slice(length).join('/')
    return c.redirect(
        codeHref({ owner, repo, ref: ref === 'HEAD' ? undefined : ref }, path || undefined),
    )
})

function listRoute(kind: Kind) {
    return (c: Context<AppEnv>) => {
        const p = listParams(c, kind)
        const gh = c.var.gh
        const info = started(gh.repoInfo(p.owner, p.repo))
        const result = started(gh.threads(p.owner, p.repo, kind, p.state, p))

        return streamPage(
            c,
            <RepoLayout
                session={c.var.session}
                owner={p.owner}
                repo={p.repo}
                tab={kind === 'pull' ? 'pulls' : 'issues'}
                info={info}
                githubUrl={`https://github.com${listBase(p)}`}
            >
                <ListPage p={p} info={info} result={result} />
            </RepoLayout>,
            `${listTitle(kind)} · ${p.owner}/${p.repo}`,
        )
    }
}

app.get('/:owner/:repo/pulls', listRoute('pull'))
app.get('/:owner/:repo/issues', listRoute('issue'))

function threadRoute(kind: Kind, tab: 'conversation' | 'commits') {
    return (c: Context<AppEnv>) => {
        const p = threadParams(c, kind)
        const gh = c.var.gh
        const info = started(gh.repoInfo(p.owner, p.repo))
        const thread = started(gh.thread(p.owner, p.repo, kind, p.number))
        const commits =
            tab === 'commits' ? started(gh.commits(p.owner, p.repo, p.number)) : undefined
        const queue = started(
            thread.then(async ({ state }) => {
                const side = state === 'open' || state === 'draft' ? 'open' : 'closed'
                return (await gh.threads(p.owner, p.repo, kind, side, { first: QUEUE_SIZE })).items
            }),
        )

        return streamPage(
            c,
            <RepoLayout
                session={c.var.session}
                owner={p.owner}
                repo={p.repo}
                tab={kind === 'pull' ? 'pulls' : 'issues'}
                info={info}
                githubUrl={`https://github.com${threadHref(p.owner, p.repo, p)}`}
            >
                <ThreadPage p={p} tab={tab} thread={thread} queue={queue} commits={commits} />
            </RepoLayout>,
            `#${p.number} · ${p.owner}/${p.repo}`,
        )
    }
}

app.get('/:owner/:repo/issues/:number{[0-9]+}', threadRoute('issue', 'conversation'))
app.get('/:owner/:repo/pull/:number{[0-9]+}', threadRoute('pull', 'conversation'))
app.get('/:owner/:repo/pull/:number{[0-9]+}/commits', threadRoute('pull', 'commits'))

app.get('/:owner/:repo/pull/:number{[0-9]+}/files', (c) => {
    const p = diffParams(c)
    const { owner, repo, number, commit } = p
    const gh = c.var.gh
    const info = started(gh.repoInfo(owner, repo))
    const thread = started(gh.thread(owner, repo, 'pull', number))
    const files = started(
        commit
            ? gh.commitFiles(owner, repo, commit)
            : gh.pullFiles(
                  owner,
                  repo,
                  number,
                  thread.then(({ pull }) => pull?.changedFiles ?? 0),
              ),
    )
    // Threads sit on lines of the whole diff, which a single commit doesn't have.
    const threads = commit ? Promise.resolve([]) : started(gh.diffThreads(owner, repo, number))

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
            <DiffPage p={p} thread={thread} files={files} threads={threads} />
        </RepoLayout>,
        `Files · #${number} · ${owner}/${repo}`,
    )
})

app.notFound((c) => {
    c.status(404)
    return c.render(
        <HomeLayout session={c.var.session} label="Repositories">
            <Recovery
                icon="search-x"
                title="Page not found"
                message="Check the address, or start from your repositories."
            >
                <Button icon="book-marked" href="/">
                    My repositories
                </Button>
            </Recovery>
        </HomeLayout>,
        { title: 'Not found' },
    )
})

app.onError((error, c) => {
    if (error instanceof HTTPException) {
        return error.getResponse()
    }
    console.error(error)
    c.status(error instanceof GitHubError ? (error.status as 400) : 500)
    if (c.req.path.startsWith('/_/')) {
        return c.text(error.message)
    }
    // Signing in fails before there is a session.
    const session = c.get('session') as AppEnv['Variables']['session'] | undefined
    const content = <ErrorRecovery error={error} />
    return c.render(
        session ? (
            <HomeLayout session={session} label="Repositories">
                {content}
            </HomeLayout>
        ) : (
            <div>{content}</div>
        ),
        { title: 'Error' },
    )
})

export default app
