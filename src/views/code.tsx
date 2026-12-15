import { raw } from 'hono/html'
import type { Child } from 'hono/jsx'
import { GitHubError, type ContentEntry, type LastCommit, type Ref, type RepoInfo } from '../github'
import { isImage, isMarkdown } from '../lib/file-kind'
import { domId, formatAge, formatBytes, formatRelativeTime, plural, withQuery } from '../lib/format'
import { highlightLines, languageOf, type Token } from '../lib/highlight'
import { headingsOf, rewriteHtml } from '../lib/html'
import { symbolsOf, type Symbol } from '../lib/symbols'
import { FileIcon, FolderIcon, Icon, type IconName } from './icons'
import {
    Avatar,
    Await,
    Button,
    Chip,
    CopyButton,
    ErrorRecovery,
    GitHubButton,
    Keycap,
    Menu,
    MenuLink,
    Segments,
} from './ui'

export type CodeParams = {
    owner: string
    repo: string
    ref?: string
    path?: string
    view?: 'source'
}

export type FileView =
    | { kind: 'none' }
    | { kind: 'dir'; path: string; entries: ContentEntry[] }
    | { kind: 'markdown'; path: string; html: string }
    | { kind: 'binary' | 'large'; path: string }
    | { kind: 'text'; path: string; text: string; size: number }

export type Listings = Map<string, ContentEntry[]>

export const codeHref = (p: CodeParams, path?: string, view?: 'source') =>
    withQuery(`/${p.owner}/${p.repo}`, { ref: p.ref, path, view })

const partial = (
    name: string,
    p: CodeParams,
    params: Record<string, string | number | undefined>,
) => withQuery(`/_/${name}/${p.owner}/${p.repo}`, { ref: p.ref, ...params })

const rawHref = (p: CodeParams, path: string) => partial('raw', p, { path })

const githubHref = (p: CodeParams, kind: 'blob' | 'tree' | 'commits' | 'blame', path = '') =>
    `https://github.com/${p.owner}/${p.repo}/${kind}/${p.ref ?? 'HEAD'}/${path}`

export const commitHref = (p: CodeParams, oid: string) =>
    `https://github.com/${p.owner}/${p.repo}/commit/${oid}`

const parentOf = (path: string) => path.split('/').slice(0, -1).join('/')
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1)

export function parentDirs(path: string | undefined) {
    const parts = (path ?? '').split('/').filter(Boolean)
    return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join('/'))
}

function sortEntries(entries: ContentEntry[]) {
    return [...entries].sort((a, b) => {
        const aDir = a.type === 'dir'
        const bDir = b.type === 'dir'
        if (aDir !== bDir) {
            return aDir ? -1 : 1
        }
        return a.name.localeCompare(b.name)
    })
}

const indent = (depth: number) => ({ paddingLeft: `${depth * 18 + 5}px` })

// Clicking a name swaps only the viewer and keeps the tree as it is. Modified clicks open normally.
// `data-url` on <html> is what the client script compares on back and forward.
const openEntry = `if (!(evt.metaKey || evt.ctrlKey || evt.shiftKey || evt.altKey)) {
    evt.preventDefault();
    document.querySelector('#tree [aria-current]')?.removeAttribute('aria-current');
    el.setAttribute('aria-current', 'page');
    history.pushState(null, '', el.href);
    document.documentElement.dataset.url = location.pathname + location.search;
    document.title = el.title + ' · ' + document.getElementById('repo').dataset.repo + ' · GitRapid';
    window.scrollTo(0, 0);
    const dir = el.closest('summary')?.parentElement;
    if (dir && !dir.open) dir.firstElementChild.firstElementChild.click();
    @get(el.dataset.url)
}`

// Unloaded dirs stay closed until their children arrive, then the response replaces the whole
// <details> already open, so the tree grows once instead of flashing a loading row.
const openDir = `if (!evt.target.closest('a')) {
    evt.preventDefault();
    const selected = el.querySelector('[aria-current]') ? '&selected=1' : '';
    el.ariaBusy || (el.ariaBusy = 'true', @get(el.dataset.url + selected))
}`

const row =
    'flex h-[30px] items-center rounded-[5px] border-l-[3px] border-transparent text-[13px] leading-[19px] font-[480] text-secondary-foreground hover:bg-muted has-[[aria-current]]:border-primary has-[[aria-current]]:bg-accent has-[[aria-current]]:font-semibold has-[[aria-current]]:text-primary'

const rowLink = 'flex h-full min-w-0 flex-1 items-center gap-2 pr-2'

function EntryLink(props: {
    p: CodeParams
    path: string
    selected: boolean
    icon: Child
    name: string
}) {
    return (
        <a
            href={codeHref(props.p, props.path)}
            data-url={partial('file', props.p, { path: props.path })}
            data-on:click={openEntry}
            data-indicator="file_loading"
            aria-current={props.selected ? 'page' : undefined}
            class={rowLink}
            title={props.path}
        >
            {props.icon}
            <span class="truncate">{props.name}</span>
        </a>
    )
}

function DirNode(props: {
    p: CodeParams
    listings: Listings
    path: string
    depth: number
    selected?: string
    error?: unknown
}) {
    const loaded = props.listings.has(props.path)

    return (
        <details id={domId('dir-', props.path)} open={loaded}>
            <summary
                class={row}
                style={indent(props.depth)}
                data-url={
                    loaded
                        ? undefined
                        : partial('tree', props.p, { path: props.path, depth: props.depth })
                }
                data-on:click={loaded ? undefined : openDir}
            >
                <span class="flex h-full w-[20px] shrink-0 items-center text-muted-foreground">
                    <Icon name="chevron-right" size={13} class="chevron" />
                </span>
                <EntryLink
                    p={props.p}
                    path={props.path}
                    selected={props.path === props.selected}
                    name={nameOf(props.path)}
                    icon={
                        <>
                            <span class="when-closed">
                                <FolderIcon />
                            </span>
                            <span class="when-open">
                                <FolderIcon open={true} />
                            </span>
                        </>
                    }
                />
            </summary>
            {loaded && (
                <TreeEntries
                    p={props.p}
                    listings={props.listings}
                    dir={props.path}
                    depth={props.depth + 1}
                    selected={props.selected}
                />
            )}
            {props.error !== undefined && (
                <p class="px-8 py-1 text-xs text-red">Could not load this folder</p>
            )}
        </details>
    )
}

export function TreeEntries({
    p,
    listings,
    dir,
    depth,
    selected,
}: {
    p: CodeParams
    listings: Listings
    dir: string
    depth: number
    selected?: string
}) {
    return (
        <>
            {sortEntries(listings.get(dir) ?? []).map((entry) => {
                if (entry.type === 'dir') {
                    return (
                        <DirNode
                            p={p}
                            listings={listings}
                            path={entry.path}
                            depth={depth}
                            selected={selected}
                        />
                    )
                }
                return (
                    <div class={row} style={indent(depth)}>
                        <span class="w-[20px] shrink-0" />
                        {entry.type === 'submodule' ? (
                            <span class={rowLink} title={entry.path}>
                                <Icon name="folder-git-2" size={17} class="text-muted-foreground" />
                                <span class="truncate">{entry.name}</span>
                            </span>
                        ) : (
                            <EntryLink
                                p={p}
                                path={entry.path}
                                selected={entry.path === selected}
                                name={entry.name}
                                icon={<FileIcon path={entry.name} />}
                            />
                        )}
                    </div>
                )
            })}
        </>
    )
}

export function TreePartial(props: {
    p: CodeParams
    dir: string
    depth: number
    entries: ContentEntry[]
    selected?: boolean
    error?: unknown
}) {
    return (
        <DirNode
            p={props.p}
            selected={props.selected ? props.dir : undefined}
            listings={new Map([[props.dir, props.entries]])}
            path={props.dir}
            depth={props.depth}
            error={props.error}
        />
    )
}

// The list loads when the picker opens. There can be two on a page: the sidebar's and mobile's.
function RefPicker({ p, branch, id }: { p: CodeParams; branch: string; id: string }) {
    const load = `@get('${partial('refs', { ...p, ref: undefined }, { id, current: branch, path: p.path })}&kind=' + $ref_kind + '&q=' + encodeURIComponent($ref_query))`
    const tab = (kind: 'branches' | 'tags', label: string) => (
        <button
            type="button"
            role="tab"
            class="flex-1 rounded-[5px] text-[13px] leading-[19px] font-[550] aria-selected:bg-background aria-selected:shadow-tab"
            data-attr:aria-selected={`$ref_kind == '${kind}' ? 'true' : 'false'`}
            data-on:click={`$ref_kind = '${kind}'; $ref_query = ''; ${load}`}
        >
            {label}
        </button>
    )

    return (
        <details
            class="ref-picker relative"
            data-menu="true"
            data-signals__ifmissing="{ref_kind: 'branches', ref_query: ''}"
            data-on:toggle={`el.open && ${load}`}
        >
            <summary
                class="flex h-[34px] items-center gap-[9px] rounded-[7px] border border-border bg-background px-2.5"
                aria-label="Switch branch or tag"
            >
                <Icon name="git-branch" class="text-secondary-foreground" />
                <span
                    class="flex-1 truncate font-mono text-[13px] leading-[19px] font-medium"
                    data-branch={branch}
                >
                    {branch}
                </span>
                <Icon name="chevron-down" size={14} class="text-muted-foreground" />
            </summary>
            <div class="absolute top-full left-0 z-50 mt-1.5 flex w-[342px] max-w-[calc(100vw-36px)] flex-col gap-3 rounded-[11px] border border-line bg-pop p-3 shadow-pop">
                <div class="flex h-[38px] gap-[3px] rounded-[7px] bg-muted p-[3px]" role="tablist">
                    {tab('branches', 'Branches')}
                    {tab('tags', 'Tags')}
                </div>
                <label class="flex h-[34px] items-center gap-2 rounded-[7px] border-[1.5px] border-border px-[9px] focus-within:border-primary">
                    <Icon name="search" size={15} class="text-muted-foreground" />
                    <input
                        data-bind="ref_query"
                        data-autofocus="true"
                        {...{ 'data-on:input__debounce.150ms': load }}
                        data-attr:placeholder="$ref_kind == 'tags' ? 'Find a tag…' : 'Find a branch…'"
                        autocomplete="off"
                        class="min-w-0 flex-1 bg-transparent text-[13px] leading-[19px] outline-none"
                        aria-label="Find a branch or tag"
                    />
                </label>
                {/* One list each, so an answer that comes late can't replace the other one. */}
                <div data-show="$ref_kind == 'branches'">
                    <div id={`refs-${id}-branches`} class="loads min-h-[41px]" />
                </div>
                <div data-show="$ref_kind == 'tags'" style="display: none">
                    <div id={`refs-${id}-tags`} class="loads min-h-[41px]" />
                </div>
            </div>
        </details>
    )
}

export function RefList(props: {
    p: CodeParams
    id: string
    kind: 'branches' | 'tags'
    refs: Ref[]
    current: string
    defaultBranch: string | undefined
}) {
    return (
        <div
            id={`refs-${props.id}-${props.kind}`}
            class="-mx-1 max-h-[246px] min-h-[41px] overflow-y-auto px-1"
        >
            {props.refs.map(({ name, date }) => {
                const isCurrent = name === props.current
                return (
                    <a
                        href={codeHref({ ...props.p, ref: name }, props.p.path)}
                        aria-current={isCurrent ? 'true' : undefined}
                        class="group flex h-[41px] items-center gap-2.5 rounded-md px-[11px] hover:bg-muted focus-visible:bg-muted aria-[current]:bg-accent"
                    >
                        <Icon
                            name={props.kind === 'tags' ? 'tag' : 'git-branch'}
                            class="text-muted-foreground group-aria-[current]:text-primary"
                        />
                        <span
                            class="flex-1 truncate font-mono text-[13px] leading-[19px] font-medium"
                            title={name}
                        >
                            {name}
                        </span>
                        {name === props.defaultBranch && <Chip>default</Chip>}
                        {isCurrent ? (
                            <Icon name="check" class="text-primary" />
                        ) : (
                            date && (
                                <span class="text-xs leading-[17px] text-muted-foreground">
                                    {formatAge(date)}
                                </span>
                            )
                        )}
                    </a>
                )
            })}
            {props.refs.length === 0 && (
                <p class="py-2.5 text-center text-[13px] text-muted-foreground">
                    No {props.kind} found
                </p>
            )}
        </div>
    )
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

const tokensHtml = (tokens: Token[]) =>
    tokens
        .map(({ text, cls }) =>
            cls ? `<span class="${cls}">${escapeHtml(text)}</span>` : escapeHtml(text),
        )
        .join('')

// Built as a string because a file can have thousands of lines.
function sourceHtml(path: string, text: string) {
    return highlightLines(text.replace(/\n$/, '').replace(/\r\n/g, '\n'), languageOf(path))
        .map(
            (tokens, i) =>
                `<div class="source-line" id="L${i + 1}"><a href="#L${i + 1}" data-line="${i + 1}">${i + 1}</a><code>${tokensHtml(tokens) || ' '}</code></div>`,
        )
        .join('')
}

function Breadcrumbs({ p, path }: { p: CodeParams; path: string }) {
    if (!path) {
        return <span class="font-[590]">{p.repo}</span>
    }
    return (
        <>
            {parentDirs(path).map((dir) => (
                <>
                    <a
                        href={codeHref(p, dir)}
                        class="truncate font-[460] text-muted-foreground hover:text-foreground hover:underline"
                    >
                        {nameOf(dir)}
                    </a>
                    <span class="text-[15px] text-faint">/</span>
                </>
            ))}
            <span class="shrink-0 font-[590]">{nameOf(path)}</span>
        </>
    )
}

export const PanelToggle = ({ label }: { label: string }) => (
    <button
        type="button"
        class="icon-button"
        data-toggle-side="true"
        aria-label={label}
        title={label}
    >
        <Icon name="panel-left" size={17} />
    </button>
)

function FileMenu(props: { p: CodeParams; path: string; isDir: boolean; children?: Child }) {
    const { p, path } = props
    return (
        <Menu trigger={<Icon name="ellipsis" />} label="More">
            {props.children}
            <MenuLink
                icon="external-link"
                external
                href={githubHref(p, props.isDir ? 'tree' : 'blob', path)}
            >
                Open on GitHub
            </MenuLink>
            <MenuLink icon="history" external href={githubHref(p, 'commits', path)}>
                History
            </MenuLink>
            {!props.isDir && (
                <MenuLink icon="user" external href={githubHref(p, 'blame', path)}>
                    Blame
                </MenuLink>
            )}
        </Menu>
    )
}

function PathBar({ p, path, children }: { p: CodeParams; path: string; children?: Child }) {
    return (
        <div class="sticky top-16 z-20 hidden h-[54px] shrink-0 items-center gap-[17px] border-b border-border bg-background px-[22px] md:flex">
            <PanelToggle label="Toggle the file tree" />
            <span class="h-[17px] w-px bg-border" />
            <nav class="flex min-w-0 flex-1 items-center gap-2.5 text-sm leading-5">
                <Breadcrumbs p={p} path={path} />
                <CopyButton text={path || p.repo} label="Copy path" id="copy-path" />
            </nav>
            {children}
        </div>
    )
}

/** The bar under the header on mobile: a way back, a link to copy and GitHub. */
export function BackBar(props: { href: string; label: string; githubUrl: string }) {
    return (
        <div class="flex h-[49px] shrink-0 items-center gap-2 border-b border-border px-4 md:hidden">
            <a
                href={props.href}
                class="flex min-w-0 flex-1 items-center gap-2 text-sm leading-5 font-[550] text-primary"
            >
                <Icon name="chevron-left" size={19} />
                <span class="truncate">{props.label}</span>
            </a>
            <button
                type="button"
                class="icon-button mr-1"
                data-copy-link="true"
                aria-label="Copy link"
            >
                <Icon name="link" size={18} />
            </button>
            <a
                href={props.githubUrl}
                target="_blank"
                class="icon-button"
                aria-label="Open on GitHub"
            >
                <Icon name="external-link" size={17} />
            </a>
        </div>
    )
}

function MobileFiles(props: {
    p: CodeParams
    branch: string
    path: string
    entries: ContentEntry[]
}) {
    const { p, path } = props
    const crumb = 'truncate font-[510] text-primary'
    return (
        <div class="px-[18px] pb-4 md:hidden">
            <div class="flex h-[62px] items-center justify-between">
                <h1 class="text-[23px] leading-[33px] font-[650] tracking-[-0.032em]">Files</h1>
                <button
                    type="button"
                    class="icon-button"
                    aria-label="Find a file"
                    data-action="find"
                >
                    <Icon name="folder-search" size={20} />
                </button>
            </div>
            <div class="mt-1">
                <RefPicker p={p} branch={props.branch} id="mobile" />
            </div>
            <nav class="flex h-[58px] items-center gap-2.5 border-b border-border text-[15px] leading-[22px]">
                {path ? (
                    <>
                        <a
                            href={codeHref(p, parentOf(path) || undefined)}
                            aria-label="Parent folder"
                            class="text-primary"
                        >
                            <Icon name="chevron-left" />
                        </a>
                        <a href={codeHref(p)} class={crumb}>
                            {p.repo}
                        </a>
                        <span class="text-muted-foreground">/</span>
                        {parentDirs(path).map((dir) => (
                            <>
                                <a href={codeHref(p, dir)} class={crumb}>
                                    {nameOf(dir)}
                                </a>
                                <span class="text-muted-foreground">/</span>
                            </>
                        ))}
                        <span class="truncate font-[610]">{nameOf(path)}</span>
                    </>
                ) : (
                    <span class="truncate font-[610]">{p.repo}</span>
                )}
            </nav>
            {sortEntries(props.entries).map((entry) => (
                <a
                    href={codeHref(p, entry.path)}
                    class="flex h-[54px] items-center gap-[9px] border-b border-border px-3 text-[15px] leading-[22px] font-[540]"
                >
                    <EntryIcon entry={entry} />
                    <span class="flex-1 truncate">{entry.name}</span>
                    <Icon name="chevron-right" size={15} class="text-faint" />
                </a>
            ))}
        </div>
    )
}

const EntryIcon = ({ entry }: { entry: ContentEntry }) =>
    entry.type === 'dir' ? (
        <FolderIcon size={18} />
    ) : entry.type === 'submodule' ? (
        <Icon name="folder-git-2" size={18} class="text-muted-foreground" />
    ) : (
        <FileIcon path={entry.name} size={18} />
    )

const FindFileButton = () => (
    <Button icon="search" class="w-[116px]" data-action="find">
        Find file
    </Button>
)

// The names come first. The commits fill their columns when GitHub has found them.
function Directory({ p, path, entries }: { p: CodeParams; path: string; entries: ContentEntry[] }) {
    return (
        <div class="hidden flex-col gap-6 px-6 py-8 md:flex lg:px-[47px]">
            <div class="flex items-center gap-3.5">
                <h1 class="text-[26px] leading-[38px] font-[650] tracking-[-0.032em]">
                    {nameOf(path) || p.repo}
                </h1>
                <span class="text-sm leading-5 text-muted-foreground">
                    {entries.length === 1 ? '1 entry' : `${entries.length} entries`}
                </span>
            </div>
            <div
                class="overflow-hidden rounded-[9px] border border-border"
                data-init={`@get('${partial('commits', p, { path })}')`}
            >
                <div id="dir-commit" class="h-14 border-b border-border bg-sidebar" />
                {sortEntries(entries).map((entry) => (
                    <a
                        href={entry.type === 'submodule' ? undefined : codeHref(p, entry.path)}
                        class="flex h-[52px] items-center gap-3 border-b border-border px-3.5 text-sm leading-5 last:border-0 hover:bg-sidebar"
                    >
                        <span class="flex w-5 justify-center">
                            <EntryIcon entry={entry} />
                        </span>
                        <span class="w-[242px] shrink-0 truncate font-[550]" title={entry.name}>
                            {entry.name}
                        </span>
                        <span
                            id={domId('message-', entry.path)}
                            class="min-w-0 flex-1 truncate font-[440] text-muted-foreground"
                        />
                        <span
                            id={domId('age-', entry.path)}
                            class="w-[104px] shrink-0 text-right first-letter:uppercase text-[13px] leading-[19px] text-muted-foreground"
                        />
                    </a>
                ))}
            </div>
        </div>
    )
}

export function DirectoryCommits(props: {
    p: CodeParams
    path: string
    latest: LastCommit | undefined
    commits: Map<string, LastCommit | undefined>
}) {
    const { p, latest } = props
    return (
        <>
            <div
                id="dir-commit"
                class="flex h-14 items-center gap-2.5 border-b border-border bg-sidebar px-[15px] text-sm leading-5"
            >
                {latest && (
                    <>
                        <Avatar src={latest.avatarUrl} size={26} />
                        <span class="shrink-0 font-[620]">{latest.author}</span>
                        <span class="min-w-0 flex-1 truncate text-secondary-foreground">
                            {latest.message}
                        </span>
                        <a
                            href={commitHref(p, latest.oid)}
                            target="_blank"
                            class="font-mono text-[13px] leading-[19px] text-primary hover:underline"
                        >
                            {latest.oid.slice(0, 7)}
                        </a>
                        <CopyButton text={latest.oid} label="Copy commit hash" />
                        <a
                            href={githubHref(p, 'commits', props.path)}
                            target="_blank"
                            class="ml-2 flex items-center gap-1.5 text-xs leading-[17px] font-medium text-muted-foreground hover:text-foreground"
                        >
                            <Icon name="history" size={14} />
                            History
                        </a>
                    </>
                )}
            </div>
            {[...props.commits].map(
                ([path, commit]) =>
                    commit && (
                        <>
                            <span
                                id={domId('message-', path)}
                                class="min-w-0 flex-1 truncate font-[440] text-muted-foreground"
                            >
                                {commit.message}
                            </span>
                            <span
                                id={domId('age-', path)}
                                class="w-[104px] shrink-0 text-right first-letter:uppercase text-[13px] leading-[19px] text-muted-foreground"
                            >
                                {formatRelativeTime(commit.committedDate)}
                            </span>
                        </>
                    ),
            )}
        </>
    )
}

function Unshown(props: { icon: IconName; title: string; message: string; children: Child }) {
    return (
        <div class="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-20 text-center">
            <span class="flex size-[54px] items-center justify-center rounded-[15px] bg-sidebar text-muted-foreground">
                <Icon name={props.icon} size={25} />
            </span>
            <h2 class="text-xl leading-[29px] font-[620] tracking-[-0.032em]">{props.title}</h2>
            <p class="text-sm leading-5 text-muted-foreground">{props.message}</p>
            {props.children}
        </div>
    )
}

const SideGroup = ({ title, children }: { title: string; children: Child }) => (
    <section class="flex flex-col gap-[15px] border-b border-border py-[18px]">
        <h2 class="text-[13px] leading-[19px] font-[650]">{title}</h2>
        <div class="flex flex-col gap-2">{children}</div>
    </section>
)

function OutlinePane({ p, path, symbols }: { p: CodeParams; path: string; symbols: Symbol[] }) {
    return (
        <aside class="outline-pane sticky top-[118px] hidden h-[calc(100dvh-118px)] w-[271px] shrink-0 overflow-y-auto border-l border-border px-5 xl:block">
            {symbols.length > 0 && (
                <SideGroup title="Outline">
                    {symbols.map(({ name, kind, line }) => (
                        <a
                            href={`#L${line}`}
                            data-symbol={name}
                            data-kind={kind}
                            class="-mx-2 flex h-[31px] items-center gap-[9px] rounded-[5px] px-2 font-mono text-xs leading-[17px] font-medium text-secondary-foreground hover:bg-sidebar"
                        >
                            <span
                                class={`text-[13px] font-[650] ${kind === 'type' ? 'text-teal' : 'text-purple'}`}
                            >
                                {kind === 'type' ? 'T' : 'ƒ'}
                            </span>
                            <span class="flex-1 truncate" title={name}>
                                {name}
                            </span>
                            <span class="text-[11px] text-muted-foreground">{line}</span>
                        </a>
                    ))}
                </SideGroup>
            )}
            <div id="file-info" data-init={`@get('${partial('info', p, { path })}')`} />
        </aside>
    )
}

export function FileInfo(props: { p: CodeParams; references: string[]; commit?: LastCommit }) {
    const { p, references, commit } = props
    return (
        <div id="file-info">
            {references.length > 0 && (
                <SideGroup title="Referenced by">
                    {references.map((path) => (
                        <a
                            href={codeHref(p, path)}
                            title={path}
                            class="flex items-center gap-2 text-[13px] leading-[19px] font-[490] text-secondary-foreground hover:underline"
                        >
                            <FileIcon path={path} />
                            <span class="truncate">{nameOf(path)}</span>
                        </a>
                    ))}
                </SideGroup>
            )}
            {commit && (
                <SideGroup title="Last change">
                    <div class="flex items-center gap-2 text-[13px] leading-[19px] font-[570]">
                        <Avatar src={commit.avatarUrl} size={24} />
                        <span class="truncate">{commit.author}</span>
                    </div>
                    <p class="text-[13px] leading-[19px] text-secondary-foreground">
                        {commit.message}
                    </p>
                    <div class="flex gap-3 text-xs leading-[17px] text-muted-foreground">
                        <a
                            href={commitHref(p, commit.oid)}
                            target="_blank"
                            class="font-mono text-primary hover:underline"
                        >
                            {commit.oid.slice(0, 7)}
                        </a>
                        {formatRelativeTime(commit.committedDate)}
                    </div>
                </SideGroup>
            )}
        </div>
    )
}

function MobileFileTitle({ p, path, isText }: { p: CodeParams; path: string; isText: boolean }) {
    return (
        <div class="flex h-[55px] items-center gap-3 px-[18px] md:hidden">
            <FileIcon path={path} />
            <h1 class="min-w-0 flex-1 truncate text-[17px] leading-[25px] font-[630]">
                {nameOf(path)}
            </h1>
            {isText && <CopyButton url={rawHref(p, path)} label="Copy contents" size={16} />}
            <FileMenu p={p} path={path} isDir={false}>
                {isMarkdown(path) && (
                    <MenuLink
                        icon={p.view === 'source' ? 'book-open' : 'code-xml'}
                        href={codeHref(p, path, p.view === 'source' ? undefined : 'source')}
                    >
                        {p.view === 'source' ? 'Preview' : 'Source'}
                    </MenuLink>
                )}
                {isText && (
                    <MenuLink icon="file" href={rawHref(p, path)} external>
                        Raw
                    </MenuLink>
                )}
            </FileMenu>
        </div>
    )
}

const ModeSwitch = ({ p, path }: { p: CodeParams; path: string }) => (
    <Segments
        class="w-[174px]"
        items={[
            { label: 'Preview', href: codeHref(p, path), active: p.view !== 'source' },
            { label: 'Source', href: codeHref(p, path, 'source'), active: p.view === 'source' },
        ]}
    />
)

function MarkdownView({ p, path, html }: { p: CodeParams; path: string; html: string }) {
    const content = rewriteHtml(html, { owner: p.owner, repo: p.repo, ref: p.ref, path })
    const headings = headingsOf(content)
    const top = Math.min(...headings.map((h) => h.level))
    const outline = headings.filter((h) => h.level <= top + 1)

    return (
        <div class="flex items-start gap-14 px-[18px] pt-3 pb-16 md:px-8 md:pt-[34px] lg:px-[52px]">
            <div class="markdown document w-full max-w-[766px] min-w-0" data-ignore="true">
                {raw(content)}
            </div>
            {outline.length > 1 && (
                <nav
                    id="page-outline"
                    class="sticky top-[152px] hidden max-h-[calc(100dvh-190px)] w-[232px] shrink-0 overflow-y-auto border-l border-border py-[26px] pl-[26px] xl:block"
                >
                    <h2 class="mb-5 text-[13px] leading-[19px] font-[650]">On this page</h2>
                    <div class="flex flex-col gap-[18px] text-sm leading-5">
                        {outline.map((heading, i) => (
                            <a
                                href={`#${heading.id}`}
                                aria-current={i === 0 ? 'true' : undefined}
                                class="font-[470] text-muted-foreground hover:text-foreground aria-[current]:font-[560] aria-[current]:text-primary"
                            >
                                {heading.text}
                            </a>
                        ))}
                    </div>
                </nav>
            )}
        </div>
    )
}

function SourceView({
    p,
    view,
    branch,
}: {
    p: CodeParams
    view: Extract<FileView, { kind: 'text' }>
    branch: string
}) {
    const lines = view.text.replace(/\n$/, '').split('\n').length
    return (
        <>
            <div class="flex flex-1">
                <div
                    class="min-w-0 flex-1 overflow-x-auto pt-1 pb-8 font-mono text-xs md:pt-2.5 md:text-[13px]"
                    id="source"
                >
                    <div class="md:w-max md:min-w-full">
                        {raw(sourceHtml(view.path, view.text))}
                    </div>
                </div>
                <OutlinePane p={p} path={view.path} symbols={symbolsOf(view.path, view.text)} />
            </div>
            <div class="sticky bottom-[calc(71px+env(safe-area-inset-bottom))] z-10 flex h-10 items-center gap-3 border-t border-border bg-sidebar px-[18px] text-xs text-muted-foreground md:hidden">
                <Icon name="git-branch" size={13} />
                <span class="flex-1 truncate font-mono">{branch}</span>
                <span>{plural(lines, 'line')}</span>
                <span>{formatBytes(view.size)}</span>
            </div>
        </>
    )
}

export function FileViewer({
    p,
    view,
    branch = p.ref ?? 'default branch',
    rootEntries,
}: {
    p: CodeParams
    view: FileView
    branch?: string
    /** Shown above the README on mobile, which has no file tree. */
    rootEntries?: ContentEntry[]
}) {
    const path = view.kind === 'none' ? '' : view.path
    const github = <GitHubButton href={githubHref(p, 'blob', path)} />
    const isRoot = !p.path

    let actions: Child
    let body: Child
    if (view.kind === 'none') {
        actions = <FileMenu p={p} path="" isDir={true} />
        body = (
            <div class="hidden flex-1 md:flex">
                <Unshown
                    icon="files"
                    title="Select a file"
                    message="Choose a file in the tree or press T to find it by name."
                >
                    <FindFileButton />
                </Unshown>
            </div>
        )
    } else if (view.kind === 'dir') {
        actions = (
            <>
                <FindFileButton />
                <FileMenu p={p} path={path} isDir={true} />
            </>
        )
        body = (
            <>
                <MobileFiles p={p} branch={branch} path={path} entries={view.entries} />
                <Directory p={p} path={path} entries={view.entries} />
            </>
        )
    } else if (view.kind === 'markdown') {
        actions = (
            <>
                <ModeSwitch p={p} path={path} />
                <CopyButton url={rawHref(p, path)} label="Copy contents" size={16} />
                <FileMenu p={p} path={path} isDir={false} />
            </>
        )
        body = <MarkdownView p={p} path={path} html={view.html} />
    } else if (view.kind === 'text') {
        actions = (
            <>
                {isMarkdown(path) ? (
                    <ModeSwitch p={p} path={path} />
                ) : (
                    <a
                        href={rawHref(p, path)}
                        target="_blank"
                        class="mr-1 text-[13px] leading-[19px] font-[550] text-secondary-foreground hover:text-foreground"
                    >
                        Raw
                    </a>
                )}
                <CopyButton url={rawHref(p, path)} label="Copy contents" size={16} />
                <button
                    type="button"
                    class="icon-button outline-toggle text-primary max-xl:hidden"
                    data-toggle-outline="true"
                    aria-label="Toggle the outline"
                    title="Toggle the outline"
                >
                    <Icon name="panel-right" />
                </button>
                <FileMenu p={p} path={path} isDir={false} />
            </>
        )
        body = <SourceView p={p} view={view} branch={branch} />
    } else {
        actions = <FileMenu p={p} path={path} isDir={false} />
        body =
            view.kind === 'binary' ? (
                <Unshown
                    icon={isImage(path) ? 'image' : 'file'}
                    title="Binary file"
                    message="GitRapid can only preview text files."
                >
                    {github}
                </Unshown>
            ) : (
                <Unshown
                    icon="file-exclamation-point"
                    title="File too large to preview"
                    message="Download this file from GitHub to view it locally."
                >
                    {github}
                </Unshown>
            )
    }

    const isFile = view.kind !== 'none' && view.kind !== 'dir'
    return (
        <div
            id="file-viewer"
            class="flex min-w-0 flex-1 flex-col transition-opacity"
            data-path={path}
            data-class:opacity-50="$file_loading"
        >
            <PathBar p={p} path={path}>
                {actions}
            </PathBar>
            {isRoot && rootEntries && (
                <MobileFiles p={p} branch={branch} path="" entries={rootEntries} />
            )}
            {isFile && (
                <>
                    {!isRoot && (
                        <BackBar
                            href={codeHref(p, parentOf(path) || undefined)}
                            label={parentOf(path).split('/').join(' / ') || p.repo}
                            githubUrl={githubHref(p, 'blob', path)}
                        />
                    )}
                    <MobileFileTitle
                        p={p}
                        path={path}
                        isText={view.kind === 'text' || view.kind === 'markdown'}
                    />
                </>
            )}
            {body}
        </div>
    )
}

export function CodePage(props: {
    p: CodeParams
    info: Promise<RepoInfo>
    listings: Promise<Listings>
    file: Promise<FileView>
}) {
    const { p } = props
    const branch = props.info.then((info) => p.ref ?? info.defaultBranch)
    return (
        <div class="flex flex-1" data-signals="{file_loading: false}">
            <aside class="side sticky top-16 hidden h-[calc(100dvh-64px)] w-[292px] shrink-0 flex-col border-r border-border bg-sidebar md:flex">
                <div class="flex flex-col gap-2.5 px-4 pt-4 pb-3">
                    <Await
                        promise={branch}
                        render={(branch) => <RefPicker p={p} branch={branch} id="side" />}
                        error={() => null}
                    />
                    <button
                        type="button"
                        class="flex h-[34px] items-center gap-2 rounded-[7px] border border-border bg-background px-[9px] text-left text-[13px] leading-[19px] text-muted-foreground hover:text-foreground"
                        data-action="find"
                    >
                        <Icon name="search" size={15} />
                        <span class="flex-1">Find a file</span>
                        <Keycap>T</Keycap>
                    </button>
                </div>
                <nav id="tree" class="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
                    <Await
                        promise={Promise.all([
                            props.listings,
                            p.path ? null : props.file.catch(() => null),
                        ])}
                        render={([listings, readme]) => (
                            <TreeEntries
                                p={p}
                                listings={listings}
                                dir=""
                                depth={0}
                                selected={
                                    p.path ??
                                    (readme && readme.kind !== 'none' ? readme.path : undefined)
                                }
                            />
                        )}
                        error={() => null}
                    />
                </nav>
            </aside>
            <Await
                promise={Promise.all([props.file, props.listings, branch])}
                render={([view, listings, branch]) => (
                    <FileViewer
                        p={p}
                        view={view}
                        branch={branch}
                        rootEntries={view.kind === 'dir' ? undefined : listings.get('')}
                    />
                )}
                error={(error) => <FileError p={p} error={error} />}
            />
        </div>
    )
}

const fileError = (error: unknown) =>
    error instanceof GitHubError && error.status === 404
        ? new GitHubError(404, 'File not found')
        : error

export const FileError = ({ p, error }: { p: CodeParams; error: unknown }) => (
    <div id="file-viewer" class="flex min-w-0 flex-1 flex-col" data-path={p.path}>
        <div class="flex flex-1 flex-col">
            <ErrorRecovery error={fileError(error)} githubUrl={githubHref(p, 'tree', p.path)} />
        </div>
    </div>
)
