import type { Child } from 'hono/jsx'
import { GitHubError, type RepoInfo } from '../github'
import { cx } from '../lib/format'
import type { Session } from '../sessions'
import { Icon, RapidMark, type IconName } from './icons'
import { Avatar, Await, ErrorRecovery, Keycap, menuItem, MenuLink, ownerAvatar } from './ui'

const themes = [
    { value: 'system', icon: 'monitor', label: 'System' },
    { value: 'light', icon: 'sun', label: 'Light' },
    { value: 'dark', icon: 'moon', label: 'Dark' },
] as const

const ThemeSwitch = () => (
    <div class="flex h-[38px] items-center justify-between pr-1 pl-[11px] text-sm leading-5 font-[510] text-secondary-foreground">
        Theme
        <div role="radiogroup" aria-label="Theme" class="flex gap-0.5 rounded-[7px] bg-muted p-0.5">
            {themes.map((theme) => (
                <button
                    type="button"
                    role="radio"
                    data-theme-choice={theme.value}
                    aria-label={theme.label}
                    title={theme.label}
                    class="flex h-6 w-[30px] items-center justify-center rounded-[5px] text-muted-foreground hover:text-foreground aria-checked:bg-pop aria-checked:text-foreground aria-checked:shadow-tab"
                >
                    <Icon name={theme.icon} size={14} />
                </button>
            ))}
        </div>
    </div>
)

function AccountMenu({ session }: { session: Session }) {
    return (
        <details class="relative shrink-0" data-menu="true">
            <summary aria-label="Account" class="block rounded-full">
                <Avatar src={ownerAvatar(session.login)} size={32} />
            </summary>
            <div class="absolute top-full right-0 z-50 mt-[9px] w-[248px] rounded-[11px] border border-line bg-pop p-1.5 shadow-pop">
                <div class="mb-1.5 flex items-center gap-[11px] border-b border-border px-3 pt-2.5 pb-[15px]">
                    <Avatar src={ownerAvatar(session.login)} size={35} />
                    <div class="min-w-0">
                        <div class="truncate text-[15px] leading-[22px] font-semibold">
                            {session.name ?? session.login}
                        </div>
                        <div class="truncate text-[13px] leading-[19px] text-muted-foreground">
                            @{session.login}
                        </div>
                    </div>
                </div>
                <MenuLink icon="book-marked" href={`/${session.login}`}>
                    My repositories
                </MenuLink>
                <button type="button" class={menuItem} data-action="shortcuts">
                    <Icon name="keyboard" class="text-muted-foreground" />
                    Keyboard shortcuts
                </button>
                <ThemeSwitch />
                <form method="post" action="/_/logout" class="mt-1.5 border-t border-border pt-1.5">
                    <button class={cx(menuItem, 'text-red!')}>
                        <Icon name="log-out" />
                        Sign out
                    </button>
                </form>
            </div>
        </details>
    )
}

const JumpField = () => (
    <button
        type="button"
        data-action="jump"
        class="hidden h-[34px] w-[205px] shrink-0 items-center gap-2 rounded-[7px] border border-border bg-background px-[9px] text-left text-[13px] text-muted-foreground hover:bg-sidebar xl:flex"
    >
        <Icon name="search" size={15} />
        <span class="flex-1">Jump to…</span>
        <Keycap>⌘ K</Keycap>
    </button>
)

const JumpIcon = () => (
    <button
        type="button"
        data-action="jump"
        class="icon-button xl:hidden"
        aria-label="Jump to a repository"
    >
        <Icon name="search" size={20} />
    </button>
)

const Brand = () => (
    <a href="/" class="flex shrink-0 items-center gap-2 xl:w-[127px]" aria-label="GitRapid">
        <RapidMark />
        <span class="hidden text-xl leading-[29px] font-[750] tracking-[-0.045em] xl:block">
            GitRapid
        </span>
    </a>
)

const Divider = ({ class: className }: { class?: string }) => (
    <span class={cx('h-6 w-px shrink-0 bg-border', className)} />
)

const bar =
    'sticky top-0 z-40 flex h-[60px] shrink-0 items-center gap-3 border-b border-border bg-background px-4 md:h-16 md:gap-[19px] md:px-6'

export function HomeLayout(props: { session: Session; label: string; children?: Child }) {
    return (
        <div class="flex min-h-dvh flex-col">
            <Dialogs />
            <header class={bar}>
                <Brand />
                <Divider />
                <span class="truncate text-sm leading-5 font-[580]">{props.label}</span>
                <span class="flex-1" />
                <JumpField />
                <JumpIcon />
                <AccountMenu session={props.session} />
            </header>
            <main class="flex flex-1 flex-col">{props.children}</main>
        </div>
    )
}

export type RepoTab = 'code' | 'issues' | 'pulls'

type TabItem = { tab: RepoTab; href: string; icon: IconName; label: string }

const tabsOf = (base: string): TabItem[] => [
    { tab: 'code', href: base, icon: 'code-xml', label: 'Code' },
    { tab: 'issues', href: `${base}/issues`, icon: 'circle-dot', label: 'Issues' },
    { tab: 'pulls', href: `${base}/pulls`, icon: 'git-pull-request', label: 'Pull requests' },
]

function Tabs({ base, current, info }: { base: string; current: RepoTab; info?: RepoInfo }) {
    const counts = { code: undefined, issues: info?.openIssues, pulls: info?.openPullRequests }
    return (
        <nav class="hidden gap-3 self-stretch md:flex">
            {tabsOf(base).map(({ tab, href, icon, label }) => {
                const active = tab === current
                const count = counts[tab]
                return (
                    <a
                        href={href}
                        aria-current={active ? 'page' : undefined}
                        class={cx(
                            '-mb-px flex items-center gap-2 border-b-[3px] px-2.5 pt-0.5 text-sm leading-5 whitespace-nowrap',
                            active
                                ? 'border-primary font-semibold text-primary'
                                : 'border-transparent font-medium text-secondary-foreground hover:text-foreground',
                        )}
                    >
                        <Icon name={icon} size={17} class={active ? '' : 'text-muted-foreground'} />
                        {label}
                        {count !== undefined && (
                            <span
                                class={cx(
                                    'rounded-md px-1.5 text-xs leading-[17px] font-[550] tabular-nums',
                                    active ? 'bg-accent' : 'bg-muted text-muted-foreground',
                                )}
                            >
                                {count.toLocaleString('en-US')}
                            </span>
                        )}
                    </a>
                )
            })}
        </nav>
    )
}

function BottomTabs({ base, current }: { base: string; current: RepoTab }) {
    return (
        <nav class="bottom-tabs fixed inset-x-0 bottom-0 z-40 flex h-[calc(71px+env(safe-area-inset-bottom))] border-t border-border bg-background pb-[calc(5px+env(safe-area-inset-bottom))] md:hidden">
            {tabsOf(base).map(({ tab, href, icon, label }) => (
                <a
                    href={href}
                    aria-current={tab === current ? 'page' : undefined}
                    class="-mt-px flex flex-1 flex-col items-center justify-center gap-[5px] border-t-2 border-transparent text-xs leading-[17px] font-[590] text-muted-foreground aria-[current]:border-primary aria-[current]:text-primary"
                >
                    <Icon name={icon} size={21} />
                    {label}
                </a>
            ))}
        </nav>
    )
}

export function RepoLayout(props: {
    session: Session
    owner: string
    repo: string
    gitRef?: string
    tab: RepoTab
    info: Promise<RepoInfo>
    githubUrl: string
    children?: Child
}) {
    const base = `/${props.owner}/${props.repo}`
    return (
        <div
            class="flex min-h-dvh flex-col pb-[71px] md:pb-0"
            id="repo"
            data-repo={`${props.owner}/${props.repo}`}
            data-ref={props.gitRef}
        >
            <Dialogs />
            <header
                class={cx(
                    bar,
                    'has-[.repo-missing]:[&_.repo-only]:hidden [&:not(:has(.repo-missing))_.repo-missing-label]:hidden',
                )}
            >
                <Brand />
                <Divider class="hidden md:block" />
                <span class="repo-missing-label text-sm leading-5 font-[580]">Repositories</span>
                <div class="repo-only flex min-w-0 items-center gap-2 text-sm leading-5">
                    <Icon name="book-marked" class="hidden text-secondary-foreground md:block" />
                    <a
                        href={`/${props.owner}`}
                        class="truncate font-[490] text-muted-foreground hover:underline md:text-secondary-foreground"
                    >
                        {props.owner}
                    </a>
                    <span class="text-faint">/</span>
                    <a href={base} class="truncate font-[650] hover:underline">
                        {props.repo}
                    </a>
                    <button
                        type="button"
                        class="icon-button ml-[-2px]"
                        aria-label="Switch repository"
                        data-action="jump"
                    >
                        <Icon name="chevrons-up-down" size={14} class="max-md:hidden" />
                        <Icon name="chevron-down" size={14} class="md:hidden" />
                    </button>
                </div>
                <span class="flex-1" />
                <Await
                    promise={props.info}
                    render={(info) => <Tabs base={base} current={props.tab} info={info} />}
                    error={(error) =>
                        isMissing(error) ? (
                            <span class="repo-missing" />
                        ) : (
                            <Tabs base={base} current={props.tab} />
                        )
                    }
                />
                <span class="hidden flex-1 md:block" />
                <JumpField />
                <JumpIcon />
                <a
                    href={props.githubUrl}
                    target="_blank"
                    id="github-link"
                    class="icon-button repo-only max-md:hidden"
                    aria-label="Open on GitHub"
                    title="Open on GitHub"
                >
                    <Icon name="external-link" size={17} />
                </a>
                <AccountMenu session={props.session} />
            </header>
            <BottomTabs base={base} current={props.tab} />
            <main class="flex flex-1 flex-col">
                <Await
                    promise={props.info}
                    render={() => null}
                    error={(error) => <ErrorRecovery error={error} githubUrl={props.githubUrl} />}
                />
                {props.children}
            </main>
        </div>
    )
}

const isMissing = (error: unknown) => error instanceof GitHubError && error.status === 404

const shortcuts: [string, [string, string][]][] = [
    [
        'Navigation',
        [
            ['Jump to a repository', '⌘ K'],
            ['Open code', 'G C'],
            ['Open issues', 'G I'],
            ['Open pull requests', 'G P'],
        ],
    ],
    [
        'Code',
        [
            ['Find a file', 'T'],
            ['Switch branch', 'B'],
            ['Go to line', 'L'],
            ['Copy path', 'C'],
        ],
    ],
    [
        'Review',
        [
            ['Next item', 'J'],
            ['Previous item', 'K'],
            ['Toggle split diff', 'S'],
        ],
    ],
]

const dialog =
    'mx-auto max-w-[calc(100vw-24px)] overflow-hidden rounded-[11px] border border-line bg-pop text-foreground shadow-pop'

const CloseKey = () => (
    <form method="dialog" class="flex">
        <button aria-label="Close">
            <Keycap>Esc</Keycap>
        </button>
    </form>
)

// The client script opens these and fills the palette in. They go first in the page, so that they
// work while the rest of it is still arriving.
function Dialogs() {
    return (
        <>
            <dialog id="palette" class={cx(dialog, 'mt-[72px] w-[578px] md:mt-[158px]')}>
                <div class="flex h-12 items-center gap-3 border-b border-border px-4">
                    <Icon name="search" size={19} class="text-primary" />
                    <input
                        id="palette-input"
                        class="min-w-0 flex-1 bg-transparent text-base leading-[23px] font-[480] outline-none"
                        autocomplete="off"
                        autocapitalize="off"
                        spellcheck={false}
                        role="combobox"
                        aria-controls="palette-results"
                        aria-expanded="true"
                    />
                    <CloseKey />
                </div>
                <div
                    id="palette-results"
                    role="listbox"
                    class="max-h-[min(460px,60dvh)] overflow-y-auto p-2"
                />
                <div class="flex h-[46px] items-center gap-6 border-t border-border px-[18px] text-xs leading-[17px] font-[490] text-muted-foreground">
                    <span class="flex items-center gap-1.5">
                        <Keycap>↑ ↓</Keycap> Navigate
                    </span>
                    <span class="flex items-center gap-1.5">
                        <Keycap>↵</Keycap> <span id="palette-action">Open</span>
                    </span>
                </div>
            </dialog>
            <dialog id="shortcuts" class={cx(dialog, 'mt-[60px] w-[494px] md:mt-[94px]')}>
                <div class="flex h-[59px] items-center gap-3 border-b border-border px-5">
                    <Icon name="keyboard" size={19} class="text-primary" />
                    <h2
                        autofocus
                        tabindex={-1}
                        class="flex-1 text-lg leading-[26px] font-[640] outline-none"
                    >
                        Keyboard shortcuts
                    </h2>
                    <CloseKey />
                </div>
                {shortcuts.map(([title, items]) => (
                    <section class="flex flex-col gap-1 border-b border-border px-5 py-3.5 last:border-0">
                        <h3 class="text-[13px] leading-[19px] font-[590] text-primary">{title}</h3>
                        {items.map(([label, key]) => (
                            <div class="flex h-8 items-center justify-between px-[11px] text-sm leading-5 font-[510] text-secondary-foreground">
                                {label}
                                <Keycap>{key}</Keycap>
                            </div>
                        ))}
                    </section>
                ))}
            </dialog>
        </>
    )
}
