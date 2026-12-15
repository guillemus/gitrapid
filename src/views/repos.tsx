import type { Repository } from '../github'
import type { Session } from '../sessions'
import { Icon } from './icons'
import { Await, Empty, Header, PageContainer, Pagination } from './ui'

const demoRepos = [
    'facebook/react',
    'TanStack/query',
    'withastro/astro',
    'microsoft/typescript-go',
    'sst/opencode',
    'guillemus/gitrapid',
]

function RepoListItem({ repo }: { repo: Repository }) {
    return (
        <a
            href={`/${repo.owner.login}/${repo.name}`}
            class="block border-b border-border p-3 last:border-b-0 hover:bg-accent"
        >
            <div class="flex items-center gap-4">
                <div class="min-w-0 flex-1">
                    <div class="mb-1 flex items-center gap-2">
                        <span class="truncate font-medium">{repo.name}</span>
                        {repo.private && (
                            <span class="rounded-full border border-border px-2 text-xs text-muted-foreground">
                                Private
                            </span>
                        )}
                        {repo.language && (
                            <span class="rounded-full bg-secondary px-2 py-0.5 text-xs">
                                {repo.language}
                            </span>
                        )}
                    </div>
                    {repo.description && (
                        <div class="line-clamp-2 text-muted-foreground">{repo.description}</div>
                    )}
                </div>
                <div class="flex shrink-0 items-center gap-1 text-muted-foreground">
                    <span>{repo.stargazers_count.toLocaleString('en-US')}</span>
                    <Icon name="star" class="size-3.5" />
                </div>
            </div>
        </a>
    )
}

function RepoList({ repos }: { repos: Repository[] }) {
    if (repos.length === 0) {
        return <Empty>No repositories found</Empty>
    }
    return (
        <>
            {repos.map((repo) => (
                <RepoListItem repo={repo} />
            ))}
        </>
    )
}

export function DashboardPage({
    session,
    repos,
}: {
    session: Session
    repos: Promise<Repository[]>
}) {
    return (
        <>
            <Header session={session}>
                <span class="font-semibold">Dashboard</span>
            </Header>
            <PageContainer>
                <div class="flex flex-wrap items-end justify-between gap-4 py-4">
                    <div>
                        <h1 class="mb-1 text-xl font-semibold">
                            Welcome back, {session.name ?? session.login}!
                        </h1>
                        <p class="text-muted-foreground">Your recent repositories</p>
                    </div>
                    <form action="/_/go" class="flex gap-2">
                        <input
                            name="repo"
                            required
                            placeholder="owner/repo"
                            aria-label="Open repository"
                            class="w-56 rounded-md border border-border bg-background px-3 py-1.5 outline-none focus:border-link"
                        />
                        <button class="rounded-md border border-border bg-secondary px-3 py-1.5 font-medium hover:bg-border">
                            Open
                        </button>
                    </form>
                </div>
                <div class="overflow-hidden rounded-md border border-border">
                    <Await promise={repos} render={(repos) => <RepoList repos={repos} />} />
                </div>

                <h2 class="mt-8 mb-3 font-semibold">Explore</h2>
                <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {demoRepos.map((name) => (
                        <a
                            href={`/${name}`}
                            class="flex items-center gap-2 rounded-md border border-border px-3 py-2 hover:bg-accent"
                        >
                            <Icon name="repo" class="text-muted-foreground" />
                            {name}
                        </a>
                    ))}
                </div>
            </PageContainer>
        </>
    )
}

export function OwnerPage({
    session,
    owner,
    page,
    repos,
}: {
    session: Session
    owner: string
    page: number
    repos: Promise<Repository[]>
}) {
    return (
        <>
            <Header session={session}>
                <span class="flex items-center gap-2 font-semibold">
                    <img
                        src={`https://github.com/${owner}.png?size=48`}
                        alt=""
                        class="size-6 rounded-full"
                    />
                    {owner}
                </span>
            </Header>
            <PageContainer>
                <div class="flex h-16 items-center justify-between px-4">
                    <span class="text-muted-foreground">Repositories</span>
                    <Await
                        promise={repos}
                        render={(repos) => (
                            <Pagination
                                page={page}
                                hasNext={repos.length === 10}
                                href={(p) => `/${owner}?page=${p}`}
                            />
                        )}
                        error={() => null}
                    />
                </div>
                <div class="overflow-hidden rounded-md border border-border">
                    <Await promise={repos} render={(repos) => <RepoList repos={repos} />} />
                </div>
            </PageContainer>
        </>
    )
}
