export class GitHubError extends Error {
    constructor(
        public status: number,
        message: string,
        /** When GitHub lifts the rate limit, in ms. Only set when that's what failed. */
        public resetAt?: number,
    ) {
        super(message)
    }
}

export type User = { login: string; name: string | null; avatar_url: string }

export type Repository = {
    name: string
    full_name: string
    owner: { login: string; avatar_url: string }
    description: string | null
    stargazers_count: number
    language: string | null
    private: boolean
    pushed_at: string | null
}

export type Actor = { login: string; avatarUrl: string }

export type Label = { name: string; color: string }

export type Kind = 'issue' | 'pull'
export type State = 'open' | 'closed' | 'merged' | 'draft'
export type Review = 'Draft' | 'In review' | 'Approved' | 'Changes requested' | 'Merged' | 'Closed'
export type Sort = 'updated' | 'created' | 'oldest' | 'comments'

export type Summary = {
    kind: Kind
    number: number
    title: string
    state: State
    updatedAt: string
    author: Actor | null
    comments: number
    labels: Label[]
    additions: number
    deletions: number
    review: Review
}

/** An issue or pull request another one points at. */
export type Reference = {
    kind: Kind
    number: number
    title: string
    state: State
    owner: string
    repo: string
}

export type ReviewComment = {
    path: string
    line: number | null
    startLine: number | null
    diffHunk: string
    bodyHTML: string
    isReply: boolean
}

type EventBase = { actor: Actor | null; createdAt: string }

export type TimelineItem = EventBase &
    (
        | { type: 'comment'; bodyHTML: string; url: string }
        | {
              type: 'review'
              bodyHTML: string
              url: string
              state: string
              comments: ReviewComment[]
          }
        | { type: 'labels'; added: Label[]; removed: Label[] }
        | { type: 'commit'; oid: string; message: string }
        | { type: 'linked'; source: Reference }
        | { type: 'closed'; by: Reference | null; reason: string | null }
        | { type: 'merged'; oid: string | null; into: string }
        | { type: 'renamed'; title: string }
        | { type: 'text'; text: string; icon: 'reopened' | 'draft' | 'ready' | 'push' | 'user' }
    )

export type Timeline = { items: TimelineItem[]; next: string | null }

export type Checks = { passed: number; failed: number; pending: number; skipped: number }

export type Thread = Summary & {
    bodyHTML: string
    createdAt: string
    url: string
    milestone: string | null
    assignees: Actor[]
    participants: Actor[]
    references: Reference[]
    timeline: Timeline
    pull: {
        base: { ref: string; owner: string; repo: string }
        head: { ref: string; owner: string; repo: string } | null
        headRef: string
        headSha: string
        mergedBy: Actor | null
        commits: number
        changedFiles: number
        reviewers: Actor[]
        checks: Checks | null
    } | null
}

export type Check = {
    name: string
    state: 'passed' | 'failed' | 'pending' | 'skipped'
    startedAt: string | null
    completedAt: string | null
    url: string | null
}

export type Commit = {
    oid: string
    message: string
    committedDate: string
    author: string
    avatarUrl: string | null
    additions: number
    deletions: number
    check: Check['state'] | null
}

export type DiffThread = {
    id: string
    path: string
    line: number | null
    side: 'LEFT' | 'RIGHT'
    isResolved: boolean
    comments: {
        id: string
        author: Actor | null
        bodyHTML: string
        createdAt: string
        url: string
    }[]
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
}

export type Contents =
    { kind: 'dir'; entries: ContentEntry[] } | { kind: 'file'; file: FileContent }

export type RepoInfo = {
    defaultBranch: string
    openIssues: number
    closedIssues: number
    openPullRequests: number
    closedPullRequests: number
}

export type LastCommit = {
    oid: string
    message: string
    committedDate: string
    author: string
    avatarUrl: string | null
}

export type Ref = { name: string; date: string | null }

export const PAGE_SIZE = 10

// GitHub search stops at 1000 results.
export const MAX_PAGE = 1000 / PAGE_SIZE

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

const ACTOR = 'login avatarUrl'

const SUMMARY = `
    number title updatedAt
    author { ${ACTOR} }
    labels(first: 10) { nodes { name color } }`

const ISSUE_SUMMARY = `${SUMMARY} issueState: state comments { totalCount }`

const PULL_SUMMARY = `${SUMMARY}
    pullState: state isDraft additions deletions totalCommentsCount reviewDecision
    latestOpinionatedReviews(first: 10) { nodes { state } }`

const ISSUE_REFERENCE = `
    __typename number title issueState: state repository { name owner { login } }`

const PULL_REFERENCE = `
    __typename number title pullState: state isDraft repository { name owner { login } }`

const REFERENCE = `
    ... on Issue { ${ISSUE_REFERENCE} }
    ... on PullRequest { ${PULL_REFERENCE} }`

const EVENTS = `
    ... on LabeledEvent { createdAt actor { ${ACTOR} } label { name color } }
    ... on UnlabeledEvent { createdAt actor { ${ACTOR} } label { name color } }
    ... on IssueComment { createdAt url bodyHTML author { ${ACTOR} } }
    ... on CrossReferencedEvent { createdAt actor { ${ACTOR} } source { ${REFERENCE} } }
    ... on ConnectedEvent { createdAt actor { ${ACTOR} } source: subject { ${REFERENCE} } }
    ... on RenamedTitleEvent { createdAt actor { ${ACTOR} } currentTitle }
    ... on ReopenedEvent { createdAt actor { ${ACTOR} } }
    ... on ClosedEvent {
        createdAt stateReason actor { ${ACTOR} }
        closer { ... on PullRequest { ${PULL_REFERENCE} } }
    }`

const ISSUE_TIMELINE = `
    filteredCount
    pageInfo { hasNextPage endCursor }
    nodes {
        __typename
        ${EVENTS}
        ... on AssignedEvent {
            createdAt actor { ${ACTOR} } assignee { ... on User { login } ... on Bot { login } }
        }
    }`

const PULL_TIMELINE = `
    filteredCount
    pageInfo { hasNextPage endCursor }
    nodes {
        __typename
        ${EVENTS}
        ... on PullRequestCommit {
            commit { oid message committedDate author { name user { ${ACTOR} } } }
        }
        ... on PullRequestReview {
            createdAt url state bodyHTML author { ${ACTOR} }
            comments(first: 20) {
                nodes { path line originalLine startLine diffHunk bodyHTML replyTo { id } }
            }
        }
        ... on MergedEvent { createdAt mergeRefName actor { ${ACTOR} } commit { oid } }
        ... on ConvertToDraftEvent { createdAt actor { ${ACTOR} } }
        ... on ReadyForReviewEvent { createdAt actor { ${ACTOR} } }
        ... on HeadRefForcePushedEvent { createdAt actor { ${ACTOR} } }
        ... on ReviewRequestedEvent {
            createdAt actor { ${ACTOR} }
            requestedReviewer { ... on User { login } ... on Team { name } }
        }
    }`

const TIMELINE_TYPES = {
    issue: `[ISSUE_COMMENT, LABELED_EVENT, UNLABELED_EVENT, CROSS_REFERENCED_EVENT, CONNECTED_EVENT,
        RENAMED_TITLE_EVENT, REOPENED_EVENT, CLOSED_EVENT, ASSIGNED_EVENT]`,
    pull: `[ISSUE_COMMENT, LABELED_EVENT, UNLABELED_EVENT, CROSS_REFERENCED_EVENT, CONNECTED_EVENT,
        RENAMED_TITLE_EVENT, REOPENED_EVENT, CLOSED_EVENT, MERGED_EVENT, PULL_REQUEST_COMMIT,
        PULL_REQUEST_REVIEW, CONVERT_TO_DRAFT_EVENT, READY_FOR_REVIEW_EVENT,
        HEAD_REF_FORCE_PUSHED_EVENT, REVIEW_REQUESTED_EVENT]`,
}

const CHECKS = `
    nodes {
        __typename
        ... on CheckRun { name conclusion status startedAt completedAt detailsUrl }
        ... on StatusContext { context state targetUrl createdAt }
    }`

type Nodes<T> = { nodes: (T | null)[] | null }

type RawReference = {
    __typename: string
    number: number
    title: string
    issueState?: 'OPEN' | 'CLOSED'
    pullState?: 'OPEN' | 'CLOSED' | 'MERGED'
    isDraft?: boolean
    repository: { name: string; owner: { login: string } }
}

type RawSummary = {
    number: number
    title: string
    updatedAt: string
    author: Actor | null
    labels: Nodes<Label> | null
    issueState?: 'OPEN' | 'CLOSED'
    comments?: { totalCount: number }
    pullState?: 'OPEN' | 'CLOSED' | 'MERGED'
    isDraft?: boolean
    additions?: number
    deletions?: number
    totalCommentsCount?: number | null
    reviewDecision?: string | null
    latestOpinionatedReviews?: Nodes<{ state: string }> | null
}

type RawEvent = {
    __typename: string
    createdAt: string
    actor?: Actor | null
    author?: Actor | null
    url?: string
    bodyHTML?: string
    label?: Label
    source?: RawReference
    closer?: RawReference | null
    stateReason?: string | null
    currentTitle?: string
    assignee?: { login?: string } | null
    requestedReviewer?: { login?: string; name?: string } | null
    mergeRefName?: string
    state?: string
    commit?: {
        oid: string
        message: string
        committedDate: string
        author: { name: string | null; user: Actor | null } | null
    } | null
    comments?: Nodes<{
        path: string
        line: number | null
        originalLine: number | null
        startLine: number | null
        diffHunk: string
        bodyHTML: string
        replyTo: { id: string } | null
    }>
}

type RawTimeline = Nodes<RawEvent> & { pageInfo: { hasNextPage: boolean; endCursor: string } }

type RawCheck =
    | {
          __typename: 'CheckRun'
          name: string
          conclusion: string | null
          status: string
          startedAt: string | null
          completedAt: string | null
          detailsUrl: string | null
      }
    | {
          __typename: 'StatusContext'
          context: string
          state: string
          targetUrl: string | null
          createdAt: string
      }

type RawThread = RawSummary & {
    bodyHTML: string
    createdAt: string
    url: string
    milestone: { title: string } | null
    assignees: Nodes<Actor>
    participants: Nodes<Actor>
    references: Nodes<RawReference> | null
    timelineItems: RawTimeline
    baseRefName: string
    headRefName: string
    headRefOid: string
    mergedBy: Actor | null
    headRepository: { name: string; owner: { login: string } } | null
    commits: { totalCount: number }
    changedFiles: number
    reviewRequests: Nodes<{ requestedReviewer: Partial<Actor> | null }> | null
    latestReviews: Nodes<{ author: Actor | null }> | null
    statusCheckRollup: { contexts: Nodes<RawCheck> } | null
}

const list = <T>(nodes: Nodes<T> | null | undefined) =>
    (nodes?.nodes ?? []).filter((node) => node !== null)

function stateOf(raw: { issueState?: string; pullState?: string; isDraft?: boolean }): State {
    const state = raw.issueState ?? raw.pullState
    if (state === 'MERGED') {
        return 'merged'
    }
    if (state === 'CLOSED') {
        return 'closed'
    }
    return raw.isDraft ? 'draft' : 'open'
}

// `reviewDecision` is empty unless the branch requires reviews, so fall back to the reviews.
function reviewOf(raw: RawSummary, state: State): Review {
    if (state !== 'open') {
        return state === 'merged' ? 'Merged' : state === 'closed' ? 'Closed' : 'Draft'
    }
    const reviews = list(raw.latestOpinionatedReviews).map((review) => review.state)
    if (raw.reviewDecision === 'CHANGES_REQUESTED' || reviews.includes('CHANGES_REQUESTED')) {
        return 'Changes requested'
    }
    const approved =
        raw.reviewDecision === 'APPROVED' || (!raw.reviewDecision && reviews.includes('APPROVED'))
    return approved ? 'Approved' : 'In review'
}

function summaryOf(raw: RawSummary): Summary {
    const state = stateOf(raw)
    return {
        kind: raw.pullState ? 'pull' : 'issue',
        number: raw.number,
        title: raw.title,
        state,
        updatedAt: raw.updatedAt,
        author: raw.author,
        comments: raw.totalCommentsCount ?? raw.comments?.totalCount ?? 0,
        labels: list(raw.labels),
        additions: raw.additions ?? 0,
        deletions: raw.deletions ?? 0,
        review: reviewOf(raw, state),
    }
}

// GitHub's own `messageHeadline` cuts the line at 72 characters.
const headline = (message: string) => message.split('\n', 1)[0] ?? ''

const referenceOf = (raw: RawReference): Reference => ({
    kind: raw.pullState ? 'pull' : 'issue',
    number: raw.number,
    title: raw.title,
    state: stateOf(raw),
    owner: raw.repository.owner.login,
    repo: raw.repository.name,
})

function checkOf(raw: RawCheck): Check {
    if (raw.__typename === 'StatusContext') {
        return {
            name: raw.context,
            state:
                raw.state === 'SUCCESS'
                    ? 'passed'
                    : raw.state === 'PENDING' || raw.state === 'EXPECTED'
                      ? 'pending'
                      : 'failed',
            startedAt: null,
            completedAt: null,
            url: raw.targetUrl,
        }
    }
    const { conclusion } = raw
    return {
        name: raw.name,
        state:
            raw.status !== 'COMPLETED'
                ? 'pending'
                : conclusion === 'SUCCESS'
                  ? 'passed'
                  : conclusion === 'SKIPPED' || conclusion === 'NEUTRAL'
                    ? 'skipped'
                    : 'failed',
        startedAt: raw.startedAt,
        completedAt: raw.completedAt,
        url: raw.detailsUrl,
    }
}

export function countChecks(checks: Check[]): Checks {
    const counts: Checks = { passed: 0, failed: 0, pending: 0, skipped: 0 }
    for (const check of checks) {
        counts[check.state]++
    }
    return counts
}

function eventOf(raw: RawEvent): TimelineItem | null {
    const base = { actor: raw.actor ?? raw.author ?? null, createdAt: raw.createdAt }
    const text = (
        icon: Extract<TimelineItem, { type: 'text' }>['icon'],
        value: string,
    ): TimelineItem => ({ ...base, type: 'text', icon, text: value })

    switch (raw.__typename) {
        case 'IssueComment':
            return { ...base, type: 'comment', bodyHTML: raw.bodyHTML ?? '', url: raw.url ?? '' }
        case 'PullRequestReview':
            return {
                ...base,
                type: 'review',
                bodyHTML: raw.bodyHTML ?? '',
                url: raw.url ?? '',
                state: raw.state ?? '',
                comments: list(raw.comments).map((comment) => ({
                    path: comment.path,
                    line: comment.line ?? comment.originalLine,
                    startLine: comment.startLine,
                    diffHunk: comment.diffHunk,
                    bodyHTML: comment.bodyHTML,
                    isReply: comment.replyTo !== null,
                })),
            }
        case 'LabeledEvent':
            return raw.label ? { ...base, type: 'labels', added: [raw.label], removed: [] } : null
        case 'UnlabeledEvent':
            return raw.label ? { ...base, type: 'labels', added: [], removed: [raw.label] } : null
        case 'PullRequestCommit':
            return raw.commit
                ? {
                      type: 'commit',
                      actor: raw.commit.author?.user ?? {
                          login: raw.commit.author?.name ?? 'ghost',
                          avatarUrl: '',
                      },
                      createdAt: raw.commit.committedDate,
                      oid: raw.commit.oid,
                      message: headline(raw.commit.message),
                  }
                : null
        case 'CrossReferencedEvent':
        case 'ConnectedEvent':
            // `source` is empty when the token can't see the repository it lives in.
            return raw.source?.repository
                ? { ...base, type: 'linked', source: referenceOf(raw.source) }
                : null
        case 'ClosedEvent':
            return {
                ...base,
                type: 'closed',
                by: raw.closer?.repository ? referenceOf(raw.closer) : null,
                reason: raw.stateReason ?? null,
            }
        case 'MergedEvent':
            return {
                ...base,
                type: 'merged',
                oid: raw.commit?.oid ?? null,
                into: raw.mergeRefName ?? '',
            }
        case 'RenamedTitleEvent':
            return { ...base, type: 'renamed', title: raw.currentTitle ?? '' }
        case 'ReopenedEvent':
            return text('reopened', 'reopened this')
        case 'ConvertToDraftEvent':
            return text('draft', 'marked this as a draft')
        case 'ReadyForReviewEvent':
            return text('ready', 'marked this as ready for review')
        case 'HeadRefForcePushedEvent':
            return text('push', 'force-pushed the branch')
        case 'AssignedEvent':
            return text('user', `assigned ${raw.assignee?.login ?? 'someone'}`)
        case 'ReviewRequestedEvent': {
            const who = raw.requestedReviewer?.login ?? raw.requestedReviewer?.name ?? 'someone'
            return text('user', `asked ${who} to review`)
        }
        default:
            return null
    }
}

// GitHub sends one event per label, even when someone adds several at once.
export function mergeLabelEvents(items: TimelineItem[]) {
    const result: TimelineItem[] = []
    for (const item of items) {
        const last = result.at(-1)
        if (
            item.type === 'labels' &&
            last?.type === 'labels' &&
            last.actor?.login === item.actor?.login &&
            Date.parse(item.createdAt) - Date.parse(last.createdAt) < 60_000
        ) {
            result[result.length - 1] = {
                ...last,
                added: [...last.added, ...item.added],
                removed: [...last.removed, ...item.removed],
            }
        } else {
            result.push(item)
        }
    }
    return result
}

const timelineOf = (raw: RawTimeline): Timeline => ({
    items: mergeLabelEvents(
        list(raw)
            .map(eventOf)
            .filter((item) => item !== null),
    ),
    next: raw.pageInfo.hasNextPage ? raw.pageInfo.endCursor : null,
})

export const PULL_FILTERS = {
    open: [
        ['In review', 'draft:false -review:approved -review:changes_requested'],
        ['Approved', 'draft:false review:approved'],
        ['Changes requested', 'draft:false review:changes_requested'],
        ['Draft', 'draft:true'],
    ],
    closed: [
        ['Merged', 'is:merged'],
        ['Closed', 'is:unmerged'],
    ],
} as const satisfies Record<string, readonly (readonly [Review, string])[]>

export type PullFilter = { name: Review; query: string; count: number }
export type LabelFilter = Label & { count: number }

export function github(token: string) {
    async function send(
        path: string,
        init: { method?: string; body?: string; accept?: string } = {},
    ) {
        const start = performance.now()
        const res = await fetch(`https://api.github.com${path}`, {
            method: init.method ?? 'GET',
            body: init.body,
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: init.accept ?? 'application/vnd.github+json',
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
            throw new GitHubError(res.status, body?.message ?? res.statusText, resetTime(res))
        }
        return res
    }

    const request = async <T>(path: string) => (await send(path)).json<T>()

    // GitHub answers with `data` and `errors` together when only some fields failed, for example
    // when the token can't read checks. Callers get what there is and treat the rest as missing.
    async function graphql<T>(
        query: string,
        variables: Record<string, string | number | null | undefined>,
    ) {
        const res = await send('/graphql', {
            method: 'POST',
            body: JSON.stringify({ query, variables }),
        })
        const body = await res.json<{
            data?: T | null
            errors?: { message: string; type?: string }[]
        }>()
        if (body.errors) {
            console.warn('GraphQL errors', body.errors.slice(0, 3))
        }
        if (body.errors?.some((e) => e.type === 'RATE_LIMITED' || e.type === 'RATE_LIMIT')) {
            throw new GitHubError(403, 'API rate limit exceeded', resetTime(res) ?? Date.now())
        }
        if (!body.data) {
            throw new GitHubError(502, body.errors?.[0]?.message ?? 'GitHub sent an empty answer')
        }
        return body.data
    }

    const repoPath = (owner: string, repo: string) => `/repos/${seg(owner)}/${seg(repo)}`

    function found<T>(value: T | null | undefined, what: string): T {
        if (value === null || value === undefined) {
            throw new GitHubError(404, `${what} not found`)
        }
        return value
    }

    async function searchThreads(filter: string, first: number, page: number) {
        const data = await graphql<{ search: { issueCount: number } & Nodes<RawSummary> }>(
            `query ($q: String!, $first: Int!, $after: String) {
                search(query: $q, type: ISSUE, first: $first, after: $after) {
                    issueCount
                    nodes {
                        ... on Issue { ${ISSUE_SUMMARY} }
                        ... on PullRequest { ${PULL_SUMMARY} }
                    }
                }
            }`,
            {
                q: filter,
                first,
                // Search cursors are just the offset, which allows jumping to any page.
                after: page > 1 ? btoa(`cursor:${(page - 1) * first}`) : null,
            },
        )
        return { total: data.search.issueCount, items: list(data.search).map(summaryOf) }
    }

    function searchFilter(
        owner: string,
        repo: string,
        kind: Kind,
        state: 'open' | 'closed',
        sort: Sort = 'updated',
        extra = '',
    ) {
        // Results always link into this repository, so ignore qualifiers that leave it.
        const safe = extra.replace(/(^|\s)-?(repo|org|user):\S*/gi, ' ').trim()
        const order = {
            updated: 'updated-desc',
            created: 'created-desc',
            oldest: 'created-asc',
            comments: 'comments-desc',
        }[sort]
        return `repo:${owner}/${repo} is:${kind === 'pull' ? 'pr' : 'issue'} is:${state} sort:${order} ${safe}`
    }

    return {
        viewer: () => request<User>('/user'),

        myRepos: (count: number) =>
            request<Repository[]>(
                `/user/repos${query({ per_page: count, sort: 'pushed', affiliation: 'owner,collaborator,organization_member' })}`,
            ),

        searchRepos: async (q: string) =>
            (
                await request<{ items: Repository[] }>(
                    `/search/repositories${query({ q: `${q} in:name`, per_page: 8 })}`,
                )
            ).items,

        // `/users/:owner/repos` leaves out private repositories, even your own.
        async ownerRepos(owner: string, page: number, isViewer: boolean) {
            const params = { per_page: PAGE_SIZE, page, sort: 'pushed' }
            const res = await send(
                isViewer
                    ? `/user/repos${query({ ...params, affiliation: 'owner' })}`
                    : `/users/${seg(owner)}/repos${query(params)}`,
            )
            const last = /[?&]page=(\d+)[^>]*>; rel="last"/.exec(res.headers.get('link') ?? '')
            return {
                repos: await res.json<Repository[]>(),
                pages: last ? Number(last[1]) : page,
            }
        },

        async repoInfo(owner: string, repo: string): Promise<RepoInfo> {
            const data = await graphql<{
                repository: {
                    defaultBranchRef: { name: string } | null
                    openPulls: { totalCount: number }
                    closedPulls: { totalCount: number }
                    openIssues: { totalCount: number }
                    closedIssues: { totalCount: number }
                } | null
            }>(
                `
                    query ($owner: String!, $repo: String!) {
                        repository(owner: $owner, name: $repo) {
                            defaultBranchRef {
                                name
                            }
                            openPulls: pullRequests(states: [OPEN]) {
                                totalCount
                            }
                            closedPulls: pullRequests(states: [CLOSED, MERGED]) {
                                totalCount
                            }
                            openIssues: issues(states: [OPEN]) {
                                totalCount
                            }
                            closedIssues: issues(states: [CLOSED]) {
                                totalCount
                            }
                        }
                    }
                `,
                { owner, repo },
            )
            const repository = found(data.repository, 'Repository')
            return {
                defaultBranch: repository.defaultBranchRef?.name ?? 'main',
                openIssues: repository.openIssues.totalCount,
                closedIssues: repository.closedIssues.totalCount,
                openPullRequests: repository.openPulls.totalCount,
                closedPullRequests: repository.closedPulls.totalCount,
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

        /** The README when `path` is missing. GitHub renders and sanitizes the HTML. */
        async contentsHtml(owner: string, repo: string, path?: string, ref?: string) {
            const target = path ? `contents/${encodePath(path)}` : 'readme'
            const res = await send(`${repoPath(owner, repo)}/${target}${query({ ref })}`, {
                accept: 'application/vnd.github.html',
            })
            return res.text()
        },

        rawContents: (owner: string, repo: string, path: string, ref?: string) =>
            send(`${repoPath(owner, repo)}/contents/${encodePath(path)}${query({ ref })}`, {
                accept: 'application/vnd.github.raw+json',
            }),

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

        /** Every file on a branch. GitHub cuts the list at 100,000 entries. */
        async paths(owner: string, repo: string, ref = 'HEAD') {
            const res = await request<{ tree: { path: string; type: string }[] }>(
                `${repoPath(owner, repo)}/git/trees/${seg(ref)}?recursive=1`,
            )
            return res.tree.filter((entry) => entry.type === 'blob').map((entry) => entry.path)
        },

        async refs(owner: string, repo: string, kind: 'branches' | 'tags', q: string) {
            const data = await graphql<{
                repository: {
                    defaultBranchRef: { name: string } | null
                    refs: Nodes<{
                        name: string
                        target: { committedDate?: string; target?: { committedDate?: string } }
                    }>
                } | null
            }>(
                `
                    query ($owner: String!, $repo: String!, $prefix: String!, $q: String) {
                        repository(owner: $owner, name: $repo) {
                            defaultBranchRef {
                                name
                            }
                            refs(
                                refPrefix: $prefix
                                query: $q
                                first: 100
                                orderBy: { field: TAG_COMMIT_DATE, direction: DESC }
                            ) {
                                nodes {
                                    name
                                    target {
                                        ... on Commit {
                                            committedDate
                                        }
                                        ... on Tag {
                                            target {
                                                ... on Commit {
                                                    committedDate
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                `,
                {
                    owner,
                    repo,
                    q: q || null,
                    prefix: kind === 'branches' ? 'refs/heads/' : 'refs/tags/',
                },
            )
            const refs: Ref[] = list(data.repository?.refs).map(({ name, target }) => ({
                name,
                date: target.committedDate ?? target.target?.committedDate ?? null,
            }))
            // GitHub only sorts tags by date.
            refs.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
            return { refs, defaultBranch: data.repository?.defaultBranchRef?.name }
        },

        /** The longest prefix of `segments` that is a branch or a tag. */
        async resolveRef(owner: string, repo: string, segments: string[]) {
            const candidates = segments
                .slice(0, 10)
                .map((_, i) => segments.slice(0, i + 1).join('/'))
            const names = candidates.map((_, i) => `$r${i}: String!`).join(', ')
            const fields = candidates
                .map((_, i) => `h${i}: ref(qualifiedName: $r${i}) { name }`)
                .join(' ')
            const data = await graphql<{
                repository: Record<string, { name: string } | null> | null
            }>(
                `query ($owner: String!, $repo: String!, ${names}) {
                    repository(owner: $owner, name: $repo) { ${fields} }
                }`,
                { owner, repo, ...Object.fromEntries(candidates.map((c, i) => [`r${i}`, c])) },
            )
            return candidates.findLastIndex((_, i) => data.repository?.[`h${i}`]) + 1
        },

        /** The last commit that touched each path. An empty path means the whole repository. */
        async lastCommits(owner: string, repo: string, ref: string | undefined, paths: string[]) {
            const CHUNK = 12
            const chunks = Array.from({ length: Math.ceil(paths.length / CHUNK) }, (_, i) =>
                paths.slice(i * CHUNK, (i + 1) * CHUNK),
            )
            const results = await Promise.all(
                chunks.map(async (chunk) => {
                    const names = chunk.map((_, i) => `$p${i}: String`).join(', ')
                    const fields = chunk
                        .map(
                            (_, i) => `h${i}: history(first: 1, path: $p${i}) {
                                nodes {
                                    oid message committedDate
                                    author { name avatarUrl user { ${ACTOR} } }
                                }
                            }`,
                        )
                        .join(' ')
                    const data = await graphql<{
                        repository: {
                            object: Record<
                                string,
                                Nodes<{
                                    oid: string
                                    message: string
                                    committedDate: string
                                    author: {
                                        name: string | null
                                        avatarUrl: string
                                        user: Actor | null
                                    } | null
                                }>
                            > | null
                        } | null
                    }>(
                        `query ($owner: String!, $repo: String!, $ref: String!, ${names}) {
                            repository(owner: $owner, name: $repo) {
                                object(expression: $ref) { ... on Commit { ${fields} } }
                            }
                        }`,
                        {
                            owner,
                            repo,
                            ref: `${ref ?? 'HEAD'}^{commit}`,
                            ...Object.fromEntries(chunk.map((p, i) => [`p${i}`, p || null])),
                        },
                    )
                    return chunk.map((path, i) => {
                        const commit = list(data.repository?.object?.[`h${i}`])[0]
                        return [
                            path,
                            commit && {
                                oid: commit.oid,
                                message: headline(commit.message),
                                committedDate: commit.committedDate,
                                author:
                                    commit.author?.user?.login ?? commit.author?.name ?? 'ghost',
                                avatarUrl: commit.author?.avatarUrl ?? null,
                            },
                        ] as const
                    })
                }),
            )
            return new Map<string, LastCommit | undefined>(results.flat())
        },

        /** Files that import `path`. Code search only covers the default branch. */
        async referencedBy(owner: string, repo: string, path: string) {
            const name = path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '')
            const target = name === 'index' ? (path.split('/').at(-2) ?? name) : name
            const res = await send(
                `/search/code${query({ q: `"${target}" repo:${owner}/${repo}`, per_page: 30 })}`,
                { accept: 'application/vnd.github.text-match+json' },
            )
            const { items } = await res.json<{
                items: { path: string; text_matches?: { fragment: string }[] }[]
            }>()
            const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            const imports = new RegExp(
                `(import|from|require|include|use|mod|@import)\\b.*(^|[^\\w-])${escaped}([^\\w-]|$)`,
                'm',
            )
            return items
                .filter(
                    (item) =>
                        item.path !== path &&
                        !/\.(md|mdx|txt)$/.test(item.path) &&
                        item.text_matches?.some((match) => imports.test(match.fragment)),
                )
                .map((item) => item.path)
                .slice(0, 8)
        },

        threads: (
            owner: string,
            repo: string,
            kind: Kind,
            state: 'open' | 'closed',
            options: { page?: number; first?: number; sort?: Sort; q?: string } = {},
        ) =>
            searchThreads(
                searchFilter(owner, repo, kind, state, options.sort, options.q),
                options.first ?? PAGE_SIZE,
                options.page ?? 1,
            ),

        async labelFilters(owner: string, repo: string, state: 'open' | 'closed') {
            const data = await graphql<{
                repository: {
                    labels: Nodes<Label & { issues: { totalCount: number } }> | null
                } | null
            }>(
                `query ($owner: String!, $repo: String!) {
                    repository(owner: $owner, name: $repo) {
                        labels(first: 100) {
                            nodes {
                                name color
                                issues(states: ${state === 'open' ? 'OPEN' : 'CLOSED'}) { totalCount }
                            }
                        }
                    }
                }`,
                { owner, repo },
            )
            return list(data.repository?.labels)
                .map(({ name, color, issues }): LabelFilter => ({
                    name,
                    color,
                    count: issues.totalCount,
                }))
                .filter((label) => label.count > 0)
                .sort((a, b) => b.count - a.count)
        },

        async pullFilters(owner: string, repo: string, state: 'open' | 'closed') {
            const filters = PULL_FILTERS[state]
            const names = filters.map((_, i) => `$q${i}: String!`).join(', ')
            const data = await graphql<Record<string, { issueCount: number }>>(
                `query (${names}) {
                    ${filters.map((_, i) => `f${i}: search(query: $q${i}, type: ISSUE) { issueCount }`).join(' ')}
                }`,
                Object.fromEntries(
                    filters.map(([, q], i) => [
                        `q${i}`,
                        searchFilter(owner, repo, 'pull', state, 'updated', q),
                    ]),
                ),
            )
            return filters.map(([name, q], i): PullFilter => ({
                name,
                query: q,
                count: data[`f${i}`]?.issueCount ?? 0,
            }))
        },

        async thread(owner: string, repo: string, kind: Kind, number: number): Promise<Thread> {
            const common = `
                bodyHTML createdAt url
                milestone { title }
                assignees(first: 10) { nodes { ${ACTOR} } }
                participants(first: 12) { nodes { ${ACTOR} } }`
            const fields =
                kind === 'issue'
                    ? `${ISSUE_SUMMARY} ${common}
                        references: closedByPullRequestsReferences(first: 5, includeClosedPrs: true) {
                            nodes { ${PULL_REFERENCE} }
                        }
                        timelineItems(first: 20, itemTypes: ${TIMELINE_TYPES.issue}) { ${ISSUE_TIMELINE} }`
                    : `${PULL_SUMMARY} ${common}
                        baseRefName headRefName headRefOid changedFiles mergedBy { ${ACTOR} }
                        headRepository { name owner { login } }
                        commits { totalCount }
                        references: closingIssuesReferences(first: 5) { nodes { ${ISSUE_REFERENCE} } }
                        reviewRequests(first: 10) {
                            nodes { requestedReviewer { ... on User { ${ACTOR} } } }
                        }
                        latestReviews(first: 10) { nodes { author { ${ACTOR} } } }
                        statusCheckRollup { contexts(first: 100) { ${CHECKS} } }
                        timelineItems(first: 20, itemTypes: ${TIMELINE_TYPES.pull}) { ${PULL_TIMELINE} }`
            const field = kind === 'issue' ? 'issue' : 'pullRequest'
            const data = await graphql<{ repository: { thread: RawThread | null } | null }>(
                `query ($owner: String!, $repo: String!, $number: Int!) {
                    repository(owner: $owner, name: $repo) {
                        thread: ${field}(number: $number) { ${fields} }
                    }
                }`,
                { owner, repo, number },
            )
            const raw = found(data.repository?.thread, kind === 'issue' ? 'Issue' : 'Pull request')
            const { headRepository: head } = raw

            return {
                ...summaryOf(raw),
                bodyHTML: raw.bodyHTML,
                createdAt: raw.createdAt,
                url: raw.url,
                milestone: raw.milestone?.title ?? null,
                assignees: list(raw.assignees),
                participants: list(raw.participants),
                references: list(raw.references).map(referenceOf),
                timeline: timelineOf(raw.timelineItems),
                pull:
                    kind === 'issue'
                        ? null
                        : {
                              base: { ref: raw.baseRefName, owner, repo },
                              head: head && {
                                  ref: raw.headRefName,
                                  owner: head.owner.login,
                                  repo: head.name,
                              },
                              headRef: raw.headRefName,
                              headSha: raw.headRefOid,
                              mergedBy: raw.mergedBy,
                              commits: raw.commits.totalCount,
                              changedFiles: raw.changedFiles,
                              reviewers: reviewersOf(raw),
                              checks: raw.statusCheckRollup
                                  ? countChecks(list(raw.statusCheckRollup.contexts).map(checkOf))
                                  : null,
                          },
            }
        },

        async timeline(owner: string, repo: string, kind: Kind, number: number, after: string) {
            const field = kind === 'issue' ? 'issue' : 'pullRequest'
            const data = await graphql<{
                repository: { thread: { timelineItems: RawTimeline } | null } | null
            }>(
                `query ($owner: String!, $repo: String!, $number: Int!, $after: String!) {
                    repository(owner: $owner, name: $repo) {
                        thread: ${field}(number: $number) {
                            timelineItems(first: 50, after: $after, itemTypes: ${TIMELINE_TYPES[kind]}) {
                                ${kind === 'issue' ? ISSUE_TIMELINE : PULL_TIMELINE}
                            }
                        }
                    }
                }`,
                { owner, repo, number, after },
            )
            return timelineOf(found(data.repository?.thread, 'Conversation').timelineItems)
        },

        async commits(owner: string, repo: string, number: number) {
            type RawCommit = {
                commit: {
                    oid: string
                    message: string
                    committedDate: string
                    additions: number
                    deletions: number
                    author: { name: string | null; avatarUrl: string; user: Actor | null } | null
                    statusCheckRollup: { state: string } | null
                }
            }
            const data = await graphql<{
                repository: {
                    pullRequest: {
                        commits: Nodes<RawCommit>
                        statusCheckRollup: { contexts: Nodes<RawCheck> } | null
                    } | null
                } | null
            }>(
                `query ($owner: String!, $repo: String!, $number: Int!) {
                    repository(owner: $owner, name: $repo) {
                        pullRequest(number: $number) {
                            commits(first: 100) {
                                nodes {
                                    commit {
                                        oid message committedDate additions deletions
                                        author { name avatarUrl user { ${ACTOR} } }
                                        statusCheckRollup { state }
                                    }
                                }
                            }
                            statusCheckRollup { contexts(first: 100) { ${CHECKS} } }
                        }
                    }
                }`,
                { owner, repo, number },
            )
            const pull = found(data.repository?.pullRequest, 'Pull request')
            return {
                commits: list(pull.commits).map(({ commit }): Commit => {
                    const state = commit.statusCheckRollup?.state
                    return {
                        oid: commit.oid,
                        message: headline(commit.message),
                        committedDate: commit.committedDate,
                        author: commit.author?.user?.login ?? commit.author?.name ?? 'ghost',
                        avatarUrl: commit.author?.avatarUrl ?? null,
                        additions: commit.additions,
                        deletions: commit.deletions,
                        check: !state
                            ? null
                            : state === 'SUCCESS'
                              ? 'passed'
                              : state === 'PENDING' || state === 'EXPECTED'
                                ? 'pending'
                                : 'failed',
                    }
                }),
                checks: pull.statusCheckRollup
                    ? list(pull.statusCheckRollup.contexts).map(checkOf)
                    : [],
            }
        },

        // Starts with the first page, and gets the rest together once `count` says how many there are.
        async pullFiles(owner: string, repo: string, number: number, count: Promise<number>) {
            const fetchPage = (page: number) =>
                request<PRFile[]>(
                    `${repoPath(owner, repo)}/pulls/${number}/files${query({ per_page: 100, page })}`,
                )
            const [first, total] = await Promise.all([fetchPage(1), count])
            const pages = Math.min(30, Math.ceil(total / 100))
            const rest = await Promise.all(
                Array.from({ length: Math.max(0, pages - 1) }, (_, i) => fetchPage(i + 2)),
            )
            return [first, ...rest].flat()
        },

        commitFiles: async (owner: string, repo: string, sha: string) =>
            (await request<{ files?: PRFile[] }>(`${repoPath(owner, repo)}/commits/${seg(sha)}`))
                .files ?? [],

        async diffThreads(owner: string, repo: string, number: number) {
            const data = await graphql<{
                repository: {
                    pullRequest: {
                        reviewThreads: Nodes<{
                            id: string
                            path: string
                            line: number | null
                            diffSide: 'LEFT' | 'RIGHT'
                            isResolved: boolean
                            comments: Nodes<DiffThread['comments'][number]>
                        }>
                    } | null
                } | null
            }>(
                `query ($owner: String!, $repo: String!, $number: Int!) {
                    repository(owner: $owner, name: $repo) {
                        pullRequest(number: $number) {
                            reviewThreads(first: 100) {
                                nodes {
                                    id path line diffSide isResolved
                                    comments(first: 30) {
                                        nodes { id url createdAt bodyHTML author { ${ACTOR} } }
                                    }
                                }
                            }
                        }
                    }
                }`,
                { owner, repo, number },
            )
            return list(data.repository?.pullRequest?.reviewThreads).map(
                ({ diffSide, comments, ...thread }): DiffThread => ({
                    ...thread,
                    side: diffSide,
                    comments: list(comments),
                }),
            )
        },
    }
}

function reviewersOf(raw: RawThread) {
    const people = new Map<string, Actor>()
    for (const { requestedReviewer: user } of list(raw.reviewRequests)) {
        if (user?.login && user.avatarUrl) {
            people.set(user.login, { login: user.login, avatarUrl: user.avatarUrl })
        }
    }
    for (const { author } of list(raw.latestReviews)) {
        if (author && author.login !== raw.author?.login) {
            people.set(author.login, author)
        }
    }
    return [...people.values()]
}

function resetTime(res: Response) {
    const retryAfter = Number(res.headers.get('retry-after'))
    if (retryAfter) {
        return Date.now() + retryAfter * 1000
    }
    return res.headers.get('x-ratelimit-remaining') === '0'
        ? Number(res.headers.get('x-ratelimit-reset')) * 1000
        : undefined
}

export type GitHub = ReturnType<typeof github>

export function decodeBase64(content: string) {
    const bytes = Uint8Array.from(atob(content.replace(/\n/g, '')), (c) => c.charCodeAt(0))
    if (bytes.subarray(0, 8000).includes(0)) {
        return null
    }
    return new TextDecoder().decode(bytes)
}
