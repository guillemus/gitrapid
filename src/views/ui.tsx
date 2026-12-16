import { raw } from 'hono/html'
import type { Child } from 'hono/jsx'
import { createContext, useContext } from 'hono/jsx'
import {
    GitHubError,
    type Actor,
    type Label,
    type Review,
    type State,
    type Summary,
} from '../github'
import { cx } from '../lib/format'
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
            return toHtml(props.error ? props.error(error) : <ErrorRecovery error={error} />)
        })

    const slots = useContext(SlotContext)
    if (!slots) {
        const Resolved = async () => raw(await html)
        return <Resolved />
    }
    slots.push(html)
    return raw(`<!--slot:${slots.length - 1}-->`)
}

type Attributes = Record<`data-${string}` | `aria-${string}`, string | undefined>

export function Button({
    icon,
    href,
    children,
    primary,
    class: className,
    external,
    ...attributes
}: {
    icon?: IconName
    href?: string
    children: Child
    primary?: boolean
    class?: string
    external?: boolean
} & Attributes) {
    const classes = cx(
        'inline-flex h-[33px] shrink-0 items-center justify-center gap-[7px] rounded-[7px] px-3 text-[13px] leading-[19px] font-[560] whitespace-nowrap',
        primary
            ? 'bg-primary text-primary-foreground hover:brightness-110'
            : 'border border-border bg-background hover:bg-sidebar',
        className,
    )
    const content = (
        <>
            {icon && (
                <Icon name={icon} size={15} class={primary ? '' : 'text-secondary-foreground'} />
            )}
            {children}
        </>
    )
    return href ? (
        <a href={href} target={external ? '_blank' : undefined} class={classes} {...attributes}>
            {content}
        </a>
    ) : (
        <button class={classes} {...attributes}>
            {content}
        </button>
    )
}

export const GitHubButton = ({ href, class: className }: { href: string; class?: string }) => (
    <Button icon="external-link" href={href} external class={className}>
        Open on GitHub
    </Button>
)

export const Keycap = ({ children }: { children: Child }) => (
    <kbd class="inline-flex h-5 min-w-[22px] shrink-0 items-center justify-center rounded border border-border bg-background px-[5px] font-sans text-[11px] leading-4 font-[550] whitespace-nowrap text-muted-foreground">
        {children}
    </kbd>
)

/** The links that look like a switch: Open / Closed, Preview / Source, Unified / Split. */
export function Segments({
    items,
    class: className,
}: {
    items: { label: Child; href: string; active: boolean; attributes?: Attributes }[]
    class?: string
}) {
    return (
        <div
            class={cx('flex h-[38px] shrink-0 gap-[3px] rounded-[7px] bg-muted p-[3px]', className)}
        >
            {items.map((item) => (
                <a
                    href={item.href}
                    aria-current={item.active ? 'true' : undefined}
                    class="flex flex-1 items-center justify-center gap-[7px] rounded-[5px] px-4 text-[13px] leading-[19px] font-[550] whitespace-nowrap aria-[current]:bg-background aria-[current]:shadow-tab"
                    {...item.attributes}
                >
                    {item.label}
                </a>
            ))}
        </div>
    )
}

/** A button that opens a panel. The client script closes it on Esc and on outside clicks. */
export function Menu({
    trigger,
    label,
    children,
    class: className,
    panelClass,
    summaryClass = 'icon-button',
    ...attributes
}: {
    trigger: Child
    label: string
    children: Child
    class?: string
    panelClass?: string
    summaryClass?: string
} & Attributes) {
    return (
        <details class={cx('relative shrink-0', className)} data-menu="true" {...attributes}>
            <summary class={summaryClass} aria-label={label}>
                {trigger}
            </summary>
            <div
                class={cx(
                    'absolute top-full right-0 z-50 mt-2 max-h-[min(560px,80dvh)] overflow-y-auto rounded-[11px] border border-line bg-pop p-1.5 shadow-pop',
                    panelClass ?? 'w-56',
                )}
            >
                {children}
            </div>
        </details>
    )
}

export const menuItem =
    'flex h-[38px] w-full items-center gap-3 rounded-md px-[11px] text-left text-sm leading-5 font-[510] text-secondary-foreground hover:bg-muted'

export function MenuLink(props: {
    icon: IconName
    href: string
    children: Child
    external?: boolean
}) {
    return (
        <a href={props.href} target={props.external ? '_blank' : undefined} class={menuItem}>
            <Icon name={props.icon} class="text-muted-foreground" />
            {props.children}
        </a>
    )
}

export function CopyButton(props: {
    text?: string
    url?: string
    label: string
    size?: number
    icon?: IconName
    id?: string
}) {
    return (
        <button
            type="button"
            class="icon-button"
            id={props.id}
            data-copy={props.text}
            data-copy-url={props.url}
            aria-label={props.label}
            title={props.label}
        >
            <Icon name={props.icon ?? 'copy'} size={props.size ?? 14} />
        </button>
    )
}

export function Avatar({
    src,
    size,
    eager,
}: {
    src?: string | null
    size: number
    eager?: boolean
}) {
    const style = { width: `${size}px`, height: `${size}px` }
    if (!src) {
        return (
            <span
                class="flex shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
                style={style}
            >
                <Icon name="user" size={Math.round(size * 0.6)} />
            </span>
        )
    }
    // Few sizes, so the browser can reuse an image it already has.
    const pixels = size <= 24 ? 48 : size <= 36 ? 72 : 96
    // The base only matters for `ownerAvatar`, which has no host.
    const url = new URL(src, 'https://avatar.invalid')
    url.searchParams.set('s', String(pixels))
    return (
        <img
            src={src.startsWith('/') ? url.pathname + url.search : url.toString()}
            alt=""
            width={size}
            height={size}
            style={style}
            class="shrink-0 rounded-full bg-muted"
            loading={eager ? 'eager' : 'lazy'}
            decoding={eager ? 'sync' : 'async'}
        />
    )
}

// Ours, because the browser can't cache github.com/<login>.png.
export const ownerAvatar = (login: string) => `/_/avatar/${login}`

export const Person = ({ actor, size }: { actor: Actor | null; size: number }) => (
    <Avatar src={actor?.avatarUrl} size={size} />
)

export const loginOf = (actor: Actor | null) => actor?.login ?? 'ghost'

const chip =
    'inline-flex h-[22px] max-w-full shrink-0 items-center rounded-[5px] px-2 text-xs leading-[17px] font-[550]'

export const Chip = ({ children, class: className }: { children: Child; class?: string }) => (
    <span class={cx(chip, className ?? 'bg-muted text-secondary-foreground')}>
        <span class="truncate">{children}</span>
    </span>
)

export const LabelChip = ({ label }: { label: Label }) => (
    <span class={cx(chip, 'label')} style={{ '--label': `#${label.color}` }}>
        <span class="truncate">{label.name}</span>
    </span>
)

const reviewTones: Record<Review, string> = {
    Draft: 'bg-muted text-secondary-foreground',
    'In review': 'bg-honey text-amber',
    Approved: 'bg-added text-green',
    'Changes requested': 'bg-removed text-red',
    Merged: 'bg-violet text-purple',
    Closed: 'bg-removed text-red',
}

export const ReviewChip = ({ review }: { review: Review }) => (
    <Chip class={reviewTones[review]}>{review}</Chip>
)

type Stateful = { kind: Summary['kind']; state: State }

function stateLook({ kind, state }: Stateful): { icon: IconName; color: string; fill: string } {
    if (kind === 'issue') {
        return state === 'open'
            ? { icon: 'circle-dot', color: 'text-green', fill: 'bg-added' }
            : { icon: 'circle-check', color: 'text-purple', fill: 'bg-violet' }
    }
    return {
        open: { icon: 'git-pull-request', color: 'text-green', fill: 'bg-added' },
        draft: {
            icon: 'git-pull-request-draft',
            color: 'text-muted-foreground',
            fill: 'bg-muted',
        },
        merged: { icon: 'git-merge', color: 'text-purple', fill: 'bg-violet' },
        closed: { icon: 'git-pull-request-closed', color: 'text-red', fill: 'bg-removed' },
    }[state] as { icon: IconName; color: string; fill: string }
}

export function StateIcon({ of, size = 16 }: { of: Stateful; size?: number }) {
    const look = stateLook(of)
    return <Icon name={look.icon} size={size} class={look.color} />
}

export function StatePill({ of }: { of: Stateful }) {
    const look = stateLook(of)
    return (
        <span
            class={cx(
                'inline-flex h-[27px] shrink-0 items-center gap-1.5 rounded-[14px] px-[11px] text-[13px] leading-[19px] font-semibold capitalize',
                look.fill,
                look.color,
            )}
        >
            <Icon name={look.icon} size={15} />
            {of.state}
        </span>
    )
}

export function ChangeMeter({
    additions,
    deletions,
    class: className,
}: {
    additions: number
    deletions: number
    class?: string
}) {
    const BARS = 7
    const total = additions + deletions
    let green = Math.round((additions / (total || 1)) * BARS)
    if (additions > 0 && deletions > 0) {
        green = Math.min(BARS - 1, Math.max(1, green))
    }
    return (
        <span class={cx('flex shrink-0 items-center gap-2', className)}>
            <span class="min-w-[38px] text-right font-mono text-xs leading-[17px] font-[550] text-green">
                +{additions}
            </span>
            <span class="min-w-[34px] text-right font-mono text-xs leading-[17px] font-[550] text-red">
                −{deletions}
            </span>
            <span class="flex gap-[2px]" aria-hidden="true">
                {Array.from({ length: BARS }, (_, i) => (
                    <span
                        class={cx(
                            'h-[11px] w-[5px] rounded-[1px]',
                            total === 0 ? 'bg-line' : i < green ? 'bg-green' : 'bg-red',
                        )}
                    />
                ))}
            </span>
        </span>
    )
}

export function CommentCount({ count, size = 14 }: { count: number; size?: number }) {
    return (
        <span class="flex shrink-0 items-center gap-1.5">
            <Icon name="message-square" size={size} class="opacity-90" />
            <span class="tabular-nums" aria-label={`${count} comments`}>
                {count}
            </span>
        </span>
    )
}

export function Recovery(props: {
    icon: IconName
    title: string
    message: Child
    children?: Child
}) {
    return (
        <div class="recovery flex flex-1 flex-col items-center justify-center gap-4 px-6 py-24 text-center md:min-h-[600px]">
            <span class="flex size-[62px] items-center justify-center rounded-[15px] bg-accent text-primary">
                <Icon name={props.icon} size={28} />
            </span>
            <h1 class="text-[27px] leading-[39px] font-[650] tracking-[-0.032em]">{props.title}</h1>
            <p class="max-w-[498px] text-base leading-[25px] font-[440] text-balance text-muted-foreground">
                {props.message}
            </p>
            <div class="mt-[9px] flex flex-wrap justify-center gap-3">{props.children}</div>
        </div>
    )
}

export function ErrorRecovery({ error, githubUrl }: { error: unknown; githubUrl?: string }) {
    const github = githubUrl && <GitHubButton href={githubUrl} />
    const retry = (
        <Button icon="rotate-cw" primary data-action="reload">
            Try again
        </Button>
    )

    if (error instanceof GitHubError) {
        if (error.resetAt !== undefined) {
            const time = `new Date(${error.resetAt}).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })`
            return (
                <Recovery
                    icon="timer"
                    title="GitHub request limit reached"
                    message={
                        <>
                            GitHub paused new requests until <span data-text={time}>later</span>.
                            Try again then, or open the repository on GitHub.
                        </>
                    }
                >
                    {github}
                    {retry}
                </Recovery>
            )
        }
        if (error.status === 401) {
            return (
                <Recovery
                    icon="key-round"
                    title="GitHub rejected your token"
                    message="It may have expired or been revoked. Connect again with a new one."
                >
                    <form method="post" action="/_/logout">
                        <Button primary>Enter a new token</Button>
                    </form>
                </Recovery>
            )
        }
        if (error.status === 404 && error.message !== 'Repository not found') {
            const title = / not found$/.test(error.message) ? error.message : 'Not found'
            return (
                <Recovery
                    icon="search-x"
                    title={title === 'Not found' ? 'Not found' : title}
                    message="It may have been moved or deleted, or your token may not have access to it."
                >
                    {github}
                    <Button icon="search" primary data-action="jump">
                        Open another repository
                    </Button>
                </Recovery>
            )
        }
        if (error.status === 404) {
            return (
                <Recovery
                    icon="folder-search"
                    title="Repository not found"
                    message="Check the owner and repository name. For private repositories, make sure your token has read access."
                >
                    <Button icon="book-marked" href="/">
                        My repositories
                    </Button>
                    <Button icon="search" primary data-action="jump">
                        Open another repository
                    </Button>
                </Recovery>
            )
        }
    }

    return (
        <Recovery
            icon="circle-alert"
            title="Something went wrong"
            message={error instanceof Error ? error.message : String(error)}
        >
            {github}
            {retry}
        </Recovery>
    )
}

export function PageStepper({
    page,
    pages,
    href,
}: {
    page: number
    pages: number
    href: (page: number) => string
}) {
    const arrow = (target: number, icon: IconName, label: string) =>
        target >= 1 && target <= pages ? (
            <a href={href(target)} class="icon-button" aria-label={label}>
                <Icon name={icon} class="text-secondary-foreground" />
            </a>
        ) : (
            <span class="flex size-7 items-center justify-center text-faint opacity-60">
                <Icon name={icon} />
            </span>
        )

    return (
        <nav class="flex h-8 items-center gap-2.5 text-[13px] leading-[19px] font-medium text-muted-foreground">
            {arrow(page - 1, 'chevron-left', 'Previous page')}
            <span class="tabular-nums">
                Page {page} of {Math.max(1, pages)}
            </span>
            {arrow(page + 1, 'chevron-right', 'Next page')}
        </nav>
    )
}
