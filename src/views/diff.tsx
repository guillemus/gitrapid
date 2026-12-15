import type { Commit, DiffThread, PRFile, Thread } from '../github'
import { parseHunks, type DiffLine, type Hunk } from '../lib/diff'
import { isImage } from '../lib/file-kind'
import { cx, domId, formatRelativeTime, plural, withQuery } from '../lib/format'
import { BackBar, codeHref } from './code'
import { FileIcon, Icon } from './icons'
import { threadHref } from './lists'
import { patchId, PatchLines, withTokens } from './patch'
import { Html, PostMenu, ThreadTabs, type ThreadParams } from './thread'
import {
    Await,
    ChangeMeter,
    Chip,
    CopyButton,
    ErrorRecovery,
    GitHubButton,
    Keycap,
    loginOf,
    Menu,
    menuItem,
    MenuLink,
    Person,
    Segments,
    StatePill,
} from './ui'

export type DiffParams = ThreadParams & { split: boolean; commit?: string }

const filesHref = (p: DiffParams, change: Partial<Pick<DiffParams, 'split' | 'commit'>> = {}) => {
    const next = { ...p, ...change }
    return withQuery(`${threadHref(p.owner, p.repo, p)}/files`, {
        view: next.split ? 'split' : undefined,
        commit: next.commit,
    })
}

// Coloring a huge diff would use up the Worker's CPU time, so the files past this stay plain.
const MAX_COLORED = 400_000

const Counts = ({ file }: { file: PRFile }) =>
    file.patch === undefined && file.additions + file.deletions === 0 ? (
        <Chip>{file.status === 'renamed' ? 'Renamed' : 'Binary'}</Chip>
    ) : (
        <span class="flex shrink-0 gap-2 font-mono text-xs leading-[17px] font-[530]">
            <span class="text-green">+{file.additions}</span>
            <span class="text-red">−{file.deletions}</span>
        </span>
    )

function FilesPane({ files, threads }: { files: PRFile[]; threads: number }) {
    return (
        <aside
            class="side sticky top-16 hidden h-[calc(100dvh-64px)] w-[260px] shrink-0 flex-col border-r border-border bg-sidebar px-[15px] md:flex xl:w-[312px]"
            data-signals="{file_query: ''}"
        >
            <div class="flex h-[55px] shrink-0 items-center gap-2 text-[15px] leading-[22px] font-[610]">
                <Icon name="files" class="text-secondary-foreground" />
                <h2 class="flex-1">Files changed</h2>
                <span class="text-[13px] font-[550] text-muted-foreground">{files.length}</span>
            </div>
            <label class="flex h-[34px] shrink-0 items-center gap-2 rounded-[7px] border border-border bg-background px-[9px] focus-within:border-primary">
                <Icon name="search" size={15} class="text-muted-foreground" />
                <input
                    data-bind="file_query"
                    data-search="true"
                    autocomplete="off"
                    placeholder="Filter files"
                    aria-label="Filter files"
                    class="min-w-0 flex-1 bg-transparent text-[13px] leading-[19px] outline-none"
                />
                <Keycap>/</Keycap>
            </label>
            <nav class="-mx-[15px] mt-3.5 flex min-h-0 flex-1 flex-col gap-[7px] overflow-y-auto px-[15px] pb-3">
                {files.map((file, i) => {
                    const slash = file.filename.lastIndexOf('/') + 1
                    return (
                        <a
                            href={`#${patchId(file.filename)}`}
                            data-file={file.filename}
                            data-show="el.dataset.file.toLowerCase().includes($file_query.toLowerCase())"
                            aria-current={i === 0 ? 'true' : undefined}
                            title={file.filename}
                            class="flex min-h-[43px] items-center gap-2 rounded-md border-l-[3px] border-transparent px-2.5 text-[13px] leading-[19px] font-[480] text-secondary-foreground hover:bg-muted aria-[current]:border-primary aria-[current]:bg-accent aria-[current]:font-[550] aria-[current]:text-primary"
                        >
                            <FileIcon path={file.filename} />
                            <span class="flex min-w-0 flex-1">
                                <span class="truncate">{file.filename.slice(0, slash)}</span>
                                <span class="max-w-full shrink-0 truncate">
                                    {file.filename.slice(slash)}
                                </span>
                            </span>
                            <Counts file={file} />
                        </a>
                    )
                })}
            </nav>
            {threads > 0 && (
                <button
                    type="button"
                    data-next-thread="1"
                    class="flex h-14 shrink-0 items-center gap-2.5 border-t border-border text-left text-sm leading-5 font-[560] text-secondary-foreground hover:text-foreground"
                >
                    <Icon name="messages-square" class="text-muted-foreground" />
                    <span class="flex-1">Review threads</span>
                    <Chip>{threads}</Chip>
                </button>
            )}
        </aside>
    )
}

function ReviewThread({ thread }: { thread: DiffThread }) {
    const [first, ...replies] = thread.comments
    if (!first) {
        return null
    }
    return (
        <div
            class="thread-row scroll-mt-32 border-y border-border bg-background py-3 font-sans whitespace-normal"
            data-thread={thread.id}
        >
            <div class="sticky left-0 flex w-full max-w-[min(902px,100vw)] flex-col gap-3 px-[18px] md:pr-6 md:pl-[104px]">
                {thread.line === null && (
                    <p class="text-xs text-muted-foreground">
                        On a line that is no longer in the diff
                    </p>
                )}
                <div class="flex flex-col gap-[11px] rounded-lg border border-border px-[19px] py-[15px]">
                    <div class="flex items-center gap-2.5 text-sm leading-5">
                        <Person actor={first.author} size={25} />
                        <span class="truncate font-semibold">{loginOf(first.author)}</span>
                        <span class="flex-1 text-[13px] leading-[19px] whitespace-nowrap text-muted-foreground">
                            {formatRelativeTime(first.createdAt)}
                        </span>
                        <PostMenu url={first.url} />
                    </div>
                    <div class="[&_.markdown]:text-sm [&_.markdown]:leading-[22px]">
                        <Html html={first.bodyHTML} />
                    </div>
                </div>
                {replies.map((reply, i) => (
                    <div class="flex items-start gap-[9px] px-[19px] text-sm leading-6">
                        <Person actor={reply.author} size={24} />
                        <span
                            class="shrink-0 font-[590]"
                            title={formatRelativeTime(reply.createdAt)}
                        >
                            {loginOf(reply.author)}
                        </span>
                        <div class="min-w-0 flex-1 [&_.markdown]:text-sm">
                            <Html html={reply.bodyHTML} />
                        </div>
                        {thread.isResolved && i === replies.length - 1 && <Resolved />}
                    </div>
                ))}
                {thread.isResolved && replies.length === 0 && (
                    <span class="flex items-center gap-2 px-[19px] text-[13px] text-green">
                        <Resolved /> Resolved
                    </span>
                )}
            </div>
        </div>
    )
}

const Resolved = () => (
    <span class="mt-1 shrink-0 text-green" title="Resolved">
        <Icon name="check-check" />
    </span>
)

export type ExpandParams = {
    p: DiffParams
    path: string
    sha: string
    /** The hidden lines, in the new file. */
    from: number
    to: number
    /** How far the same line is in the old file. */
    offset: number
    range: string
    section: string
}

export const EXPAND_LINES = 40

const hunkId = (path: string, to: number) => `${domId('hunk-', path)}-${to}`

/** The blue row over a hunk. It opens the lines hidden between this hunk and the one before. */
export function HunkHeader(props: ExpandParams) {
    const { p, path, from, to } = props
    const hidden = to - from + 1
    const url = withQuery(`/_/expand/${p.owner}/${p.repo}/${p.number}`, {
        path,
        sha: props.sha,
        from,
        to,
        offset: props.offset,
        range: props.range,
        section: props.section,
        view: p.split ? 'split' : undefined,
    })
    const content = (
        <>
            <span class="sticky left-0 flex w-[38px] shrink-0 justify-center bg-accent">
                {hidden > 0 && <Icon name="unfold-vertical" size={15} />}
            </span>
            <span>
                {props.range}
                <span class="max-md:hidden">
                    {'   '}
                    {props.section}
                </span>
            </span>
        </>
    )
    const classes =
        'flex h-[33px] w-full items-center gap-5 bg-accent pr-5 text-left text-xs leading-[17px] font-medium whitespace-pre text-primary'

    return (
        <div id={hunkId(path, to)}>
            {hidden > 0 ? (
                <button
                    type="button"
                    class={cx(classes, 'hover:brightness-97')}
                    data-url={url}
                    data-on:click="@get(el.dataset.url)"
                    title={`Show ${plural(Math.min(hidden, EXPAND_LINES), 'hidden line')}`}
                >
                    {content}
                </button>
            ) : (
                <div class={classes}>{content}</div>
            )}
        </div>
    )
}

export function ExpandedLines(props: ExpandParams & { text: string }) {
    const { p, path, from, to, offset } = props
    const start = Math.max(from, to - EXPAND_LINES + 1)
    const lines = props.text
        .split('\n')
        .slice(start - 1, to)
        .map((content, i): DiffLine => ({
            type: 'context',
            content,
            newLineNumber: start + i,
            oldLineNumber: start + i + offset,
        }))
    return (
        <div id={hunkId(path, to)}>
            {start > from && <HunkHeader {...props} to={start - 1} />}
            <PatchLines lines={withTokens(path, lines)} split={p.split} />
        </div>
    )
}

function NoTextDiff({ p, file }: { p: DiffParams; file: PRFile }) {
    const changed = file.additions + file.deletions > 0
    const [title, message] = changed
        ? ['Diff too large to show', 'Open this file on GitHub to see the changes.']
        : file.status === 'renamed'
          ? ['Renamed without changes', 'The content of this file is the same.']
          : [
                'No text diff available',
                `Open this ${isImage(file.filename) ? 'image' : 'file'} on GitHub to compare the two versions.`,
            ]
    return (
        <div class="flex min-h-[368px] flex-col items-center justify-center gap-4 px-6 text-center">
            <span class="flex size-[54px] items-center justify-center rounded-[15px] bg-sidebar text-muted-foreground">
                <Icon name={isImage(file.filename) ? 'image' : 'file'} size={25} />
            </span>
            <h3 class="text-xl leading-[29px] font-[620] tracking-[-0.032em]">{title}</h3>
            <p class="text-sm leading-5 text-muted-foreground">{message}</p>
            <GitHubButton href={`https://github.com${threadHref(p.owner, p.repo, p)}/files`} />
        </div>
    )
}

function Patch(props: {
    p: DiffParams
    file: PRFile
    sha: string
    threads: DiffThread[]
    color: boolean
    first: boolean
}) {
    const { p, file, sha, threads } = props
    const path = file.filename
    const hunks = parseHunks(file.patch ?? '')
    const comments = threads.reduce((sum, thread) => sum + thread.comments.length, 0)

    const byLine = Map.groupBy(
        threads.filter((thread) => thread.line !== null),
        (thread) => `${thread.side}:${thread.line}`,
    )
    const shown = new Set<DiffThread>()
    const threadsAfter = (line: DiffLine) => {
        const found = [
            ...(line.type === 'remove' || line.type === 'context'
                ? (byLine.get(`LEFT:${line.oldLineNumber}`) ?? [])
                : []),
            ...(line.type === 'remove' ? [] : (byLine.get(`RIGHT:${line.newLineNumber}`) ?? [])),
        ]
        return found.map((thread) => {
            shown.add(thread)
            return <ReviewThread thread={thread} />
        })
    }

    const bodies = hunks.map((hunk: Hunk, i) => {
        const before = hunks[i - 1]?.lines.findLast((line) => line.newLineNumber)
        return (
            <>
                <HunkHeader
                    p={p}
                    path={path}
                    sha={sha}
                    from={(before?.newLineNumber ?? 0) + 1}
                    to={file.status === 'added' ? 0 : hunk.newStart - 1}
                    offset={hunk.oldStart - hunk.newStart}
                    range={hunk.range}
                    section={hunk.section}
                />
                <PatchLines
                    lines={withTokens(path, hunk.lines, props.color)}
                    split={p.split}
                    after={threads.length > 0 ? threadsAfter : undefined}
                />
            </>
        )
    })

    return (
        <details
            open
            id={patchId(path)}
            class="patch scroll-mt-[76px] border-border md:rounded-[9px] md:border"
            data-path={path}
            data-active={props.first ? 'true' : undefined}
        >
            <summary class="sticky top-16 z-10 hidden h-12 items-center gap-[11px] border-b border-border bg-sidebar px-3.5 text-muted-foreground md:flex md:rounded-t-[8px] [details:not([open])>&]:rounded-b-[8px] [details:not([open])>&]:border-0">
                <Icon name="chevron-right" class="chevron" />
                <span
                    class="truncate font-mono text-sm leading-5 font-semibold text-foreground"
                    title={path}
                >
                    {path}
                </span>
                <CopyButton text={path} label="Copy path" />
                <span class="flex-1" />
                {file.patch === undefined ? (
                    <Counts file={file} />
                ) : (
                    <ChangeMeter additions={file.additions} deletions={file.deletions} />
                )}
                {file.patch !== undefined && (
                    <button
                        type="button"
                        class="ml-[5px] flex items-center gap-[11px] text-[13px] leading-[19px] enabled:hover:text-foreground"
                        data-toggle-threads="true"
                        disabled={comments === 0}
                        aria-label={`${comments} comments`}
                    >
                        <Icon name="message-square" size={14} />
                        {comments}
                    </button>
                )}
                <Menu trigger={<Icon name="ellipsis" />} label="More">
                    {file.status !== 'removed' && (
                        <MenuLink
                            icon="file"
                            href={codeHref({ owner: p.owner, repo: p.repo, ref: sha }, path)}
                        >
                            View file
                        </MenuLink>
                    )}
                    <MenuLink
                        icon="external-link"
                        external
                        href={`https://github.com${threadHref(p.owner, p.repo, p)}/files`}
                    >
                        Open on GitHub
                    </MenuLink>
                </Menu>
            </summary>
            {hunks.length > 0 ? (
                <div class="overflow-x-auto md:rounded-b-[8px]">
                    <div
                        class={cx(
                            'font-mono text-[13px] max-md:text-[11px]',
                            p.split ? 'max-md:min-w-[900px]' : 'w-max min-w-full',
                        )}
                    >
                        {bodies}
                        {threads
                            .filter((thread) => !shown.has(thread))
                            .map((thread) => (
                                <ReviewThread thread={{ ...thread, line: null }} />
                            ))}
                    </div>
                </div>
            ) : (
                <NoTextDiff p={p} file={file} />
            )}
        </details>
    )
}

function Toolbar({ p }: { p: DiffParams }) {
    return (
        <div class="hidden h-[68px] items-center gap-[15px] md:flex">
            <Menu
                label="Choose a commit"
                panelClass="left-0 right-auto w-[420px]"
                summaryClass="inline-flex h-[33px] items-center gap-[7px] rounded-[7px] border border-border bg-background px-[18px] text-[13px] leading-[19px] font-[560] hover:bg-sidebar"
                trigger={
                    <>
                        <Icon
                            name="git-commit-horizontal"
                            size={15}
                            class="text-secondary-foreground"
                        />
                        {p.commit ? (
                            <span class="font-mono">{p.commit.slice(0, 7)}</span>
                        ) : (
                            'All commits'
                        )}
                    </>
                }
                data-url={withQuery(`/_/commit-options/${p.owner}/${p.repo}/${p.number}`, {
                    commit: p.commit,
                    view: p.split ? 'split' : undefined,
                })}
                data-on:toggle="el.open && !el.dataset.loaded && (el.dataset.loaded = 'true', @get(el.dataset.url))"
            >
                <div id="commit-options" class="loads min-h-11" />
            </Menu>
            <span class="flex-1" />
            <Segments
                class="w-[188px]"
                items={[
                    {
                        label: 'Unified',
                        href: filesHref(p, { split: false }),
                        active: !p.split,
                        attributes: { 'data-view': 'unified' },
                    },
                    {
                        label: 'Split',
                        href: filesHref(p, { split: true }),
                        active: p.split,
                        attributes: { 'data-view': 'split' },
                    },
                ]}
            />
            <Menu trigger={<Icon name="settings-2" />} label="Diff settings" panelClass="w-60">
                <button type="button" class={menuItem} data-diff-action="wrap">
                    <Icon name="corner-down-left" class="text-muted-foreground" />
                    Wrap long lines
                </button>
                <button type="button" class={menuItem} data-diff-action="threads">
                    <Icon name="messages-square" class="text-muted-foreground" />
                    Show review threads
                </button>
                <button type="button" class={menuItem} data-diff-action="collapse">
                    <Icon name="unfold-vertical" class="text-muted-foreground" />
                    Collapse or expand files
                </button>
            </Menu>
        </div>
    )
}

export function CommitOptions({ p, commits }: { p: DiffParams; commits: Commit[] }) {
    const option = (commit: Commit | undefined) => {
        const active = p.commit === commit?.oid
        return (
            <a
                href={filesHref(p, { commit: commit?.oid })}
                aria-current={active ? 'true' : undefined}
                class="flex h-11 items-center gap-2.5 rounded-md px-[11px] text-sm leading-5 font-[510] hover:bg-muted focus-visible:bg-muted aria-[current]:bg-accent"
            >
                <Icon name="git-commit-horizontal" class="text-muted-foreground" />
                <span class="min-w-0 flex-1 truncate">{commit?.message ?? 'All commits'}</span>
                {commit && (
                    <span class="font-mono text-xs text-muted-foreground">
                        {commit.oid.slice(0, 7)}
                    </span>
                )}
            </a>
        )
    }
    return (
        <div id="commit-options">
            {option(undefined)}
            {commits.map(option)}
        </div>
    )
}

function DiffHeader({ p, thread }: { p: DiffParams; thread: Thread }) {
    return (
        <>
            <header class="hidden border-b border-border px-5 md:block xl:px-7">
                <div class="flex min-h-[67px] items-center gap-3 py-2">
                    <StatePill of={thread} />
                    <h1 class="min-w-0 truncate text-[21px] leading-[30px] font-[640] tracking-[-0.032em]">
                        {thread.title}
                    </h1>
                    <a
                        href={threadHref(p.owner, p.repo, p)}
                        class="text-xl leading-[29px] text-muted-foreground"
                    >
                        #{p.number}
                    </a>
                    <span class="flex-1" />
                    <ChangeMeter
                        additions={thread.additions}
                        deletions={thread.deletions}
                        class="mr-1.5"
                    />
                    <GitHubButton
                        href={`https://github.com${threadHref(p.owner, p.repo, p)}/files`}
                    />
                </div>
                <ThreadTabs p={p} thread={thread} current="files" />
            </header>
            <div class="flex h-[62px] items-center justify-between px-[18px] md:hidden">
                <h1 class="text-[23px] leading-[33px] font-[650] tracking-[-0.032em]">Changes</h1>
                <ChangeMeter additions={thread.additions} deletions={thread.deletions} />
            </div>
        </>
    )
}

/** Mobile shows one file at a time. The client script keeps this bar in step with it. */
function FileSwitcher({ files }: { files: PRFile[] }) {
    const first = files[0]?.filename ?? ''
    return (
        <div class="sticky top-[60px] z-20 flex h-[46px] items-center gap-[9px] border-y border-border bg-sidebar px-4 md:hidden">
            <label class="relative flex min-w-0 flex-1 items-center gap-[9px]">
                <span id="file-icon" class="flex shrink-0">
                    <FileIcon path={first} />
                </span>
                <span id="file-name" class="truncate font-mono text-sm leading-5 font-[560]">
                    {first}
                </span>
                <Icon name="chevron-down" class="text-muted-foreground" />
                <select
                    id="file-select"
                    aria-label="File"
                    class="absolute inset-0 w-full cursor-pointer opacity-0"
                >
                    {files.map((file) => (
                        <option value={patchId(file.filename)}>{file.filename}</option>
                    ))}
                </select>
            </label>
            <span class="text-[13px] leading-[19px] whitespace-nowrap text-muted-foreground">
                <span id="file-index">1</span> of {files.length}
            </span>
            <button type="button" class="icon-button" data-step="-1" aria-label="Previous file">
                <Icon name="chevron-left" />
            </button>
            <button type="button" class="icon-button" data-step="1" aria-label="Next file">
                <Icon name="chevron-right" />
            </button>
        </div>
    )
}

function DiffViewer(props: {
    p: DiffParams
    files: PRFile[]
    threads: DiffThread[]
    headSha: string
}) {
    const { p, files, threads } = props
    const byPath = Map.groupBy(threads, (thread) => thread.path)
    let colored = 0

    return (
        <>
            <FilesPane files={files} threads={threads.length} />
            <div class="flex min-w-0 flex-1 flex-col md:px-5 xl:px-7">
                <Toolbar p={p} />
                <FileSwitcher files={files} />
                <div class="patches flex flex-1 flex-col gap-4 pb-4 md:pb-16" data-diff-list="true">
                    {files.map((file, i) => {
                        colored += file.patch?.length ?? 0
                        return (
                            <Patch
                                p={p}
                                file={file}
                                sha={p.commit ?? props.headSha}
                                threads={byPath.get(file.filename) ?? []}
                                color={colored < MAX_COLORED}
                                first={i === 0}
                            />
                        )
                    })}
                    {files.length === 0 && (
                        <p class="py-24 text-center text-[15px] text-muted-foreground">
                            No files changed
                        </p>
                    )}
                </div>
                {threads.length > 0 && (
                    <div class="sticky bottom-[calc(71px+env(safe-area-inset-bottom))] z-20 flex h-14 items-center gap-3 border-t border-border bg-background px-[18px] text-sm leading-5 font-[550] text-primary md:hidden">
                        <button
                            type="button"
                            class="flex flex-1 items-center gap-3 text-left"
                            data-next-thread="1"
                        >
                            <Icon name="messages-square" size={17} />
                            {plural(threads.length, 'review thread')}
                        </button>
                        <button
                            type="button"
                            class="icon-button"
                            data-next-thread="-1"
                            aria-label="Previous thread"
                        >
                            <Icon name="chevron-up" />
                        </button>
                        <button
                            type="button"
                            class="icon-button"
                            data-next-thread="1"
                            aria-label="Next thread"
                        >
                            <Icon name="chevron-down" />
                        </button>
                    </div>
                )}
            </div>
        </>
    )
}

export function DiffPage(props: {
    p: DiffParams
    thread: Promise<Thread>
    files: Promise<PRFile[]>
    threads: Promise<DiffThread[]>
}) {
    const { p } = props
    const githubUrl = `https://github.com${threadHref(p.owner, p.repo, p)}/files`
    return (
        <>
            <BackBar
                href={threadHref(p.owner, p.repo, p)}
                label={`Pull request #${p.number}`}
                githubUrl={githubUrl}
            />
            <Await
                promise={props.thread}
                render={(thread) => <DiffHeader p={p} thread={thread} />}
                error={(error) => <ErrorRecovery error={error} githubUrl={githubUrl} />}
            />
            <div class="flex flex-1">
                <Await
                    promise={Promise.all([props.thread, props.files, props.threads])}
                    render={([thread, files, threads]) => (
                        <DiffViewer
                            p={p}
                            files={files}
                            threads={threads}
                            headSha={thread.pull?.headSha ?? ''}
                        />
                    )}
                    error={(error) => <ErrorRecovery error={error} githubUrl={githubUrl} />}
                />
            </div>
        </>
    )
}

export const DiffError = ({ path, to }: { path: string; to: number }) => (
    <div
        id={hunkId(path, to)}
        class="flex h-[33px] items-center bg-accent px-5 font-sans text-xs text-red"
    >
        Could not load these lines
    </div>
)
