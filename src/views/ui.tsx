import { raw } from 'hono/html'
import type { Child } from 'hono/jsx'
import { createContext, useContext } from 'hono/jsx'
import { GitHubError, type Label } from '../github'
import { contrastColor, cx } from '../lib/format'
import type { Session } from '../sessions'
import { Icon, type IconName } from './icons'

export const SlotContext = createContext<Promise<string>[] | null>(null)

// Hono JSX nodes render with `toString()`, which returns a promise when anything inside is async.
export async function toHtml(child: Child) {
    const node = <>{child}</>
    return await (node as unknown as { toString(): string | Promise<string> }).toString()
}

// Renders `render(value)` once `promise` resolves. In a page sent with `streamPage`, everything
// before it is already on screen and everything after waits for it, so content only appends.
export function Await<T>(props: {
    promise: Promise<T>
    render: (value: T) => Child
    error?: (error: unknown) => Child
}) {
    const html = props.promise
        .then((value) => toHtml(props.render(value)))
        .catch((error: unknown) => {
            console.error(error)
            return toHtml(props.error ? props.error(error) : <ErrorBox error={error} />)
        })

    const slots = useContext(SlotContext)
    if (!slots) {
        const Resolved = async () => raw(await html)
        return <Resolved />
    }
    slots.push(html)
    return raw(`<!--slot:${slots.length - 1}-->`)
}

export function ErrorBox({ error }: { error: unknown }) {
    if (error instanceof GitHubError && error.status === 401) {
        return (
            <div class="m-4 rounded-md border border-closed/60 bg-closed/10 p-4">
                GitHub rejected your token. It may have expired or been revoked.
                <form method="post" action="/_/logout" class="mt-2">
                    <button class="text-link hover:underline">Enter a new token</button>
                </form>
            </div>
        )
    }

    let message = error instanceof Error ? error.message : String(error)
    if (error instanceof GitHubError && (error.status === 404 || error.status === 403)) {
        message = `${error.message}. If this is private, make sure your token has access to it.`
    }

    return <div class="m-4 rounded-md border border-closed/60 bg-closed/10 p-4">{message}</div>
}

function Logo() {
    return (
        <a href="/" class="shrink-0">
            <img src="/logo.png" alt="GitRapid" class="size-6 rounded" />
        </a>
    )
}

function UserMenu({ session }: { session: Session }) {
    return (
        <div class="flex items-center gap-3">
            <a href={`/${session.login}`} class="flex items-center gap-2 hover:underline">
                <img
                    src={`https://github.com/${session.login}.png?size=48`}
                    alt=""
                    class="size-6 rounded-full"
                />
                <span class="hidden sm:inline">{session.login}</span>
            </a>
            <form method="post" action="/_/logout">
                <button
                    class="flex items-center rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                    title="Sign out"
                >
                    <Icon name="sign-out" />
                </button>
            </form>
        </div>
    )
}

export function Header({
    session,
    children,
    nav,
}: {
    session: Session
    children?: Child
    nav?: Child
}) {
    return (
        <header class="sticky top-0 z-40 border-b border-border bg-muted">
            <div class="flex items-center gap-3 px-8 py-4">
                <Logo />
                <div class="min-w-0 truncate">{children}</div>
                <div class="flex-1" />
                <UserMenu session={session} />
            </div>
            {nav}
        </header>
    )
}

export function PageContainer({ children }: { children?: Child }) {
    return <div class="mx-auto w-full max-w-6xl px-4 py-4 md:px-8">{children}</div>
}

export function Avatar({ login, size = 20 }: { login?: string; size?: number }) {
    if (!login) {
        return null
    }
    return (
        <img
            src={`https://github.com/${login}.png?size=${size * 2}`}
            alt=""
            width={size}
            height={size}
            class="shrink-0 rounded-full"
            loading="lazy"
        />
    )
}

export function Labels({ labels }: { labels: Label[] }) {
    return (
        <>
            {labels.map((label) => (
                <span
                    class="rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap"
                    style={{
                        backgroundColor: `#${label.color}`,
                        color: contrastColor(label.color),
                    }}
                >
                    {label.name}
                </span>
            ))}
        </>
    )
}

export function Pagination({
    page,
    hasNext,
    href,
}: {
    page: number
    hasNext: boolean
    href: (page: number) => string
}) {
    if (page === 1 && !hasNext) {
        return null
    }

    const button =
        'rounded-md border border-border px-3 py-1 hover:bg-accent aria-disabled:pointer-events-none aria-disabled:opacity-40'

    return (
        <nav class="flex items-center gap-2">
            <a class={button} href={href(page - 1)} aria-disabled={page === 1 ? 'true' : undefined}>
                Previous
            </a>
            <span class="min-w-8 rounded-md bg-secondary px-3 py-1 text-center tabular-nums">
                {page}
            </span>
            <a class={button} href={href(page + 1)} aria-disabled={hasNext ? undefined : 'true'}>
                Next
            </a>
        </nav>
    )
}

export function Empty({ children }: { children?: Child }) {
    return <div class="p-8 text-center text-muted-foreground">{children}</div>
}

export function StateTabs({
    state,
    href,
}: {
    state: 'open' | 'closed'
    href: (state: 'open' | 'closed') => string
}) {
    const tab = (value: 'open' | 'closed', label: string, icon: IconName) => (
        <a
            href={href(value)}
            class={cx(
                'flex items-center gap-1.5 rounded-md px-3 py-1',
                state === value
                    ? 'bg-secondary font-semibold'
                    : 'text-muted-foreground hover:text-foreground',
            )}
        >
            <Icon name={icon} />
            {label}
        </a>
    )

    return (
        <div class="flex gap-1">
            {tab('open', 'Open', 'issue-opened')}
            {tab('closed', 'Closed', 'check')}
        </div>
    )
}
