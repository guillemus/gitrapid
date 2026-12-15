import type { ContentEntry, RepoInfo } from '../github'
import { domId, withQuery } from '../lib/format'
import { Icon } from './icons'
import { Await, ErrorBox } from './ui'

export type CodeParams = {
    owner: string
    repo: string
    ref?: string
    path?: string
}

export type FileView =
    | { kind: 'none' }
    | { kind: 'dir'; path: string; entries: ContentEntry[] }
    | {
          kind: 'file'
          path: string
          text: string | null
          tooLarge: boolean
          githubUrl: string
      }

export type Listings = Map<string, ContentEntry[]>

export type Refs = { branches: string[]; tags: string[] }

export const codeHref = (p: CodeParams, path?: string) =>
    withQuery(`/${p.owner}/${p.repo}`, { ref: p.ref, path })

const partial = (
    name: string,
    p: CodeParams,
    params: Record<string, string | number | undefined>,
) => withQuery(`/_/${name}/${p.owner}/${p.repo}`, { ref: p.ref, ...params })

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

const indent = (depth: number, extra = 0) => ({
    paddingLeft: `${depth * 12 + 8 + extra}px`,
})

// Clicking a file swaps only the viewer and keeps the tree as it is. Modified clicks open normally.
const openFile =
    "!(evt.metaKey || evt.ctrlKey || evt.shiftKey || evt.altKey) && (evt.preventDefault(), document.querySelector('#tree [aria-current]')?.removeAttribute('aria-current'), el.setAttribute('aria-current', 'page'), history.pushState(null, '', el.href), @get(el.dataset.url))"

// Unloaded dirs stay closed until their children arrive, then the response replaces the whole
// <details> already open, so the tree grows once instead of flashing a loading row.
const openDir = "evt.preventDefault(); el.ariaBusy || (el.ariaBusy = 'true', @get(el.dataset.url))"

function DirNode(props: {
    p: CodeParams
    listings: Listings
    path: string
    depth: number
    selected?: string
    error?: unknown
}) {
    const loaded = props.listings.has(props.path)
    const name = props.path.split('/').pop()

    return (
        <details id={domId('dir-', props.path)} open={loaded}>
            <summary
                class="flex items-center gap-1.5 rounded-md py-1 pr-2 hover:bg-accent"
                style={indent(props.depth)}
                title={props.path}
                data-url={
                    loaded
                        ? undefined
                        : partial('tree', props.p, { path: props.path, depth: props.depth })
                }
                data-on:click={loaded ? undefined : openDir}
            >
                <Icon name="chevron-right" class="chevron shrink-0 text-muted-foreground" />
                <Icon name="file-directory-fill" class="shrink-0 text-[#54aeff]" />
                <span class="truncate">{name}</span>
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
            {props.error !== undefined && <ErrorBox error={props.error} />}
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
    const entries = sortEntries(listings.get(dir) ?? [])

    return (
        <>
            {entries.map((entry) => {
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

                if (entry.type === 'submodule') {
                    return (
                        <div
                            class="flex items-center gap-1.5 py-1 pr-2 text-muted-foreground"
                            style={indent(depth, 22)}
                            title={entry.path}
                        >
                            <Icon name="repo" class="shrink-0" />
                            <span class="truncate">{entry.name}</span>
                        </div>
                    )
                }

                return (
                    <a
                        href={codeHref(p, entry.path)}
                        data-url={partial('file', p, { path: entry.path })}
                        data-on:click={openFile}
                        data-indicator="file_loading"
                        aria-current={entry.path === selected ? 'page' : undefined}
                        class="flex items-center gap-1.5 rounded-md py-1 pr-2 hover:bg-accent aria-[current=page]:bg-secondary aria-[current=page]:font-semibold"
                        style={indent(depth, 22)}
                        title={entry.path}
                    >
                        <Icon name="file" class="shrink-0 text-muted-foreground" />
                        <span class="truncate">{entry.name}</span>
                    </a>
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
    error?: unknown
}) {
    return (
        <DirNode
            p={props.p}
            listings={new Map([[props.dir, props.entries]])}
            path={props.dir}
            depth={props.depth}
            error={props.error}
        />
    )
}

function RefSwitcher({ p, info, refs }: { p: CodeParams; info: RepoInfo; refs: Refs }) {
    const current = p.ref ?? info.defaultBranch
    const tabClass =
        'flex-1 border-b-2 border-transparent py-2 aria-selected:border-[#f78166] aria-selected:font-semibold'

    return (
        <div
            class="relative mb-4"
            data-signals="{ref_open: false, ref_query: '', ref_tab: 'branches'}"
            data-on:click__outside="$ref_open = false"
        >
            <button
                type="button"
                class="flex w-full items-center justify-between gap-2 rounded-md border border-border bg-secondary px-3 py-1.5 hover:bg-border"
                data-on:click="$ref_open = !$ref_open"
            >
                <span class="flex min-w-0 items-center gap-2">
                    <Icon name="git-branch" class="shrink-0 text-muted-foreground" />
                    <span class="truncate font-semibold">{current}</span>
                </span>
                <Icon name="chevron-down" class="shrink-0 text-muted-foreground" />
            </button>
            <div
                data-show="$ref_open"
                style="display: none"
                class="absolute top-full left-0 z-50 mt-1 w-full rounded-md border border-border bg-card shadow-2xl"
            >
                <div class="flex items-center justify-between border-b border-border px-3 py-2">
                    <span class="font-semibold">Switch branches/tags</span>
                    <button
                        type="button"
                        class="rounded p-1 text-muted-foreground hover:bg-accent"
                        data-on:click="$ref_open = false"
                        aria-label="Close"
                    >
                        <Icon name="x" />
                    </button>
                </div>
                <div class="border-b border-border p-2">
                    <input
                        data-bind="ref_query"
                        placeholder="Find a branch or tag…"
                        class="w-full rounded-md border border-border bg-background px-2 py-1.5 outline-none focus:border-link"
                    />
                </div>
                <div class="flex border-b border-border" role="tablist">
                    <button
                        type="button"
                        role="tab"
                        class={tabClass}
                        data-attr:aria-selected="$ref_tab == 'branches' ? 'true' : 'false'"
                        data-on:click="$ref_tab = 'branches'"
                    >
                        Branches
                    </button>
                    <button
                        type="button"
                        role="tab"
                        class={tabClass}
                        data-attr:aria-selected="$ref_tab == 'tags' ? 'true' : 'false'"
                        data-on:click="$ref_tab = 'tags'"
                    >
                        Tags
                    </button>
                </div>
                <RefList
                    owner={p.owner}
                    repo={p.repo}
                    current={current}
                    defaultBranch={info.defaultBranch}
                    {...refs}
                />
            </div>
        </div>
    )
}

function RefList(props: {
    owner: string
    repo: string
    current: string
    defaultBranch: string
    branches: string[]
    tags: string[]
}) {
    const item = (name: string) => (
        <a
            href={codeHref({ owner: props.owner, repo: props.repo, ref: name })}
            data-name={name}
            data-show="el.dataset.name.toLowerCase().includes($ref_query.toLowerCase())"
            class="flex items-center gap-2 px-3 py-2 hover:bg-accent"
        >
            <span class="w-4 shrink-0">{name === props.current && <Icon name="check" />}</span>
            <span class="flex-1 truncate">{name}</span>
            {name === props.defaultBranch && (
                <span class="rounded bg-secondary px-1.5 py-0.5 text-xs text-muted-foreground">
                    default
                </span>
            )}
        </a>
    )

    return (
        <div class="max-h-72 overflow-y-auto">
            <div data-show="$ref_tab == 'branches'">
                {props.branches.length === 0 && (
                    <div class="p-3 text-center text-muted-foreground">No branches</div>
                )}
                {props.branches.map(item)}
            </div>
            <div data-show="$ref_tab == 'tags'" style="display: none">
                {props.tags.length === 0 && (
                    <div class="p-3 text-center text-muted-foreground">No tags</div>
                )}
                {props.tags.map(item)}
            </div>
        </div>
    )
}

export function FileViewer({ view }: { view: FileView }) {
    let body
    if (view.kind === 'none') {
        body = <div class="text-muted-foreground">Select a file to view</div>
    } else if (view.kind === 'dir') {
        body = (
            <div class="text-muted-foreground">
                {view.path} is a directory. Select a file to view.
            </div>
        )
    } else {
        body = (
            <div class="overflow-hidden rounded-md border border-border">
                <div class="flex items-center justify-between gap-4 border-b border-border bg-muted px-4 py-2">
                    <span class="truncate font-mono font-semibold">{view.path}</span>
                    <a
                        href={view.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        class="shrink-0 text-muted-foreground hover:text-foreground"
                    >
                        <Icon name="link-external" />
                    </a>
                </div>
                {view.tooLarge ? (
                    <div class="p-4 text-muted-foreground">File too large to display.</div>
                ) : view.text === null ? (
                    <div class="p-4 text-muted-foreground">Binary file not shown.</div>
                ) : (
                    <pre class="overflow-x-auto p-4 font-mono text-[13px] leading-5">
                        {view.text}
                    </pre>
                )}
            </div>
        )
    }

    return (
        <div
            id="file-viewer"
            class="min-w-0 flex-1 p-6 transition-opacity"
            data-class:opacity-50="$file_loading"
        >
            {body}
        </div>
    )
}

export function CodePage(props: {
    p: CodeParams
    info: Promise<RepoInfo>
    refs: Promise<Refs>
    listings: Promise<Listings>
    file: Promise<FileView>
}) {
    return (
        <div class="flex flex-1">
            <aside class="sticky top-0 h-screen w-80 shrink-0 overflow-y-auto border-r border-border p-4">
                <Await
                    promise={Promise.all([props.info, props.refs])}
                    render={([info, refs]) => <RefSwitcher p={props.p} info={info} refs={refs} />}
                    error={() => null}
                />
                <nav id="tree">
                    <Await
                        promise={props.listings}
                        render={(listings) => (
                            <TreeEntries
                                p={props.p}
                                listings={listings}
                                dir=""
                                depth={0}
                                selected={props.p.path}
                            />
                        )}
                    />
                </nav>
            </aside>
            {/* When the tree failed it already shows the error, so leave the viewer empty. */}
            <Await
                promise={props.listings.then(
                    () => props.file,
                    () => null,
                )}
                render={(view) =>
                    view ? <FileViewer view={view} /> : <div id="file-viewer" class="flex-1" />
                }
                error={(error) => (
                    <div id="file-viewer" class="min-w-0 flex-1 p-6">
                        <ErrorBox error={error} />
                    </div>
                )}
            />
        </div>
    )
}
