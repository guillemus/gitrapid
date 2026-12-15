import type { Child } from 'hono/jsx'
import type { Repository } from '../github'
import { formatCount, formatRelativeTime } from '../lib/format'
import type { Session } from '../sessions'
import { Icon } from './icons'
import { HomeLayout } from './layout'
import { Avatar, Await, Button, Chip, ownerAvatar, PageStepper } from './ui'

const explore = ['TanStack/query', 'withastro/astro', 'microsoft/typescript-go', 'sst/opencode']

const languageColors: Record<string, string> = {
    TypeScript: 'bg-primary',
    JavaScript: 'bg-amber',
    Go: 'bg-teal',
    Shell: 'bg-green',
    Nushell: 'bg-green',
    Python: 'bg-primary',
    Rust: 'bg-amber',
    Odin: 'bg-primary',
    Ruby: 'bg-red',
    Java: 'bg-red',
    Kotlin: 'bg-purple',
    Swift: 'bg-amber',
    CSS: 'bg-purple',
    HTML: 'bg-red',
    C: 'bg-muted-foreground',
    'C++': 'bg-red',
    'C#': 'bg-green',
    PHP: 'bg-purple',
}

function RepositoryRow({
    repo,
    showOwner,
    first,
}: {
    repo: Repository
    showOwner: boolean
    first: boolean
}) {
    return (
        <a
            href={`/${repo.full_name}`}
            class="cursor-row flex min-h-[91px] items-center gap-4 border-b border-border px-3.5 py-3"
            data-cursor={first ? 'true' : undefined}
        >
            <Avatar src={repo.owner.avatar_url} size={36} />
            <span class="flex min-w-0 flex-1 flex-col gap-1.5">
                <span class="flex items-center gap-1.5 text-base leading-[23px]">
                    {showOwner && (
                        <>
                            <span class="truncate font-[490] text-muted-foreground">
                                {repo.owner.login}
                            </span>
                            <span class="text-faint">/</span>
                        </>
                    )}
                    <span class="cursor-title truncate font-[620]">{repo.name}</span>
                    {repo.private && <Chip>Private</Chip>}
                </span>
                {repo.description && (
                    <span class="truncate text-sm leading-5 font-[440] text-muted-foreground">
                        {repo.description}
                    </span>
                )}
            </span>
            <span class="flex shrink-0 items-center gap-3.5 text-[13px] leading-[19px] text-secondary-foreground">
                <span class="hidden w-[136px] items-center gap-2 md:flex">
                    {repo.language && (
                        <>
                            <span
                                class={`size-2.5 shrink-0 rounded-full ${languageColors[repo.language] ?? 'bg-faint'}`}
                            />
                            <span class="truncate">{repo.language}</span>
                        </>
                    )}
                </span>
                <span class="hidden w-[75px] items-center gap-1.5 md:flex">
                    <Icon name="star" size={15} class="text-muted-foreground" />
                    {formatCount(repo.stargazers_count)}
                </span>
                <span class="hidden text-right text-muted-foreground first-letter:uppercase sm:inline-block md:w-[134px]">
                    {repo.pushed_at && formatRelativeTime(repo.pushed_at)}
                </span>
            </span>
        </a>
    )
}

function RepositoryList({ repos, showOwner }: { repos: Repository[]; showOwner: boolean }) {
    return (
        <div class="border-t border-border" data-cursor-list="true">
            {repos.map((repo, i) => (
                <RepositoryRow repo={repo} showOwner={showOwner} first={i === 0} />
            ))}
            {repos.length === 0 && (
                <p class="py-16 text-center text-[15px] text-muted-foreground">
                    No repositories yet
                </p>
            )}
        </div>
    )
}

const Page = ({ children }: { children: Child }) => (
    <div class="mx-auto flex w-full max-w-[1128px] flex-1 flex-col px-4 pt-4 pb-10 md:px-6 md:pt-[34px]">
        {children}
    </div>
)

export function DashboardPage(props: { session: Session; repos: Promise<Repository[]> }) {
    return (
        <HomeLayout session={props.session} label="Repositories">
            <Page>
                <div class="flex min-h-[94px] flex-wrap items-center gap-3 pb-3 md:pb-0">
                    <h1 class="flex-1 text-[28px] leading-[41px] font-[655] tracking-[-0.032em] whitespace-nowrap">
                        Recent repositories
                    </h1>
                    <form action="/_/go" class="flex w-full gap-3 sm:w-auto">
                        <label class="flex h-[37px] min-w-0 flex-1 items-center gap-[11px] rounded-lg border border-line bg-background px-3.5 focus-within:border-primary sm:w-[275px]">
                            <Icon name="book-marked" class="text-muted-foreground" />
                            <input
                                name="repo"
                                required
                                autocomplete="off"
                                autocapitalize="off"
                                placeholder="owner/repository"
                                aria-label="Repository"
                                class="min-w-0 flex-1 bg-transparent text-[15px] leading-[22px] font-[460] outline-none"
                            />
                        </label>
                        <Button icon="corner-down-left" primary class="h-[37px]">
                            Open
                        </Button>
                    </form>
                </div>
                <Await
                    promise={props.repos}
                    render={(repos) => <RepositoryList repos={repos} showOwner={true} />}
                />
                <nav class="flex flex-wrap items-center gap-x-[25px] gap-y-3 py-7 text-sm leading-5">
                    <span class="mr-1.5 font-[560] text-muted-foreground">Explore</span>
                    {explore.map((name) => (
                        <a
                            href={`/${name}`}
                            class="flex items-center gap-[7px] font-[510] text-primary hover:underline"
                        >
                            <Icon name="book-marked" size={15} class="text-muted-foreground" />
                            {name}
                        </a>
                    ))}
                </nav>
            </Page>
        </HomeLayout>
    )
}

export function OwnerPage(props: {
    session: Session
    owner: string
    page: number
    result: Promise<{ repos: Repository[]; pages: number }>
}) {
    return (
        <HomeLayout session={props.session} label={props.owner}>
            <Page>
                <Await
                    promise={props.result}
                    render={({ repos, pages }) => (
                        <>
                            <div class="flex min-h-[94px] items-center gap-3">
                                <Avatar src={ownerAvatar(props.owner)} size={45} />
                                <div class="min-w-0 flex-1">
                                    <h1 class="truncate text-[26px] leading-[38px] font-[650] tracking-[-0.032em]">
                                        {props.owner}
                                    </h1>
                                    <p class="text-sm leading-5 text-muted-foreground">
                                        Repositories
                                    </p>
                                </div>
                                <PageStepper
                                    page={props.page}
                                    pages={pages}
                                    href={(page) =>
                                        page === 1
                                            ? `/${props.owner}`
                                            : `/${props.owner}?page=${page}`
                                    }
                                />
                            </div>
                            <RepositoryList repos={repos} showOwner={false} />
                        </>
                    )}
                />
            </Page>
        </HomeLayout>
    )
}
