import type { Issue, PullRequest } from '../github'
import { formatRelativeTime, withQuery } from '../lib/format'
import { Icon } from './icons'
import { Await, Empty, Labels, PageContainer, Pagination, StateTabs } from './ui'

type Item = { kind: 'pull' | 'issue'; data: PullRequest | Issue }

export function StateIcon({ item }: { item: Item }) {
    if (item.kind === 'issue') {
        return item.data.state === 'open' ? (
            <Icon name="issue-opened" class="text-[#3fb950]" />
        ) : (
            <Icon name="issue-closed" class="text-[#ab7df8]" />
        )
    }
    const pr = item.data as PullRequest
    if (pr.state === 'open') {
        return (
            <Icon
                name="git-pull-request"
                class={pr.draft ? 'text-muted-foreground' : 'text-[#3fb950]'}
            />
        )
    }
    return pr.merged_at ? (
        <Icon name="git-merge" class="text-[#ab7df8]" />
    ) : (
        <Icon name="git-pull-request-closed" class="text-[#f85149]" />
    )
}

function ListItem({ owner, repo, item }: { owner: string; repo: string; item: Item }) {
    const path = item.kind === 'pull' ? 'pull' : 'issues'
    return (
        <a
            href={`/${owner}/${repo}/${path}/${item.data.number}`}
            class="flex gap-3 border-b border-border p-3 last:border-b-0 hover:bg-accent"
        >
            <span class="mt-0.5 shrink-0">
                <StateIcon item={item} />
            </span>
            <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span class="font-semibold">{item.data.title}</span>
                    <Labels labels={item.data.labels} />
                </div>
                <div class="mt-1 text-xs text-muted-foreground">
                    #{item.data.number} opened {formatRelativeTime(item.data.created_at)} by{' '}
                    {item.data.user.login}
                    {item.data.milestone && <> · {item.data.milestone.title}</>}
                </div>
            </div>
            {!!item.data.comments && (
                <span class="flex shrink-0 items-center gap-1 text-muted-foreground">
                    <Icon name="comment" />
                    {item.data.comments}
                </span>
            )}
        </a>
    )
}

export function ListPage(props: {
    kind: 'pull' | 'issue'
    owner: string
    repo: string
    state: 'open' | 'closed'
    page: number
    items: Promise<{ items: (PullRequest | Issue)[]; hasNext: boolean }>
}) {
    const base = `/${props.owner}/${props.repo}/${props.kind === 'pull' ? 'pulls' : 'issues'}`
    const noun = props.kind === 'pull' ? 'pull requests' : 'issues'

    return (
        <PageContainer>
            <div class="flex h-12 items-center justify-between">
                <StateTabs
                    state={props.state}
                    href={(state) =>
                        withQuery(base, { state: state === 'open' ? undefined : state })
                    }
                />
                <Await
                    promise={props.items}
                    render={(res) => (
                        <Pagination
                            page={props.page}
                            hasNext={res.hasNext}
                            href={(page) =>
                                withQuery(base, {
                                    state: props.state === 'open' ? undefined : props.state,
                                    page: page === 1 ? undefined : page,
                                })
                            }
                        />
                    )}
                    error={() => null}
                />
            </div>
            <div class="mt-2 overflow-hidden rounded-md border border-border">
                <Await
                    promise={props.items}
                    render={({ items }) =>
                        items.length === 0 ? (
                            <Empty>
                                There are no {props.state} {noun}.
                            </Empty>
                        ) : (
                            items.map((data) => (
                                <ListItem
                                    owner={props.owner}
                                    repo={props.repo}
                                    item={{ kind: props.kind, data }}
                                />
                            ))
                        )
                    }
                />
            </div>
        </PageContainer>
    )
}
