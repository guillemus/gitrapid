import { raw } from 'hono/html'
import type { Child } from 'hono/jsx'
import type {
    Actor,
    Check,
    Checks,
    Commit,
    Kind,
    Reference,
    ReviewComment,
    Summary,
    Thread,
    Timeline,
    TimelineItem,
} from '../github'
import { parseHunks } from '../lib/diff'
import { cx, formatDuration, formatRelativeTime, plural, withQuery } from '../lib/format'
import { rewriteHtml } from '../lib/html'
import { BackBar, PanelToggle } from './code'
import { FileIcon, Icon, type IconName } from './icons'
import { FilterMenu, listBase, listTitle, QueueRow, threadHref } from './lists'
import { patchId, PatchLines, withTokens } from './patch'
import {
    Avatar,
    Await,
    Button,
    ChangeMeter,
    Chip,
    CommentCount,
    CopyButton,
    ErrorRecovery,
    GitHubButton,
    LabelChip,
    loginOf,
    Menu,
    menuItem,
    MenuLink,
    Person,
    ReviewChip,
    Segments,
    StateIcon,
    StatePill,
} from './ui'

export type ThreadParams = { owner: string; repo: string; kind: Kind; number: number }
export type ThreadTab = 'conversation' | 'commits' | 'files'

const hrefOf = (p: ThreadParams) => threadHref(p.owner, p.repo, p)

export function ThreadTabs({
    p,
    thread,
    current,
}: {
    p: ThreadParams
    thread: Thread
    current: ThreadTab
}) {
    const { pull } = thread
    if (!pull) {
        return null
    }
    const tab = (id: ThreadTab, icon: IconName, label: string, count: number, path: string) => (
        <a
            href={hrefOf(p) + path}
            aria-current={id === current ? 'page' : undefined}
            class="group -mb-px flex h-[49px] items-center gap-2 border-b-2 border-transparent px-[5px] text-sm leading-5 font-[570] text-secondary-foreground hover:text-foreground aria-[current]:border-primary aria-[current]:text-primary"
        >
            <Icon name={icon} class="text-muted-foreground group-aria-[current]:text-primary" />
            {label}
            <span class="rounded-[5px] bg-muted px-1.5 text-xs leading-[17px] font-[540] text-muted-foreground tabular-nums group-aria-[current]:bg-accent group-aria-[current]:text-primary">
                {count}
            </span>
        </a>
    )
    return (
        <nav class="hidden gap-[23px] border-b border-border md:flex">
            {tab('conversation', 'messages-square', 'Conversation', thread.comments, '')}
            {tab('commits', 'git-commit-horizontal', 'Commits', pull.commits, '/commits')}
            {tab('files', 'files', 'Files changed', pull.changedFiles, '/files')}
        </nav>
    )
}

function BranchLink({
    branch,
    name,
}: {
    branch: { owner: string; repo: string } | null
    name: string
}) {
    const classes =
        'max-w-[280px] truncate rounded-[5px] bg-accent px-1.5 py-0.5 font-mono text-[13px] leading-[19px] font-medium text-primary max-md:text-xs'
    return branch ? (
        <a
            href={withQuery(`/${branch.owner}/${branch.repo}`, { ref: name })}
            class={cx(classes, 'hover:underline')}
            title={name}
        >
            {name}
        </a>
    ) : (
        <span class={classes} title={`${name} (deleted)`}>
            {name}
        </span>
    )
}

function ThreadHeader({ p, thread, tab }: { p: ThreadParams; thread: Thread; tab: ThreadTab }) {
    const { pull } = thread
    const who = thread.state === 'merged' ? (pull?.mergedBy ?? thread.author) : thread.author
    const meter = pull && <ChangeMeter additions={thread.additions} deletions={thread.deletions} />

    return (
        <header>
            <div class="flex min-h-12 items-center gap-2 md:hidden">
                <StatePill of={thread} />
                <span class="text-sm leading-5 font-[550] text-muted-foreground">
                    #{thread.number}
                </span>
                <span class="flex-1" />
                {meter ?? (
                    <span class="flex min-w-0 gap-2 overflow-hidden">
                        {thread.labels.map((label) => (
                            <LabelChip label={label} />
                        ))}
                    </span>
                )}
            </div>
            <div class="flex flex-col justify-center gap-[11px] pb-4 md:min-h-[103px] md:py-3">
                <h1 class="text-[23px] leading-[29px] font-[635] tracking-[-0.032em] [overflow-wrap:anywhere] md:text-[26px] md:leading-[34px] md:font-[650]">
                    {thread.title}{' '}
                    <span class="hidden text-2xl font-[440] text-muted-foreground md:inline">
                        #{thread.number}
                    </span>
                </h1>
                <div class="hidden flex-wrap items-center gap-2.5 text-sm leading-5 text-muted-foreground md:flex">
                    <StatePill of={thread} />
                    <Person actor={who} size={23} />
                    <span class="font-semibold text-foreground">{loginOf(who)}</span>
                    {pull ? (
                        <>
                            {thread.state === 'merged' ? 'merged' : 'proposed'}{' '}
                            {plural(pull.commits, 'commit')} into
                            <BranchLink branch={pull.base} name={pull.base.ref} />
                            from
                            <BranchLink branch={pull.head} name={pull.headRef} />
                            <span class="flex-1" />
                            {meter}
                        </>
                    ) : (
                        <>
                            opened {formatRelativeTime(thread.createdAt)}
                            <span class="ml-3">
                                <CommentCount count={thread.comments} />
                            </span>
                        </>
                    )}
                </div>
                {pull && (
                    <div class="flex items-center gap-[9px] text-muted-foreground md:hidden">
                        <BranchLink branch={pull.base} name={pull.base.ref} />
                        <Icon name="arrow-left" />
                        <BranchLink branch={pull.head} name={pull.headRef} />
                        <a
                            href={`${hrefOf(p)}/commits`}
                            class="ml-auto shrink-0 text-[13px] font-[550] text-primary"
                        >
                            {plural(pull.commits, 'commit')}
                        </a>
                    </div>
                )}
            </div>
            {pull ? (
                <>
                    <ThreadTabs p={p} thread={thread} current={tab} />
                    <Segments
                        class="md:hidden"
                        items={[
                            {
                                label: 'Conversation',
                                href: hrefOf(p),
                                active: tab === 'conversation',
                            },
                            {
                                label: `Files changed ${pull.changedFiles}`,
                                href: `${hrefOf(p)}/files`,
                                active: false,
                            },
                        ]}
                    />
                </>
            ) : (
                <div class="border-b border-border" />
            )}
        </header>
    )
}

export const Html = ({ html }: { html: string }) => (
    <div class="markdown min-w-0" data-ignore="true">
        {raw(rewriteHtml(html))}
    </div>
)

function Post(props: {
    actor: Actor | null
    createdAt: string
    url: string
    note?: Child
    children: Child
}) {
    return (
        <article
            id={/#(.+)$/.exec(props.url)?.[1]}
            class="flex flex-col gap-3 border-b border-border py-[17px] md:gap-2.5 md:py-5"
        >
            <div class="flex items-center gap-2 text-sm leading-5 md:gap-2.5">
                <Person actor={props.actor} size={31} />
                <span class="truncate font-[650]">{loginOf(props.actor)}</span>
                <span class="text-[13px] leading-[19px] whitespace-nowrap text-muted-foreground">
                    {formatRelativeTime(props.createdAt)}
                </span>
                {props.note}
                <span class="flex-1" />
                <PostMenu url={props.url} />
            </div>
            <div class="flex min-w-0 flex-col gap-3 pb-2 md:pl-[42px]">{props.children}</div>
        </article>
    )
}

export const PostMenu = ({ url }: { url: string }) => (
    <Menu trigger={<Icon name="ellipsis" />} label="More">
        <button type="button" class={menuItem} data-copy={url}>
            <Icon name="link" class="text-muted-foreground" />
            Copy link
        </button>
        <MenuLink icon="external-link" href={url} external>
            Open on GitHub
        </MenuLink>
    </Menu>
)

function Excerpt({ p, comment }: { p: ThreadParams; comment: ReviewComment }) {
    const { path, line, startLine, diffHunk } = comment
    const href = `${hrefOf(p)}/files#${patchId(path)}`
    const hunk = parseHunks(diffHunk)[0]
    const shown = hunk && { ...hunk, lines: hunk.lines.slice(-4) }

    return (
        <>
            <a
                href={href}
                class="flex min-w-0 items-center gap-2 font-mono text-xs leading-[17px] font-[520] text-primary md:hidden"
            >
                <FileIcon path={path} />
                <span class="truncate">{path}</span>
                {line && (
                    <span class="shrink-0">
                        L{startLine ? `${startLine}–` : ''}
                        {line}
                    </span>
                )}
            </a>
            <div class="hidden overflow-hidden rounded-lg border border-border md:block">
                <a
                    href={href}
                    class="flex h-[34px] items-center gap-[9px] border-b border-border px-[13px] text-muted-foreground hover:text-foreground"
                >
                    <Icon name="file-code" size={15} />
                    <span class="flex-1 truncate font-mono text-xs leading-[17px] font-[550] text-secondary-foreground">
                        {path}
                    </span>
                    <Icon name="arrow-up-right" size={14} />
                </a>
                {shown && (
                    <div class="overflow-x-auto">
                        <div class="min-w-max font-mono text-[13px]">
                            <PatchLines lines={withTokens(path, shown.lines)} single={true} />
                        </div>
                    </div>
                )}
            </div>
        </>
    )
}

function ReviewNote({ state }: { state: string }) {
    const notes: Record<string, [string, string]> = {
        APPROVED: ['bg-added text-green', 'Approved'],
        CHANGES_REQUESTED: ['bg-removed text-red', 'Changes requested'],
        DISMISSED: ['bg-muted text-secondary-foreground', 'Dismissed'],
    }
    const note = notes[state]
    return note ? <Chip class={note[0]}>{note[1]}</Chip> : null
}

const Event = (props: { icon: Child; children: Child; end?: Child }) => (
    <div class="flex min-h-14 items-center gap-[11px] border-b border-border py-2.5 pl-1.5 text-sm leading-5 text-muted-foreground">
        {props.icon}
        <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
            {props.children}
        </div>
        {props.end}
    </div>
)

const eventIcons = {
    reopened: { name: 'circle-dot', class: 'text-green' },
    draft: { name: 'git-pull-request-draft', class: '' },
    ready: { name: 'eye', class: '' },
    push: { name: 'git-commit-horizontal', class: '' },
    user: { name: 'user', class: '' },
} as const

const who = (actor: Actor | null) => (
    <span class="font-[620] text-foreground">{loginOf(actor)}</span>
)

function ReferenceLink({ p, to }: { p: ThreadParams; to: Reference }) {
    const local = to.owner === p.owner && to.repo === p.repo
    return (
        <a
            href={threadHref(to.owner, to.repo, to)}
            class="font-[530] text-primary [overflow-wrap:anywhere] hover:underline"
        >
            {to.title} {!local && `${to.owner}/${to.repo}`}#{to.number}
        </a>
    )
}

function Item({ p, item }: { p: ThreadParams; item: TimelineItem }) {
    const time = formatRelativeTime(item.createdAt)
    switch (item.type) {
        case 'comment':
            return (
                <Post actor={item.actor} createdAt={item.createdAt} url={item.url}>
                    <Html html={item.bodyHTML} />
                </Post>
            )
        case 'review':
            if (!item.bodyHTML && item.comments.length === 0) {
                return (
                    <Event
                        icon={
                            <Icon
                                name={item.state === 'APPROVED' ? 'circle-check' : 'eye'}
                                size={18}
                                class={item.state === 'APPROVED' ? 'text-green' : ''}
                            />
                        }
                    >
                        {who(item.actor)}
                        {item.state === 'APPROVED' ? 'approved this' : 'reviewed this'} {time}
                    </Event>
                )
            }
            return (
                <Post
                    actor={item.actor}
                    createdAt={item.createdAt}
                    url={item.url}
                    note={<ReviewNote state={item.state} />}
                >
                    {item.bodyHTML && <Html html={item.bodyHTML} />}
                    {item.comments.map((comment) => (
                        <>
                            {!comment.isReply && <Excerpt p={p} comment={comment} />}
                            <Html html={comment.bodyHTML} />
                        </>
                    ))}
                </Post>
            )
        case 'labels':
            return (
                <Event icon={<Icon name="tag" size={18} class="text-purple" />}>
                    {who(item.actor)}
                    {item.added.length > 0 && (
                        <>
                            {item.added.length === 1 && item.removed.length === 0
                                ? 'added the label'
                                : 'added'}
                            {item.added.map((label) => (
                                <LabelChip label={label} />
                            ))}
                        </>
                    )}
                    {item.removed.length > 0 && (
                        <>
                            {item.added.length > 0 ? 'and removed' : 'removed'}
                            {item.removed.map((label) => (
                                <LabelChip label={label} />
                            ))}
                        </>
                    )}
                    <span>{time}</span>
                </Event>
            )
        case 'commit':
            return (
                <Event
                    icon={<Icon name="git-commit-horizontal" size={18} />}
                    end={
                        <a
                            href={`${hrefOf(p)}/files?commit=${item.oid}`}
                            class="font-mono text-[13px] leading-[19px] text-primary hover:underline"
                        >
                            {item.oid.slice(0, 7)}
                        </a>
                    }
                >
                    {who(item.actor)}
                    <span class="min-w-0 text-secondary-foreground [overflow-wrap:anywhere]">
                        {item.message}
                    </span>
                </Event>
            )
        case 'linked':
            return (
                <Event icon={<StateIcon of={item.source} size={18} />}>
                    {who(item.actor)} linked <ReferenceLink p={p} to={item.source} />
                </Event>
            )
        case 'closed':
            return (
                <>
                    {item.by && (
                        <Event icon={<StateIcon of={item.by} size={18} />}>
                            {who(item.actor)} {item.by.state === 'merged' ? 'merged' : 'closed'}{' '}
                            <ReferenceLink p={p} to={item.by} />
                        </Event>
                    )}
                    <Event icon={<StateIcon of={{ kind: p.kind, state: 'closed' }} size={18} />}>
                        {who(item.actor)}
                        {p.kind === 'issue' ? 'closed this issue' : 'closed this'}
                        {item.reason === 'NOT_PLANNED' && ' as not planned'}
                        {item.reason === 'DUPLICATE' && ' as a duplicate'} {time}
                    </Event>
                </>
            )
        case 'merged':
            return (
                <Event icon={<Icon name="git-merge" size={18} class="text-purple" />}>
                    {who(item.actor)} merged{' '}
                    {item.oid && (
                        <>
                            commit
                            <a
                                href={`https://github.com/${p.owner}/${p.repo}/commit/${item.oid}`}
                                target="_blank"
                                class="font-mono text-[13px] leading-[19px] text-primary hover:underline"
                            >
                                {item.oid.slice(0, 7)}
                            </a>
                        </>
                    )}
                    into {item.into} {time}
                </Event>
            )
        case 'renamed':
            return (
                <Event icon={<Icon name="pencil" size={17} />}>
                    {who(item.actor)} renamed this to
                    <span class="text-secondary-foreground">{item.title}</span> {time}
                </Event>
            )
        case 'text': {
            const icon = eventIcons[item.icon]
            return (
                <Event icon={<Icon name={icon.name} size={18} class={icon.class} />}>
                    {who(item.actor)} {item.text} {time}
                </Event>
            )
        }
    }
}

const commentsIn = (items: TimelineItem[]) =>
    items.reduce(
        (sum, item) =>
            sum +
            (item.type === 'comment'
                ? 1
                : item.type === 'review'
                  ? item.comments.length + (item.bodyHTML ? 1 : 0)
                  : 0),
        0,
    )

/** `left` is how many comments come after the ones already on the page. */
export function TimelineItems(props: { p: ThreadParams; timeline: Timeline; left: number }) {
    const { p, timeline } = props
    // GitHub reports a merge as both merged and closed.
    const merged = timeline.items.some((item) => item.type === 'merged')
    const items = timeline.items.filter((item) => !(merged && item.type === 'closed'))
    const left = Math.max(0, props.left - commentsIn(items))

    return (
        <>
            {items.map((item) => (
                <Item p={p} item={item} />
            ))}
            {timeline.next && <LoadMore p={p} next={timeline.next} left={left} />}
        </>
    )
}

export const moreId = (cursor: string) => `more-${cursor.replace(/[^\w-]/g, '')}`

function LoadMore({ p, next, left }: { p: ThreadParams; next: string; left: number }) {
    const attributes = {
        type: 'button',
        'data-url': withQuery(`/_/timeline/${p.owner}/${p.repo}/${p.kind}/${p.number}`, {
            after: next,
            left,
        }),
        'data-on:click': "el.ariaBusy || (el.ariaBusy = 'true', @get(el.dataset.url))",
    } as const
    const label = left > 0 ? plural(left, 'comment').replace(' ', ' more ') : 'more activity'

    return (
        <div id={moreId(next)}>
            {p.kind === 'issue' ? (
                <button
                    {...attributes}
                    class="mt-px flex h-11 w-full items-center justify-center gap-2 rounded-[7px] border border-border bg-sidebar text-sm leading-5 font-[550] text-primary hover:bg-muted aria-busy:opacity-60"
                >
                    <Icon name="messages-square" size={15} />
                    Load {label}
                </button>
            ) : (
                <div class="flex min-h-[63px] items-center justify-between">
                    <button
                        {...attributes}
                        class="flex items-center gap-2.5 text-sm leading-5 font-[550] text-primary hover:underline aria-busy:opacity-60"
                    >
                        <Icon
                            name="messages-square"
                            size={15}
                            class="hidden text-muted-foreground md:block"
                        />
                        {left > 0 ? label : 'Load more activity'}
                    </button>
                    <Button icon="files" primary href={`${hrefOf(p)}/files`}>
                        View changes
                    </Button>
                </div>
            )}
        </div>
    )
}

const Fact = (props: { label: string; children: Child; class?: string }) => (
    <section class={cx('flex flex-col gap-[9px] border-b border-border py-[15px]', props.class)}>
        <h2 class="text-[13px] leading-[19px] font-[520] text-muted-foreground">{props.label}</h2>
        {props.children}
    </section>
)

const People = ({ people }: { people: Actor[] }) => (
    <div class="flex flex-col gap-2">
        {people.map((person) => (
            <a
                href={`/${person.login}`}
                class="flex items-center gap-2 text-sm leading-5 font-[510] hover:underline"
            >
                <Person actor={person} size={24} />
                <span class="truncate">{person.login}</span>
            </a>
        ))}
    </div>
)

function ChecksSummary({ p, checks }: { p: ThreadParams; checks: Checks }) {
    const { passed, failed, pending } = checks
    const [icon, color, text]: [IconName, string, string] =
        failed > 0
            ? ['circle-x', 'text-red', `${failed} failed`]
            : pending > 0
              ? ['circle-dashed', 'text-amber', `${pending} running`]
              : ['circle-check', 'text-green', `${passed} passed`]
    return (
        <a
            href={`${hrefOf(p)}/commits#checks`}
            class="flex items-center gap-2 text-sm leading-5 font-medium text-secondary-foreground hover:underline"
        >
            <Icon name={icon} class={color} />
            {text}
        </a>
    )
}

function Facts({ p, thread }: { p: ThreadParams; thread: Thread }) {
    const { pull, references, labels } = thread
    const links = references.length > 0 && (
        <Fact
            label={
                (p.kind === 'issue' ? 'Pull request' : 'Linked issue') +
                (references.length > 1 ? 's' : '')
            }
        >
            {references.map((to) => (
                <div class="flex items-start gap-2 text-[13px] leading-5">
                    <span class="mt-0.5">
                        <StateIcon of={to} />
                    </span>
                    <span class="min-w-0">
                        <ReferenceLink p={p} to={to} />
                    </span>
                </div>
            ))}
        </Fact>
    )
    const milestone = thread.milestone && (
        <Fact label="Milestone">
            <span class="flex items-center gap-2 text-sm leading-5 font-[510] text-secondary-foreground">
                <Icon name="milestone" class="text-muted-foreground" />
                {thread.milestone}
            </span>
        </Fact>
    )
    const assignees = thread.assignees.length > 0 && (
        <Fact label={thread.assignees.length > 1 ? 'Assignees' : 'Assignee'}>
            <People people={thread.assignees} />
        </Fact>
    )
    const labelFact = labels.length > 0 && (
        <Fact label="Labels" class={pull ? undefined : 'max-md:hidden'}>
            <span class="flex flex-wrap gap-2">
                {labels.map((label) => (
                    <LabelChip label={label} />
                ))}
            </span>
        </Fact>
    )

    if (!pull) {
        return (
            <>
                {assignees}
                {labelFact}
                {milestone}
                {links}
                <Fact label="Participants">
                    <span class="flex flex-wrap gap-2.5">
                        {thread.participants.map((person) => (
                            <a href={`/${person.login}`} title={person.login}>
                                <Person actor={person} size={24} />
                            </a>
                        ))}
                    </span>
                </Fact>
            </>
        )
    }
    return (
        <>
            <Fact label="Review status">
                <span>
                    <ReviewChip review={thread.review} />
                </span>
            </Fact>
            {pull.reviewers.length > 0 && (
                <Fact label={pull.reviewers.length > 1 ? 'Reviewers' : 'Reviewer'}>
                    <People people={pull.reviewers} />
                </Fact>
            )}
            {pull.checks && (
                <Fact label="Checks">
                    <ChecksSummary p={p} checks={pull.checks} />
                </Fact>
            )}
            {links}
            {assignees}
            {labelFact}
            {milestone}
        </>
    )
}

function Conversation({ p, thread }: { p: ThreadParams; thread: Thread }) {
    return (
        <div class="xl:grid xl:grid-cols-[minmax(0,1fr)_222px] xl:gap-[88px]">
            <div class="min-w-0">
                <Post actor={thread.author} createdAt={thread.createdAt} url={thread.url}>
                    {thread.bodyHTML ? (
                        <Html html={thread.bodyHTML} />
                    ) : (
                        <p class="text-[15px] leading-6 text-muted-foreground">
                            No description provided.
                        </p>
                    )}
                </Post>
                <TimelineItems p={p} timeline={thread.timeline} left={thread.comments} />
            </div>
            <aside>
                <Facts p={p} thread={thread} />
            </aside>
        </div>
    )
}

const checkIcons: Record<Check['state'], [IconName, string]> = {
    passed: ['circle-check', 'text-green'],
    failed: ['circle-x', 'text-red'],
    pending: ['circle-dashed', 'text-amber'],
    skipped: ['circle-slash', 'text-faint'],
}

const CheckIcon = ({ state, size = 17 }: { state: Check['state']; size?: number }) => {
    const [name, color] = checkIcons[state]
    return <Icon name={name} size={size} class={color} />
}

function Commits(props: { p: ThreadParams; commits: Commit[]; checks: Check[] }) {
    const { p, checks } = props
    const summary = (['failed', 'pending', 'passed', 'skipped'] as const)
        .map((state) => [checks.filter((c) => c.state === state).length, state] as const)
        .filter(([count]) => count > 0)
        .map(([count, state]) => `${count} ${state === 'pending' ? 'running' : state}`)
        .join(', ')

    return (
        <>
            {props.commits.map((commit) => (
                <div class="flex min-h-[108px] items-center gap-[18px] border-b border-border py-4">
                    <Icon
                        name="git-commit-horizontal"
                        size={22}
                        class="hidden text-primary md:block"
                    />
                    <div class="flex min-w-0 flex-1 flex-col gap-2.5">
                        <a
                            href={`${hrefOf(p)}/files?commit=${commit.oid}`}
                            class="text-base leading-[23px] font-[590] [overflow-wrap:anywhere] hover:underline"
                        >
                            {commit.message}
                        </a>
                        <span class="flex items-center gap-2 text-[13px] leading-[19px] text-muted-foreground">
                            <Avatar src={commit.avatarUrl} size={22} />
                            <span class="truncate font-semibold text-secondary-foreground">
                                {commit.author}
                            </span>
                            {formatRelativeTime(commit.committedDate)}
                        </span>
                    </div>
                    <ChangeMeter
                        additions={commit.additions}
                        deletions={commit.deletions}
                        class="max-md:hidden"
                    />
                    {commit.check && <CheckIcon state={commit.check} size={16} />}
                    <a
                        href={`${hrefOf(p)}/files?commit=${commit.oid}`}
                        class="font-mono text-[13px] leading-[19px] font-[530] text-primary hover:underline"
                    >
                        {commit.oid.slice(0, 7)}
                    </a>
                    <CopyButton text={commit.oid} label="Copy commit hash" size={15} />
                </div>
            ))}
            {checks.length > 0 && (
                <section id="checks" class="pb-10">
                    <div class="flex h-16 items-center justify-between gap-3">
                        <h2 class="text-base leading-[23px] font-[640]">
                            Checks on the latest commit
                        </h2>
                        <Chip>{summary}</Chip>
                    </div>
                    {checks.map((check) => (
                        <a
                            href={check.url ?? undefined}
                            target="_blank"
                            class="flex h-[54px] items-center gap-3 border-b border-border text-sm leading-5 hover:bg-sidebar"
                        >
                            <CheckIcon state={check.state} />
                            <span class="min-w-0 flex-1 truncate font-[520]">{check.name}</span>
                            <span class="text-[13px] leading-[19px] font-[460] text-muted-foreground">
                                {check.startedAt &&
                                    check.completedAt &&
                                    formatDuration(check.startedAt, check.completedAt)}
                            </span>
                            <Icon name="arrow-up-right" size={15} class="text-muted-foreground" />
                        </a>
                    ))}
                </section>
            )}
        </>
    )
}

export function Queue(props: {
    p: ThreadParams
    state: 'open' | 'closed' /** Missing when GitHub failed. */
    items: Summary[] | null
}) {
    const { p, state } = props
    const base = listBase(p)
    const url = `/_/queue/${p.owner}/${p.repo}/${p.kind}/${p.number}`
    const segment = (value: 'open' | 'closed', label: string) => ({
        label,
        active: state === value,
        href: withQuery(base, { state: value === 'open' ? undefined : value }),
        attributes: {
            'data-url': `${url}?state=${value}`,
            'data-on:click': 'evt.preventDefault(); @get(el.dataset.url)',
        },
    })

    return (
        <aside
            id="queue"
            class="side fixed top-16 bottom-0 left-0 hidden w-[290px] flex-col border-r border-border bg-sidebar px-[15px] md:flex xl:w-[350px]"
        >
            <div class="flex h-[58px] shrink-0 items-center gap-4">
                <h2 class="flex-1 text-[17px] leading-[25px] font-[650]">{listTitle(p.kind)}</h2>
                <FilterMenu
                    p={{ ...p, state }}
                    trigger={<Icon name="list-filter" />}
                    summaryClass="icon-button"
                />
                <button
                    type="button"
                    class="icon-button"
                    data-toggle-side="true"
                    aria-label="Hide the list"
                    title="Hide the list"
                >
                    <Icon name="panel-left-close" />
                </button>
            </div>
            <Segments items={[segment('open', 'Open'), segment('closed', 'Closed')]} />
            <nav class="-mx-[15px] mt-2 flex min-h-0 flex-1 flex-col gap-[3px] overflow-y-auto px-[15px] pb-2">
                {props.items?.map((item) => (
                    <QueueRow
                        href={threadHref(p.owner, p.repo, item)}
                        item={item}
                        current={item.number === p.number}
                    />
                ))}
                {!props.items?.length && (
                    <p class="py-10 text-center text-[13px] text-muted-foreground">
                        {props.items ? `Nothing ${state}` : 'Could not load this list'}
                    </p>
                )}
            </nav>
            <a
                href={withQuery(base, { state: state === 'open' ? undefined : state })}
                class="flex h-[54px] shrink-0 items-center gap-2 border-t border-border px-3 text-[13px] leading-[19px] font-[550] text-primary hover:underline"
            >
                View all {listTitle(p.kind).toLowerCase()}
                <Icon name="arrow-up-right" size={14} />
            </a>
        </aside>
    )
}

const StepButton = ({ step, icon, label }: { step: number; icon: IconName; label: string }) => (
    <button
        type="button"
        class="icon-button"
        data-step={String(step)}
        aria-label={label}
        title={label}
    >
        <Icon name={icon} />
    </button>
)

export function ThreadPage(props: {
    p: ThreadParams
    tab: 'conversation' | 'commits'
    thread: Promise<Thread>
    queue: Promise<Summary[]>
    commits?: Promise<{ commits: Commit[]; checks: Check[] }>
}) {
    const { p, tab } = props
    const githubUrl = `https://github.com${hrefOf(p)}`
    const title = listTitle(p.kind)

    return (
        <div class="flex flex-1">
            {/* Holds the place of the list, which arrives after the thread. */}
            <div class="side hidden w-[290px] shrink-0 border-r border-border bg-sidebar md:block xl:w-[350px]" />
            <div class="flex min-w-0 flex-1 flex-col">
                <div class="sticky top-16 z-20 hidden h-[54px] shrink-0 items-center gap-[15px] border-b border-border bg-background px-6 md:flex">
                    <PanelToggle label="Toggle the list" />
                    <span class="h-[17px] w-px bg-border" />
                    <nav class="flex min-w-0 flex-1 items-center gap-3 text-sm leading-5">
                        <a
                            href={listBase(p)}
                            class="font-[520] text-muted-foreground hover:text-foreground"
                        >
                            {title}
                        </a>
                        <Icon name="chevron-right" size={13} class="text-faint" />
                        <span class="font-semibold">#{p.number}</span>
                        <button
                            type="button"
                            class="icon-button"
                            data-copy-link="true"
                            aria-label="Copy link"
                            title="Copy link"
                        >
                            <Icon name="link" size={15} />
                        </button>
                    </nav>
                    <StepButton step={-1} icon="chevron-up" label="Previous (K)" />
                    <StepButton step={1} icon="chevron-down" label="Next (J)" />
                    <GitHubButton href={githubUrl} />
                </div>
                <BackBar href={listBase(p)} label={title} githubUrl={githubUrl} />
                <div class="mx-auto flex w-full max-w-[1220px] flex-1 flex-col px-[18px] pt-1 pb-8 md:px-6 md:pt-0 xl:px-10">
                    <Await
                        promise={props.thread}
                        render={(thread) => (
                            <>
                                <ThreadHeader p={p} thread={thread} tab={tab} />
                                {tab === 'conversation' && <Conversation p={p} thread={thread} />}
                            </>
                        )}
                        error={(error) => <ErrorRecovery error={error} githubUrl={githubUrl} />}
                    />
                    {props.commits && (
                        <Await
                            promise={props.commits}
                            render={({ commits, checks }) => (
                                <Commits p={p} commits={commits} checks={checks} />
                            )}
                        />
                    )}
                </div>
            </div>
            {/* Last in the document, so the thread never waits for it. */}
            <Await
                promise={Promise.all([props.thread, props.queue])}
                render={([thread, items]) => (
                    <Queue
                        p={p}
                        state={
                            thread.state === 'open' || thread.state === 'draft' ? 'open' : 'closed'
                        }
                        items={
                            items.some((item) => item.number === p.number)
                                ? items
                                : [thread, ...items]
                        }
                    />
                )}
                error={() => null}
            />
        </div>
    )
}
