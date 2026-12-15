import { Icon } from './icons'

// GitHub pre-fills the fine-grained token form from these params. Read-only, nothing else.
export const NEW_TOKEN_URL =
    'https://github.com/settings/personal-access-tokens/new?' +
    new URLSearchParams({
        name: 'GitRapid',
        description: 'Read-only access for GitRapid',
        expires_in: '90',
        contents: 'read',
        issues: 'read',
        pull_requests: 'read',
        metadata: 'read',
    }).toString()

export function TokenPage({ next, error }: { next: string; error?: string }) {
    return (
        <main class="mx-auto max-w-xl px-6 py-16">
            <div class="rounded-md border border-border bg-card p-8">
                <div class="flex items-center gap-3">
                    <img src="/logo.png" width={40} height={40} alt="" class="size-10 rounded-md" />
                    <h1 class="text-3xl font-semibold tracking-tight">GitRapid</h1>
                </div>
                <p class="mt-3 text-base text-muted-foreground">
                    A fast GitHub UI. Paste a GitHub personal access token to start browsing.
                </p>

                <ol class="mt-8 space-y-6">
                    <li>
                        <div class="font-semibold">1. Create a read-only token</div>
                        <p class="mt-1 text-muted-foreground">
                            The link opens GitHub with the read-only permissions already checked
                            (contents, issues, pull requests, metadata). Pick "All repositories" or
                            the ones you want, then generate it.
                        </p>
                        <a
                            href={NEW_TOKEN_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            class="mt-3 inline-flex items-center gap-2 rounded-md border border-border bg-secondary px-4 py-2 font-medium hover:bg-border"
                        >
                            <Icon name="key" />
                            Create token on GitHub
                            <Icon name="link-external" class="text-muted-foreground" />
                        </a>
                    </li>
                    <li>
                        <div class="font-semibold">2. Paste it here</div>
                        <form method="post" action="/_/token" class="mt-3 flex gap-2">
                            <input type="hidden" name="next" value={next} />
                            <input
                                type="password"
                                name="token"
                                required
                                autocomplete="off"
                                placeholder="github_pat_…"
                                aria-label="GitHub token"
                                class="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 font-mono outline-none focus:border-link"
                            />
                            <button class="rounded-md bg-open px-4 py-2 font-medium text-white hover:brightness-110">
                                Save
                            </button>
                        </form>
                        {error && <p class="mt-2 text-closed">{error}</p>}
                    </li>
                </ol>
            </div>
        </main>
    )
}
