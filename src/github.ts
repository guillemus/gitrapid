export class GitHubError extends Error {
    constructor(
        public status: number,
        message: string,
    ) {
        super(message)
    }
}

export type User = { login: string; name: string | null; avatar_url: string }

export type Repository = {
    name: string
    owner: { login: string }
    description: string | null
    stargazers_count: number
    language: string | null
    private: boolean
}

export type Label = { id: number; name: string; color: string }

type Branch = {
    ref: string
    repo: { name: string; owner: { login: string } } | null
}

export type PullRequest = {
    number: number
    title: string
    body: string | null
    state: 'open' | 'closed'
    merged_at: string | null
    draft?: boolean
    created_at: string
    user: User
    labels: Label[]
    milestone: { title: string } | null
    base: Branch
    head: Branch
    additions?: number
    deletions?: number
    commits?: number
    changed_files?: number
    comments?: number
    review_comments?: number
}

export type Issue = {
    number: number
    title: string
    body: string | null
    state: 'open' | 'closed'
    created_at: string
    user: User
    labels: Label[]
    milestone: { title: string } | null
    comments: number
    pull_request?: unknown
}

export type Comment = {
    id: number
    body: string | null
    created_at: string
    user: User | null
}

export type ReviewComment = Comment & {
    path: string
    line: number | null
    diff_hunk: string
}

export type PRFile = {
    filename: string
    status: string
    additions: number
    deletions: number
    patch?: string
}

export type ContentEntry = {
    name: string
    path: string
    type: 'file' | 'dir' | 'symlink' | 'submodule'
}

export type FileContent = ContentEntry & {
    size: number
    encoding?: string
    content?: string
    html_url: string
}

export type Contents =
    { kind: 'dir'; entries: ContentEntry[] } | { kind: 'file'; file: FileContent }

export type RepoInfo = {
    defaultBranch: string
    openIssues: number
    openPullRequests: number
}

const seg = encodeURIComponent

function encodePath(path: string) {
    return path.split('/').filter(Boolean).map(seg).join('/')
}

function query(params: Record<string, string | number | undefined>) {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== '') {
            q.set(k, String(v))
        }
    }
    const s = q.toString()
    return s ? `?${s}` : ''
}

export function github(token: string) {
    async function request<T>(
        path: string,
        init: { method?: string; body?: string } = {},
    ): Promise<T> {
        const start = performance.now()
        const res = await fetch(`https://api.github.com${path}`, {
            method: init.method ?? 'GET',
            body: init.body,
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/vnd.github+json',
                'User-Agent': 'gitrapid',
                'X-GitHub-Api-Version': '2022-11-28',
            },
        })
        console.log(
            `${init.method ?? 'GET'} ${path} ${res.status} ${(performance.now() - start).toFixed(0)}ms`,
        )

        if (!res.ok) {
            const body: { message?: string } | null = await res
                .json<{ message?: string }>()
                .catch(() => null)
            throw new GitHubError(res.status, body?.message ?? res.statusText)
        }

        return res.json<T>()
    }

    const repoPath = (owner: string, repo: string) => `/repos/${seg(owner)}/${seg(repo)}`

    return {
        viewer: () => request<User>('/user'),

        myRepos: () =>
            request<Repository[]>(
                `/user/repos${query({ per_page: 10, sort: 'pushed', affiliation: 'owner' })}`,
            ),

        ownerRepos: (owner: string, page: number) =>
            request<Repository[]>(
                `/users/${seg(owner)}/repos${query({ per_page: 10, page, sort: 'pushed' })}`,
            ),

        async repoInfo(owner: string, repo: string): Promise<RepoInfo> {
            const res = await request<{
                data?: {
                    repository: {
                        defaultBranchRef: { name: string } | null
                        pullRequests: { totalCount: number }
                        issues: { totalCount: number }
                    } | null
                }
                errors?: { message: string; type?: string }[]
            }>('/graphql', {
                method: 'POST',
                body: JSON.stringify({
                    query: `query ($owner: String!, $repo: String!) {
                        repository(owner: $owner, name: $repo) {
                            defaultBranchRef { name }
                            pullRequests(states: [OPEN]) { totalCount }
                            issues(states: [OPEN]) { totalCount }
                        }
                    }`,
                    variables: { owner, repo },
                }),
            })

            const repository = res.data?.repository
            if (!repository) {
                const notFound = res.errors?.some((e) => e.type === 'NOT_FOUND')
                throw new GitHubError(
                    notFound ? 404 : 500,
                    res.errors?.[0]?.message ?? 'Repository not found',
                )
            }

            return {
                defaultBranch: repository.defaultBranchRef?.name ?? 'main',
                openIssues: repository.issues.totalCount,
                openPullRequests: repository.pullRequests.totalCount,
            }
        },

        async contents(owner: string, repo: string, path: string, ref?: string): Promise<Contents> {
            const res = await request<ContentEntry[] | FileContent>(
                `${repoPath(owner, repo)}/contents/${encodePath(path)}${query({ ref })}`,
            )
            if (Array.isArray(res)) {
                return { kind: 'dir', entries: res }
            }
            return { kind: 'file', file: res }
        },

        async refs(owner: string, repo: string) {
            const [branches, tags] = await Promise.all([
                request<{ name: string }[]>(`${repoPath(owner, repo)}/branches?per_page=100`),
                request<{ name: string }[]>(`${repoPath(owner, repo)}/tags?per_page=100`),
            ])
            return {
                branches: branches.map((b) => b.name),
                tags: tags.map((t) => t.name),
            }
        },

        pulls: (owner: string, repo: string, state: 'open' | 'closed', page: number) =>
            request<PullRequest[]>(
                `${repoPath(owner, repo)}/pulls${query({ state, page, per_page: 25 })}`,
            ),

        pull: (owner: string, repo: string, number: number) =>
            request<PullRequest>(`${repoPath(owner, repo)}/pulls/${number}`),

        // Fetches every page at once; `count` comes from the pull request's `changed_files`.
        async pullFiles(owner: string, repo: string, number: number, count: number) {
            const pages = Math.min(30, Math.max(1, Math.ceil(count / 100)))
            const batches = await Promise.all(
                Array.from({ length: pages }, (_, i) =>
                    request<PRFile[]>(
                        `${repoPath(owner, repo)}/pulls/${number}/files${query({ per_page: 100, page: i + 1 })}`,
                    ),
                ),
            )
            return batches.flat()
        },

        issues: (owner: string, repo: string, state: 'open' | 'closed', page: number) =>
            request<Issue[]>(
                `${repoPath(owner, repo)}/issues${query({ state, page, per_page: 25 })}`,
            ),

        issue: (owner: string, repo: string, number: number) =>
            request<Issue>(`${repoPath(owner, repo)}/issues/${number}`),

        issueComments: (owner: string, repo: string, number: number, page: number) =>
            request<Comment[]>(
                `${repoPath(owner, repo)}/issues/${number}/comments${query({ per_page: 100, page })}`,
            ),

        reviewComments: (owner: string, repo: string, number: number, page: number) =>
            request<ReviewComment[]>(
                `${repoPath(owner, repo)}/pulls/${number}/comments${query({ per_page: 100, page })}`,
            ),

        async readme(owner: string, repo: string, ref?: string) {
            try {
                return await request<FileContent>(
                    `${repoPath(owner, repo)}/readme${query({ ref })}`,
                )
            } catch (error) {
                if (error instanceof GitHubError && error.status === 404) {
                    return null
                }
                throw error
            }
        },
    }
}

export type GitHub = ReturnType<typeof github>

export function decodeBase64(content: string) {
    const bytes = Uint8Array.from(atob(content.replace(/\n/g, '')), (c) => c.charCodeAt(0))
    if (bytes.subarray(0, 8000).includes(0)) {
        return null
    }
    return new TextDecoder().decode(bytes)
}
