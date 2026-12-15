import { fileKind } from '../lib/file-kind'
import { iconSvg } from '../lib/icons'
import { $, $$, escapeHtml } from './dom'
import { goToLine } from './lines'

type Mode = 'jump' | 'find' | 'line'
type Item = { icon: string; label: string; end?: string; href?: string; run?: () => void }
type Group = { title: string; items: Item[] }
type Repo = { name: string; avatar: string }

const palette = () => $<HTMLDialogElement>('#palette')

const placeholders: Record<Mode, string> = {
    jump: 'Jump to a repository',
    find: 'Find a file',
    line: 'Go to line',
}

let mode: Mode = 'jump'
let active = 0
let items: Item[] = []
let repos: Repo[] = []
let remote: { q: string; repos: Repo[] } = { q: '', repos: [] }
let paths: { key: string; list: string[] } | undefined
let failed = false
// Enter came before the list did, so open the first match once it's here.
let openWhenLoaded = false

const query = () => $<HTMLInputElement>('#palette-input')?.value.trim() ?? ''

async function load<T>(url: string): Promise<T> {
    const res = await fetch(url)
    if (!res.ok) {
        throw new Error(String(res.status))
    }
    return (await res.json()) as T
}

const keycap = (key: string) =>
    `<kbd class="inline-flex h-5 min-w-[22px] items-center justify-center rounded border border-border bg-background px-[5px] font-sans text-[11px] font-[550] text-muted-foreground">${key}</kbd>`

// Whole matches in the name go first, then whole matches in the path, then letters in order.
function rank(texts: string[], q: string, limit: number) {
    const needle = q.toLowerCase()
    if (!needle) {
        return texts.slice(0, limit)
    }
    const scored: [number, string][] = []
    for (const text of texts) {
        const lower = text.toLowerCase()
        const name = lower.slice(lower.lastIndexOf('/') + 1)
        const at = name.indexOf(needle)
        if (at === 0) {
            scored.push([name.length, text])
        } else if (at > 0) {
            scored.push([1000 + name.length, text])
        } else if (lower.includes(needle)) {
            scored.push([2000 + lower.length, text])
        }
    }
    if (scored.length === 0) {
        const letters = needle.split('')
        for (const text of texts) {
            const lower = text.toLowerCase()
            let from = 0
            if (letters.every((c) => (from = lower.indexOf(c, from) + 1) > 0)) {
                scored.push([from, text])
            }
        }
    }
    return scored
        .sort((a, b) => a[0] - b[0])
        .slice(0, limit)
        .map(([, text]) => text)
}

const currentRepo = () => $('#repo')?.dataset.repo

function jumpGroups(q: string): Group[] {
    const all = remote.q === q ? [...repos, ...remote.repos] : repos
    const avatars = new Map(all.map((repo) => [repo.name, repo.avatar]))
    // Your own repositories first. The ones GitHub found fill the space that's left.
    const own = rank(
        repos.map((repo) => repo.name),
        q,
        4,
    )
    const others = all
        .map((repo) => repo.name)
        .filter((name) => !repos.some((r) => r.name === name))
    const names = [...own, ...rank(others, q, 4 - own.length)]
    const exact =
        /^[\w-]+\/[\w.-]+$/.test(q) && !names.some((n) => n.toLowerCase() === q.toLowerCase())
    const repoItems = names.map((name): Item => ({
        icon: `<img src="${escapeHtml(avatars.get(name) ?? '')}" alt="" width="24" height="24" class="size-6 shrink-0 rounded-full bg-muted">`,
        label: `<span class="text-[15px]">${escapeHtml(name).replace('/', ' / ')}</span>`,
        href: `/${name}`,
    }))
    if (exact) {
        repoItems.push({
            icon: iconSvg('book-marked', 18, 'mx-[3px] text-muted-foreground'),
            label: `<span class="text-[15px]">${escapeHtml(q).replace('/', ' / ')}</span>`,
            href: `/${q}`,
        })
    }

    const target = currentRepo() ?? names[0]
    const tab = (
        icon: Parameters<typeof iconSvg>[0],
        label: string,
        key: string,
        path: string,
    ) => ({
        icon: iconSvg(icon, 16, 'text-muted-foreground'),
        label,
        end: keycap(key),
        href: `/${target}${path}`,
    })
    return [
        { title: 'Repositories', items: repoItems },
        {
            title: 'Jump to',
            items: target
                ? [
                      tab('code-xml', 'Code', 'G C', ''),
                      tab('circle-dot', 'Issues', 'G I', '/issues'),
                      tab('git-pull-request', 'Pull requests', 'G P', '/pulls'),
                  ]
                : [],
        },
    ]
}

function fileIcon(path: string) {
    const kind = fileKind(path)
    return 'icon' in kind
        ? iconSvg(kind.icon, 17, kind.color)
        : `<span class="w-[17px] shrink-0 text-center font-mono text-xs font-[750] ${kind.color}">${escapeHtml(kind.text)}</span>`
}

function codeUrl(path: string) {
    const params = new URLSearchParams()
    const ref = $('#repo')?.dataset.ref
    if (ref) {
        params.set('ref', ref)
    }
    params.set('path', path)
    return `/${currentRepo()}?${params.toString()}`
}

function findGroups(q: string): Group[] {
    const branch = $('[data-branch]')?.dataset.branch ?? $('#repo')?.dataset.ref ?? 'this branch'
    const path = $('#file-viewer')?.dataset.path ?? ''
    const symbols = $$<HTMLAnchorElement>('[data-symbol]')
        .filter((el) => q && el.dataset.symbol?.toLowerCase().includes(q.toLowerCase()))
        .slice(0, 5)
    return [
        {
            title: `Files on ${branch}`,
            items: rank(paths?.list ?? [], q, 30).map((file) => ({
                icon: fileIcon(file),
                label: `<span title="${escapeHtml(file)}">${escapeHtml(file)}</span>`,
                href: codeUrl(file),
            })),
        },
        {
            title: 'Symbols',
            items: symbols.map((el) => ({
                icon:
                    el.dataset.kind === 'type'
                        ? '<span class="font-mono text-teal">T</span>'
                        : '<span class="font-mono text-purple">ƒ</span>',
                label: `<span class="font-mono font-normal">${escapeHtml(el.dataset.symbol ?? '')}</span>`,
                end: escapeHtml(path),
                run: () => {
                    el.click()
                },
            })),
        },
    ]
}

function lineGroups(q: string): Group[] {
    const line = Number(q)
    const last = $$('.source-line').length
    const ok = line >= 1 && line <= last
    return [
        {
            title: ok ? 'Line' : `Type a line from 1 to ${last}`,
            items: ok
                ? [
                      {
                          icon: iconSvg('arrow-right', 16, 'text-muted-foreground'),
                          label: `Go to line ${line}`,
                          run: () => {
                              goToLine(line)
                          },
                      },
                  ]
                : [],
        },
    ]
}

function render() {
    const results = $('#palette-results')
    if (!results) {
        return
    }
    const q = query()
    const groups = (
        mode === 'jump' ? jumpGroups(q) : mode === 'find' ? findGroups(q) : lineGroups(q)
    ).filter((group) => group.items.length > 0 || mode === 'line')
    items = groups.flatMap((group) => group.items)
    active = Math.min(active, Math.max(0, items.length - 1))

    let index = 0
    const html = groups.map((group) => {
        const rows = group.items.map((item) => {
            const i = index++
            const tag = item.href ? 'a' : 'button'
            return `<${tag} ${item.href ? `href="${escapeHtml(item.href)}"` : 'type="button"'} role="option" id="option-${i}" data-index="${i}" tabindex="-1" class="flex h-[46px] w-full items-center gap-2.5 rounded-md px-[11px] text-left text-sm leading-5 font-[520] aria-selected:bg-accent">
                ${item.icon}<span class="min-w-0 flex-1 truncate">${item.label}</span>
                <span class="flex shrink-0 items-center text-[13px] font-normal text-muted-foreground">${item.end ?? ''}<span class="enter ml-2 hidden text-primary">${item.end ? '' : iconSvg('corner-down-left', 16)}</span></span>
            </${tag}>`
        })
        return `<div role="group"><div class="flex h-[34px] items-center px-3 text-[13px] font-[560] text-muted-foreground">${escapeHtml(group.title)}</div>${rows.join('')}</div>`
    })
    const loading = mode === 'find' ? !paths : mode === 'jump' ? repos.length === 0 : false
    results.innerHTML =
        html.join('') ||
        `<p class="py-8 text-center text-sm text-muted-foreground">${failed ? 'Could not load this list' : loading ? 'Loading…' : 'Nothing found'}</p>`
    select(active)
}

function select(index: number) {
    active = index
    for (const row of $$('#palette-results [role=option]')) {
        const selected = row.dataset.index === String(index)
        row.setAttribute('aria-selected', String(selected))
        $('.enter', row)?.classList.toggle('hidden', !selected)
        if (selected) {
            row.scrollIntoView({ block: 'nearest' })
        }
    }
    $('#palette-input')?.setAttribute('aria-activedescendant', `option-${index}`)
}

let searchTimer: ReturnType<typeof setTimeout> | undefined

function searchGitHub() {
    clearTimeout(searchTimer)
    const q = query()
    if (mode !== 'jump' || q.length < 2) {
        return
    }
    searchTimer = setTimeout(() => {
        // In `owner/name` only the name is searched, so `owner/` narrows it down.
        const [owner, name] = q.split('/')
        const terms = name === undefined ? q : `${name} user:${owner}`
        load<Repo[]>(`/_/repos?q=${encodeURIComponent(terms)}`)
            .then((found) => {
                if (query() === q) {
                    remote = { q, repos: found }
                    render()
                }
            })
            .catch(() => {})
    }, 250)
}

export function openPalette(next: Mode) {
    const dialog = palette()
    const input = $<HTMLInputElement>('#palette-input')
    if (!dialog || !input || (next !== 'jump' && !currentRepo())) {
        return
    }
    mode = next
    active = 0
    failed = false
    openWhenLoaded = false
    input.value = ''
    input.placeholder = placeholders[mode]
    input.setAttribute('aria-label', placeholders[mode])
    const action = $('#palette-action')
    if (action) {
        action.textContent = { jump: 'Open', find: 'Open file', line: 'Go' }[mode]
    }
    if (!dialog.open) {
        dialog.showModal()
    }
    input.focus()

    const loaded = () => {
        render()
        if (openWhenLoaded && dialog.open) {
            run(active)
        }
    }
    const fail = () => {
        failed = true
        render()
    }
    if (mode === 'jump' && repos.length === 0) {
        load<Repo[]>('/_/repos')
            .then((list) => {
                repos = list
                loaded()
            })
            .catch(fail)
    }
    if (mode === 'find') {
        const ref = $('#repo')?.dataset.ref
        const key = `${currentRepo()}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`
        if (paths?.key !== key) {
            paths = undefined
            load<string[]>(`/_/paths/${key}`)
                .then((list) => {
                    paths = { key, list }
                    loaded()
                })
                .catch(fail)
        }
    }
    render()
}

function run(index: number, event?: MouseEvent) {
    const item = items[index]
    if (!item) {
        return
    }
    if (item.run) {
        palette()?.close()
        item.run()
    } else if (!event && item.href) {
        location.href = item.href
    }
}

export function setUpPalette() {
    const inside = (event: Event) => (event.target as Element).closest('#palette') !== null
    const rowOf = (event: Event) =>
        (event.target as Element).closest<HTMLElement>('#palette [data-index]')

    document.addEventListener('input', (event) => {
        if (inside(event)) {
            active = 0
            render()
            searchGitHub()
        }
    })
    document.addEventListener('keydown', (event) => {
        if (!inside(event)) {
            return
        }
        const move = { ArrowDown: 1, ArrowUp: -1 }[event.key]
        if (move && items.length > 0) {
            event.preventDefault()
            select((active + move + items.length) % items.length)
        } else if (event.key === 'Enter' && event.target === $('#palette-input')) {
            event.preventDefault()
            openWhenLoaded = items.length === 0
            run(active)
        }
    })
    document.addEventListener('mousemove', (event) => {
        const row = rowOf(event)
        if (row && Number(row.dataset.index) !== active) {
            select(Number(row.dataset.index))
        }
    })
    document.addEventListener('click', (event) => {
        const row = rowOf(event)
        if (row) {
            run(Number(row.dataset.index), event)
        }
    })
}
