import type { Child } from 'hono/jsx'
import type { RepoInfo } from '../github'
import { cx } from '../lib/format'
import type { Session } from '../sessions'
import { Icon, type IconName } from './icons'
import { Await, Header } from './ui'

export type RepoTab = 'code' | 'issues' | 'pulls'

function NavLink(props: {
    href: string
    icon: IconName
    label: string
    active: boolean
    count?: Child
}) {
    return (
        <div
            class={cx(
                'flex h-12 flex-col justify-center border-b-2',
                props.active ? 'border-[#f78166]' : 'border-transparent',
            )}
        >
            <a
                href={props.href}
                class={cx(
                    'flex items-center gap-2 rounded-md px-2 py-1 hover:bg-accent',
                    props.active && 'font-semibold',
                )}
            >
                <Icon name={props.icon} class="text-muted-foreground" />
                {props.label}
                {props.count !== undefined && (
                    <span class="inline-block min-w-5 rounded-full bg-secondary px-2 py-0.5 text-center text-xs tabular-nums">
                        {props.count}
                    </span>
                )}
            </a>
        </div>
    )
}

export function RepoLayout(props: {
    session: Session
    owner: string
    repo: string
    tab: RepoTab
    info: Promise<RepoInfo>
    githubUrl: string
    children?: Child
}) {
    const base = `/${props.owner}/${props.repo}`
    const count = (n?: number) => n?.toLocaleString('en-US')
    const nav = (info?: RepoInfo) => (
        <nav class="flex items-center gap-2 px-4">
            <NavLink href={base} icon="code" label="Code" active={props.tab === 'code'} />
            <NavLink
                href={`${base}/issues`}
                icon="issue-opened"
                label="Issues"
                active={props.tab === 'issues'}
                count={count(info?.openIssues)}
            />
            <NavLink
                href={`${base}/pulls`}
                icon="git-pull-request"
                label="Pull requests"
                active={props.tab === 'pulls'}
                count={count(info?.openPullRequests)}
            />
            <a
                href={props.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                class="ml-auto flex items-center gap-2 rounded-md px-2 py-1 hover:bg-accent"
            >
                <Icon name="link-external" class="text-muted-foreground" />
                See on GitHub
            </a>
        </nav>
    )

    return (
        <div class="flex min-h-screen flex-col">
            <Header
                session={props.session}
                nav={<Await promise={props.info} render={nav} error={() => nav()} />}
            >
                <a
                    href={`/${props.owner}`}
                    class="text-muted-foreground hover:text-foreground hover:underline"
                >
                    {props.owner}
                </a>
                <span class="mx-2 text-muted-foreground/60">/</span>
                <a href={base} class="font-semibold hover:underline">
                    {props.repo}
                </a>
            </Header>
            <div class="flex flex-1 flex-col">{props.children}</div>
        </div>
    )
}
