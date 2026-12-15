import { raw } from 'hono/html'
import type { Child } from 'hono/jsx'
import type { Issue, PullRequest, User } from '../github'
import { cx, formatRelativeTime } from '../lib/format'
import { renderMarkdown } from '../lib/markdown'
import { Icon, type IconName } from './icons'
import { Avatar, Await, Labels, PageContainer } from './ui'

export type TimelineComment = {
    kind: 'issue' | 'review'
    id: number
    body: string
    created_at: string
    user: User | null
    path?: string
    line?: number | null
    diff_hunk?: string
}

export type Detail = { kind: 'pull'; data: PullRequest } | { kind: 'issue'; data: Issue }

function StateBadge({ detail }: { detail: Detail }) {
    let label = detail.data.state === 'open' ? 'Open' : 'Closed'
    let color =
        detail.data.state === 'open'
            ? 'bg-open'
            : detail.kind === 'issue'
              ? 'bg-merged'
              : 'bg-closed'
    let icon: IconName =
        detail.kind === 'issue'
            ? detail.data.state === 'open'
                ? 'issue-opened'
                : 'issue-closed'
            : 'git-pull-request'

    if (detail.kind === 'pull') {
        if (detail.data.merged_at) {
            label = 'Merged'
            color = 'bg-merged'
            icon = 'git-merge'
        } else if (detail.data.state === 'closed') {
            icon = 'git-pull-request-closed'
        } else if (detail.data.draft) {
            label = 'Draft'
            color = 'bg-secondary'
        }
    }

    return (
        <span
            class={cx(
                'flex items-center gap-1 rounded-full px-3 py-1 font-medium text-white',
                color,
            )}
        >
            <Icon name={icon} />
            {label}
        </span>
    )
}

function BranchLink({ branch }: { branch: PullRequest['base'] }) {
    const label = branch.repo ? `${branch.repo.owner.login}:${branch.ref}` : branch.ref
    if (!branch.repo) {
        return (
            <code class="rounded bg-[#388bfd26] px-1.5 py-0.5 font-mono text-xs text-link">
                {label}
            </code>
        )
    }
    return (
        <a
            href={`/${branch.repo.owner.login}/${branch.repo.name}?ref=${encodeURIComponent(branch.ref)}`}
            class="rounded bg-[#388bfd26] px-1.5 py-0.5 font-mono text-xs text-link hover:underline"
        >
            {label}
        </a>
    )
}

function DetailHeader({
    detail,
    owner,
    repo,
    tab,
}: {
    detail: Detail
    owner: string
    repo: string
    tab?: 'conversation' | 'files'
}) {
    const d = detail.data
    const base = `/${owner}/${repo}/pull/${d.number}`

    return (
        <>
            <h1 class="mb-2 text-2xl font-semibold">
                {d.title} <span class="font-normal text-muted-foreground">#{d.number}</span>
            </h1>
            <div class="mb-4 flex flex-wrap items-center gap-2 border-b border-border pb-4 text-muted-foreground">
                <StateBadge detail={detail} />
                <span class="font-semibold text-foreground">{d.user.login}</span>
                {detail.kind === 'pull' ? (
                    <>
                        {detail.data.merged_at
                            ? 'merged'
                            : detail.data.state === 'open'
                              ? 'wants to merge'
                              : 'wanted to merge'}{' '}
                        {detail.data.commits} commits into <BranchLink branch={detail.data.base} />{' '}
                        from <BranchLink branch={detail.data.head} />
                        <span>
                            <span class="text-[#3fb950]">+{detail.data.additions}</span>{' '}
                            <span class="text-[#f85149]">-{detail.data.deletions}</span>
                        </span>
                    </>
                ) : (
                    <>
                        opened this issue {formatRelativeTime(d.created_at)} ·{' '}
                        {detail.data.comments} comments
                    </>
                )}
            </div>
            {(d.labels.length > 0 || d.milestone) && (
                <div class="mb-4 flex flex-wrap items-center gap-2">
                    <Labels labels={d.labels} />
                    {d.milestone && (
                        <span class="rounded-full border border-border px-2 py-0.5 text-xs">
                            {d.milestone.title}
                        </span>
                    )}
                </div>
            )}
            {detail.kind === 'pull' && tab && (
                <nav class="mb-4 flex gap-2 border-b border-border">
                    <a
                        href={base}
                        class={cx(
                            '-mb-px border-b-2 px-4 py-2',
                            tab === 'conversation'
                                ? 'border-[#f78166] font-semibold'
                                : 'border-transparent text-muted-foreground hover:text-foreground',
                        )}
                    >
                        Conversation
                    </a>
                    <a
                        href={`${base}/files`}
                        class={cx(
                            '-mb-px border-b-2 px-4 py-2',
                            tab === 'files'
                                ? 'border-[#f78166] font-semibold'
                                : 'border-transparent text-muted-foreground hover:text-foreground',
                        )}
                    >
                        Files changed{' '}
                        <span class="rounded-full bg-secondary px-2 py-0.5 text-xs">
                            {detail.data.changed_files}
                        </span>
                    </a>
                </nav>
            )}
        </>
    )
}

export function DetailLayout(props: {
    detail: Promise<Detail>
    owner: string
    repo: string
    tab?: 'conversation' | 'files'
    children?: Child
}) {
    return (
        <PageContainer>
            <Await
                promise={props.detail}
                render={(detail) => (
                    <DetailHeader
                        detail={detail}
                        owner={props.owner}
                        repo={props.repo}
                        tab={props.tab}
                    />
                )}
            />
            {props.children}
        </PageContainer>
    )
}

export function Markdown({ content }: { content: string }) {
    return <div class="markdown">{raw(renderMarkdown(content))}</div>
}

function CommentCard({
    user,
    createdAt,
    children,
    review,
}: {
    user: User | null
    createdAt: string
    children?: Child
    review?: TimelineComment
}) {
    return (
        <div class="flex gap-3">
            <div class="hidden sm:block">
                <Avatar login={user?.login} size={40} />
            </div>
            <div class="min-w-0 flex-1 overflow-hidden rounded-md border border-border">
                <div class="flex items-center gap-2 border-b border-border bg-muted px-4 py-2 text-muted-foreground">
                    <span class="font-semibold text-foreground">{user?.login ?? 'ghost'}</span>
                    {review ? 'reviewed' : 'commented'} {formatRelativeTime(createdAt)}
                </div>
                {review?.path && (
                    <div class="border-b border-border">
                        <div class="px-4 py-2 font-mono text-xs text-muted-foreground">
                            {review.path}
                            {review.line != null && `:${review.line}`}
                        </div>
                        {review.diff_hunk && (
                            <pre class="overflow-x-auto bg-background px-4 py-2 font-mono text-xs">
                                {review.diff_hunk.split('\n').slice(-6).join('\n')}
                            </pre>
                        )}
                    </div>
                )}
                <div class="p-4">{children}</div>
            </div>
        </div>
    )
}

export type Comments = { comments: TimelineComment[]; truncated: boolean }

// The header above already shows a failed detail, so these render nothing in that case.
export function Conversation(props: {
    detail: Promise<Detail>
    comments: Promise<Comments>
    githubUrl: string
}) {
    return (
        <div class="space-y-4 pb-6">
            <Await
                promise={props.detail.catch(() => null)}
                render={(detail) =>
                    detail && (
                        <CommentCard user={detail.data.user} createdAt={detail.data.created_at}>
                            {detail.data.body ? (
                                <Markdown content={detail.data.body} />
                            ) : (
                                <span class="text-muted-foreground italic">
                                    No description provided.
                                </span>
                            )}
                        </CommentCard>
                    )
                }
            />
            <Await
                promise={props.detail.then(
                    () => props.comments,
                    () => null,
                )}
                render={(res) =>
                    res && (
                        <>
                            {res.comments.map((c) => (
                                <CommentCard
                                    user={c.user}
                                    createdAt={c.created_at}
                                    review={c.kind === 'review' ? c : undefined}
                                >
                                    <Markdown content={c.body} />
                                </CommentCard>
                            ))}
                            {res.truncated && (
                                <a
                                    href={props.githubUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="block py-4 text-center text-link hover:underline"
                                >
                                    See the rest of the comments on GitHub
                                </a>
                            )}
                        </>
                    )
                }
            />
        </div>
    )
}
