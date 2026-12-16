import type { Child } from 'hono/jsx'
import {
    MAX_PAGE,
    PAGE_SIZE,
    type Kind,
    type LabelFilter,
    type PullFilter,
    type RepoInfo,
    type Sort,
    type Summary,
} from '../github'
import { cx, formatAge, withQuery } from '../lib/format'
import { Icon } from './icons'
import {
    Await,
    Button,
    ChangeMeter,
    CommentCount,
    GitHubButton,
    Keycap,
    LabelChip,
    loginOf,
    Menu,
    PageStepper,
    Person,
    ReviewChip,
    Segments,
    StateIcon,
} from './ui'

export type ListParams = {
    kind: Kind
    owner: string
    repo: string
    state: 'open' | 'closed'
    page: number
    sort: Sort
    q: string
}

const sorts: Record<Sort, string> = {
    updated: 'Updated',
    created: 'Newest',
    oldest: 'Oldest',
    comments: 'Most discussed',
}

export const isSort = (value: unknown): value is Sort => typeof value === 'string' && value in sorts

export const listBase = (p: { owner: string; repo: string; kind: Kind }) =>
    `/${p.owner}/${p.repo}/${p.kind === 'pull' ? 'pulls' : 'issues'}`

export const listHref = (p: ListParams, change: Partial<ListParams> = {}) => {
    const next = { ...p, page: 1, ...change }
    return withQuery(listBase(p), {
        state: next.state === 'open' ? undefined : next.state,
        q: next.q,
        sort: next.sort === 'updated' ? undefined : next.sort,
        page: next.page === 1 ? undefined : next.page,
    })
}

export const threadHref = (owner: string, repo: string, item: { kind: Kind; number: number }) =>
    `/${owner}/${repo}/${item.kind === 'pull' ? 'pull' : 'issues'}/${item.number}`

export const listTitle = (kind: Kind) => (kind === 'pull' ? 'Pull requests' : 'Issues')

const columns = {
    labels: 'w-[202px] shrink-0',
    review: 'w-[174px] shrink-0',
    changes: 'w-[145px] shrink-0',
    author: 'w-[142px] shrink-0',
    comments: 'w-12 shrink-0',
    updated: 'w-[78px] shrink-0 text-right',
}

function ThreadRow({ href, item, first }: { href: string; item: Summary; first: boolean }) {
    return (
        <a
            href={href}
            data-cursor={first ? 'true' : undefined}
            class="cursor-row hidden h-[58px] items-center gap-3 border-b border-border pr-3 pl-3 text-[13px] leading-[19px] text-muted-foreground lg:flex"
        >
            <StateIcon of={item} size={18} />
            <span class="w-[49px] shrink-0 font-mono">#{item.number}</span>
            <span
                class="cursor-title min-w-0 flex-1 truncate text-[15px] leading-[22px] font-[520] text-foreground"
                title={item.title}
            >
                {item.title}
            </span>
            {item.kind === 'issue' ? (
                <span class={cx(columns.labels, 'flex gap-1.5 overflow-hidden')}>
                    {item.labels.slice(0, 2).map((label) => (
                        <LabelChip label={label} />
                    ))}
                </span>
            ) : (
                <>
                    <span class={columns.review}>
                        <ReviewChip review={item.review} />
                    </span>
                    <ChangeMeter
                        additions={item.additions}
                        deletions={item.deletions}
                        class={columns.changes}
                    />
                </>
            )}
            <span class={cx(columns.author, 'flex items-center gap-[9px]')}>
                <Person actor={item.author} size={23} />
                <span class="truncate font-[490] text-secondary-foreground">
                    {loginOf(item.author)}
                </span>
            </span>
            <span class={columns.comments}>
                <CommentCount count={item.comments} />
            </span>
            <span class={columns.updated}>{formatAge(item.updatedAt)}</span>
        </a>
    )
}

/** The two-line row of the sidebar on thread pages, and of the lists on small screens. */
export function QueueRow({
    href,
    item,
    current,
    cursor,
    class: className,
}: {
    href: string
    item: Summary
    current?: boolean
    cursor?: boolean
    class?: string
}) {
    return (
        <a
            href={href}
            aria-current={current ? 'page' : undefined}
            data-cursor={cursor ? 'true' : undefined}
            class={cx(
                'group flex min-h-[82px] shrink-0 flex-col justify-center gap-[7px] rounded-md border-l-[3px] border-transparent px-3.5 py-2 text-xs leading-[17px] text-muted-foreground hover:bg-muted aria-[current]:bg-selected-row aria-[current]:text-secondary-foreground',
                className,
            )}
        >
            <span class="flex items-start gap-[9px] text-sm leading-[19px] font-medium text-foreground group-aria-[current]:font-[580]">
                <StateIcon of={item} />
                <span class="cursor-title line-clamp-2 min-w-0 flex-1 [overflow-wrap:anywhere]">
                    {item.title}
                </span>
            </span>
            <span class="flex items-center gap-[7px] pl-[25px]">
                <span class="font-[530] group-aria-[current]:text-foreground">#{item.number}</span>
                <span class="min-w-0 flex-1 truncate">{loginOf(item.author)}</span>
                <CommentCount count={item.comments} size={12} />
                <span class="min-w-[26px] text-right">{formatAge(item.updatedAt)}</span>
            </span>
        </a>
    )
}

/** Loads its options the first time it opens. */
export function FilterMenu({
    p,
    trigger,
    class: className,
    summaryClass,
}: {
    p: Pick<ListParams, 'owner' | 'repo' | 'kind' | 'state'> & Partial<ListParams>
    trigger: Child
    class?: string
    summaryClass?: string
}) {
    const url = withQuery(`/_/filters/${p.owner}/${p.repo}/${p.kind}`, {
        state: p.state,
        sort: p.sort,
        q: p.q,
    })
    return (
        <Menu
            trigger={trigger}
            label="Filter"
            class={cx('filter-menu', className)}
            panelClass="w-[254px]"
            summaryClass={summaryClass}
            data-url={url}
            data-on:toggle="el.open && !el.dataset.loaded && (el.dataset.loaded = 'true', @get(el.dataset.url))"
        >
            <h3 class="flex h-[34px] items-center px-3 text-[13px] leading-[19px] font-[560] text-muted-foreground">
                {p.kind === 'pull' ? 'Review status' : 'Filter by label'}
            </h3>
            <div class="filter-options loads min-h-9" />
        </Menu>
    )
}

const quote = (name: string) => (/[\s:]/.test(name) ? `"${name}"` : name)

export function FilterOptions(props: {
    p: ListParams
    options: ({ label: LabelFilter } | { review: PullFilter })[]
}) {
    const { p } = props
    return (
        <div class="filter-options min-h-9">
            {props.options.map((option) => {
                const filter =
                    'label' in option
                        ? `label:${quote(option.label.name)}`
                        : // Choosing a status replaces the one before it.
                          option.review.query
                const q =
                    'label' in option && !p.q.includes(filter) ? `${p.q} ${filter}`.trim() : filter
                const { count } = 'label' in option ? option.label : option.review
                return (
                    <a
                        href={listHref(p, { q })}
                        class="flex h-9 items-center justify-between gap-2.5 rounded-[5px] px-3 text-[13px] leading-[19px] text-muted-foreground hover:bg-muted focus-visible:bg-muted"
                    >
                        {'label' in option ? (
                            <LabelChip label={option.label} />
                        ) : (
                            <ReviewChip review={option.review.name} />
                        )}
                        {count.toLocaleString('en-US')}
                    </a>
                )
            })}
            {props.options.length === 0 && (
                <p class="px-3 py-2 text-[13px] text-muted-foreground">No labels in use</p>
            )}
        </div>
    )
}

function SortMenu({ p, compact }: { p: ListParams; compact: boolean }) {
    return (
        <Menu
            label="Sort"
            panelClass="w-48"
            summaryClass={compact ? 'icon-button' : actionButton}
            trigger={
                compact ? (
                    <Icon name="arrow-down-wide-narrow" size={19} />
                ) : (
                    <>
                        <Icon
                            name="arrow-down-wide-narrow"
                            size={15}
                            class="text-secondary-foreground"
                        />
                        {sorts[p.sort]}
                    </>
                )
            }
        >
            {(Object.keys(sorts) as Sort[]).map((sort) => (
                <a
                    href={listHref(p, { sort })}
                    aria-current={sort === p.sort ? 'true' : undefined}
                    class="flex h-9 items-center justify-between rounded-[5px] px-3 text-[13px] leading-[19px] font-[510] text-secondary-foreground hover:bg-muted aria-[current]:bg-accent"
                >
                    {sorts[sort]}
                    {sort === p.sort && <Icon name="check" class="text-primary" />}
                </a>
            ))}
        </Menu>
    )
}

const actionButton =
    'inline-flex h-[33px] items-center gap-[7px] rounded-[7px] border border-border bg-background px-3.5 text-[13px] leading-[19px] font-[560] hover:bg-sidebar'

function SearchForm({ p, class: className }: { p: ListParams; class: string }) {
    return (
        <form action={listBase(p)} class={className} role="search">
            {p.state === 'closed' && <input type="hidden" name="state" value="closed" />}
            {p.sort !== 'updated' && <input type="hidden" name="sort" value={p.sort} />}
            <label class="flex h-[34px] items-center gap-2 rounded-[7px] border border-border bg-background px-[9px] focus-within:border-primary">
                <Icon name="search" size={15} class="text-muted-foreground" />
                <input
                    type="search"
                    name="q"
                    value={p.q}
                    data-search="true"
                    autocomplete="off"
                    placeholder={`Search ${listTitle(p.kind).toLowerCase()}`}
                    aria-label={`Search ${listTitle(p.kind).toLowerCase()}`}
                    class="min-w-0 flex-1 bg-transparent text-[13px] leading-[19px] outline-none"
                />
                <Keycap>/</Keycap>
            </label>
        </form>
    )
}

function NoMatches({ p }: { p: ListParams }) {
    const noun = listTitle(p.kind).toLowerCase()
    return (
        <div class="flex min-h-[472px] flex-col items-center justify-center gap-4 text-center">
            <Icon name={p.q ? 'search-x' : 'circle-dashed'} size={36} class="text-folder" />
            <h2 class="text-[21px] leading-[30px] font-semibold tracking-[-0.032em]">
                {p.q ? `No matching ${noun}` : `No ${p.state} ${noun}`}
            </h2>
            {p.q && (
                <>
                    <p class="text-[15px] leading-[22px] text-muted-foreground">
                        Remove a filter or search for something else.
                    </p>
                    <Button icon="x" primary href={listHref(p, { q: '' })} class="w-[145px]">
                        Clear filters
                    </Button>
                </>
            )}
        </div>
    )
}

export function ListPage(props: {
    p: ListParams
    info: Promise<RepoInfo>
    result: Promise<{ items: Summary[]; total: number }>
}) {
    const { p } = props
    const title = listTitle(p.kind)

    const switcher = (info?: RepoInfo) => {
        const counts = {
            open: p.kind === 'pull' ? info?.openPullRequests : info?.openIssues,
            closed: p.kind === 'pull' ? info?.closedPullRequests : info?.closedIssues,
        }
        const segment = (state: 'open' | 'closed', label: string) => ({
            href: listHref(p, { state }),
            active: p.state === state,
            label: (
                <>
                    {label}
                    {!!counts[state] && (
                        <span class="tabular-nums">{counts[state].toLocaleString('en-US')}</span>
                    )}
                </>
            ),
        })
        return (
            <Segments
                class="w-full lg:w-auto lg:min-w-[244px]"
                items={[segment('open', 'Open'), segment('closed', 'Closed')]}
            />
        )
    }

    return (
        <div class="mx-auto w-full max-w-[1280px] px-[18px] pb-6 lg:px-6 lg:pt-2">
            <div class="flex h-[62px] items-center gap-3.5 lg:h-[67px]">
                <h1 class="flex-1 text-[23px] leading-[33px] font-[650] tracking-[-0.032em] lg:text-[28px] lg:leading-[41px] lg:font-[670]">
                    {title}
                </h1>
                <GitHubButton href={`https://github.com${listBase(p)}`} class="max-lg:hidden" />
                <div class="flex gap-5 lg:hidden">
                    <FilterMenu
                        p={p}
                        trigger={<Icon name="list-filter" size={20} />}
                        summaryClass="icon-button"
                    />
                    <SortMenu p={p} compact={true} />
                </div>
            </div>
            <div class="flex flex-col gap-2.5 lg:h-[62px] lg:flex-row lg:items-center">
                <Await promise={props.info} render={switcher} error={() => switcher()} />
                <span class="hidden flex-1 lg:block" />
                <SearchForm p={p} class="w-full lg:w-[285px]" />
                <div class="hidden gap-2.5 lg:flex">
                    <FilterMenu
                        p={p}
                        summaryClass={actionButton}
                        trigger={
                            <>
                                <Icon
                                    name="list-filter"
                                    size={15}
                                    class="text-secondary-foreground"
                                />
                                Filter
                            </>
                        }
                    />
                    <SortMenu p={p} compact={false} />
                </div>
            </div>
            <div class="mt-2.5 hidden h-[38px] items-center gap-3 border-y border-border bg-sidebar px-3 text-[13px] leading-[19px] font-[530] text-muted-foreground lg:flex">
                <span class="flex-1">{p.kind === 'pull' ? 'Pull request' : 'Issue'}</span>
                {p.kind === 'pull' ? (
                    <>
                        <span class={columns.review}>Review</span>
                        <span class={columns.changes}>Changes</span>
                    </>
                ) : (
                    <span class={columns.labels}>Labels</span>
                )}
                <span class={columns.author}>Author</span>
                <span class={columns.comments}>
                    <Icon name="message-square" size={14} />
                </span>
                <span class={columns.updated}>Updated</span>
            </div>
            <Await
                promise={props.result}
                render={({ items, total }) => {
                    if (items.length === 0) {
                        return <NoMatches p={p} />
                    }
                    const first = (p.page - 1) * PAGE_SIZE + 1
                    return (
                        <>
                            <div class="hidden lg:block" data-cursor-list="true">
                                {items.map((item, i) => (
                                    <ThreadRow
                                        href={threadHref(p.owner, p.repo, item)}
                                        item={item}
                                        first={i === 0}
                                    />
                                ))}
                            </div>
                            <div class="mt-2 flex flex-col gap-px lg:hidden">
                                {items.map((item, i) => (
                                    <QueueRow
                                        href={threadHref(p.owner, p.repo, item)}
                                        item={item}
                                        cursor={i === 0}
                                        class="cursor-row queue-row"
                                    />
                                ))}
                            </div>
                            <div class="flex min-h-[52px] flex-wrap items-center justify-between gap-2 text-[13px] leading-[19px] text-muted-foreground">
                                <span>
                                    Showing {first}–{first + items.length - 1} of{' '}
                                    {total.toLocaleString('en-US')} {title.toLowerCase()}
                                </span>
                                <PageStepper
                                    page={p.page}
                                    pages={Math.min(MAX_PAGE, Math.ceil(total / PAGE_SIZE))}
                                    href={(page) => listHref(p, { page })}
                                />
                            </div>
                        </>
                    )
                }}
            />
        </div>
    )
}
