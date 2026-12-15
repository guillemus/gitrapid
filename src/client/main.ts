import { iconSvg } from '../lib/icons'
import { openPatchById, runDiffAction, setUpDiff, stepPatch, stepThread, toggleSplit } from './diff'
import { $, $$, firstVisible, isVisible } from './dom'
import { clickLine, showSelection } from './lines'
import { openPalette, setUpPalette } from './palette'

const root = document.documentElement

// Files open in place with `pushState` (see `openEntry` in views/code.tsx), so going back needs
// the page again. Moving between hashes of the same page doesn't.
addEventListener('popstate', () => {
    if (root.dataset.url !== location.pathname + location.search) {
        location.reload()
    }
})

addEventListener('hashchange', () => {
    showSelection(false)
})

function togglePanel(panel: 'side' | 'outline') {
    if (root.toggleAttribute(`data-${panel}`)) {
        root.dataset[panel] = 'closed'
        localStorage.setItem(panel, 'closed')
    } else {
        localStorage.removeItem(panel)
    }
}

function showTheme() {
    const theme = root.dataset.theme ?? 'system'
    for (const button of $$('[data-theme-choice]')) {
        button.setAttribute('aria-checked', String(button.dataset.themeChoice === theme))
    }
}

function setTheme(theme: string) {
    if (theme === 'system') {
        delete root.dataset.theme
        localStorage.removeItem('theme')
    } else {
        root.dataset.theme = theme
        localStorage.setItem('theme', theme)
    }
    showTheme()
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', showTheme)
} else {
    showTheme()
}

async function fetchText(url: string) {
    const res = await fetch(url)
    if (!res.ok) {
        throw new Error(`Could not copy: ${res.status}`)
    }
    return new Blob([await res.text()], { type: 'text/plain' })
}

async function copy(button: HTMLElement) {
    const { copy, copyUrl } = button.dataset
    if (copyUrl) {
        // Safari only lets a click write to the clipboard right away, so hand it the promise.
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': fetchText(copyUrl) })])
    } else {
        await navigator.clipboard.writeText(copy ?? location.href)
    }

    const icon = $('svg', button)
    if (icon && !button.dataset.copied) {
        button.dataset.copied = 'true'
        const before = icon.outerHTML
        icon.outerHTML = iconSvg('check', icon.clientWidth, 'text-green')
        setTimeout(() => {
            const check = $('svg', button)
            if (check) {
                check.outerHTML = before
            }
            delete button.dataset.copied
        }, 1200)
    }
}

const openMenus = () => $$<HTMLDetailsElement>('[data-menu][open]')

const cursorRows = () => {
    const list = firstVisible('[data-cursor-list]')
    return list ? $$('.cursor-row', list) : []
}

function moveCursor(to: HTMLElement) {
    for (const row of cursorRows()) {
        if (row !== to) {
            delete row.dataset.cursor
        }
    }
    to.dataset.cursor = 'true'
}

/** J and K move through the list, the issue or pull request next to this one, or the files. */
function step(by: number) {
    if ($('[data-diff-list]')) {
        stepPatch(by)
        return
    }
    const rows = cursorRows()
    if (rows.length > 0) {
        const index = rows.findIndex((row) => row.dataset.cursor)
        const row = rows[Math.max(0, Math.min(rows.length - 1, index + by))]
        if (row) {
            moveCursor(row)
            row.focus({ preventScroll: true })
            row.scrollIntoView({ block: 'nearest' })
        }
        return
    }
    const links = $$<HTMLAnchorElement>('#queue nav a')
    const index = links.findIndex((link) => link.hasAttribute('aria-current'))
    links[index + by]?.click()
}

function runAction(action: string) {
    if (action === 'jump' || action === 'find') {
        openPalette(action)
    } else if (action === 'shortcuts') {
        $<HTMLDialogElement>('#shortcuts')?.showModal()
    } else if (action === 'reload') {
        location.reload()
    }
}

document.addEventListener('click', (event) => {
    const target = event.target as Element
    const find = (selector: string) => target.closest<HTMLElement>(selector)

    for (const menu of openMenus()) {
        const inside = menu.contains(target)
        const picked =
            inside && find('[data-menu] a, [data-menu] button:not([role=tab], [role=radio])')
        if (!inside || (picked && !picked.closest('summary'))) {
            menu.open = false
        }
    }

    const dialog = target instanceof HTMLDialogElement ? target : null
    dialog?.close()

    const action = find('[data-action]')?.dataset.action
    if (action) {
        runAction(action)
    }

    const copyButton = find('[data-copy], [data-copy-url], [data-copy-link]')
    if (copyButton) {
        event.preventDefault()
        void copy(copyButton)
    }
    const themeChoice = find('[data-theme-choice]')?.dataset.themeChoice
    if (themeChoice) {
        setTheme(themeChoice)
    }
    if (find('[data-toggle-side]')) {
        togglePanel('side')
    }
    if (find('[data-toggle-outline]')) {
        togglePanel('outline')
    }

    const stepButton = find('[data-step]')
    if (stepButton) {
        step(Number(stepButton.dataset.step))
    }

    const line = find('a[data-line]')
    if (line) {
        event.preventDefault()
        clickLine(Number(line.dataset.line), event.shiftKey)
    }

    const file = find('a[data-file]')
    if (file instanceof HTMLAnchorElement) {
        event.preventDefault()
        openPatchById(file.hash.slice(1))
    }
    const threadToggle = find('[data-toggle-threads]')
    if (threadToggle) {
        event.preventDefault()
        const patch = threadToggle.closest<HTMLDetailsElement>('.patch')
        patch?.toggleAttribute('data-threads')
        if (patch) {
            patch.open = true
        }
    }
    const nextThread = find('[data-next-thread]')
    if (nextThread) {
        stepThread(Number(nextThread.dataset.nextThread))
    }
    const diffAction = find('[data-diff-action]')?.dataset.diffAction
    if (diffAction) {
        runDiffAction(diffAction)
    }
})

// `toggle` doesn't bubble, so catch it on the way down.
document.addEventListener(
    'toggle',
    (event) => {
        const menu = event.target as HTMLDetailsElement
        if (menu.matches('[data-menu][open]')) {
            $('[data-autofocus]', menu)?.focus()
        }
    },
    true,
)

document.addEventListener('focusin', (event) => {
    const row = (event.target as Element).closest<HTMLElement>('[data-cursor-list] .cursor-row')
    if (row) {
        moveCursor(row)
    }
})

function moveInMenu(menu: HTMLElement, by: number) {
    const options = $$('a[href], button:not([role=tab])', menu).filter(
        (el) => isVisible(el) && !el.closest('summary'),
    )
    const index = options.indexOf(document.activeElement as HTMLElement)
    const next = index === -1 ? (by > 0 ? 0 : options.length - 1) : index + by
    options[(next + options.length) % options.length]?.focus()
}

const repoPath = () => {
    const repo = $('#repo')?.dataset.repo
    if (repo) {
        return `/${repo}`
    }
    const row = $<HTMLAnchorElement>('[data-cursor-list] .cursor-row[data-cursor]')
    return row?.pathname
}

let goPressedAt = 0

document.addEventListener('keydown', (event) => {
    const { key } = event
    if ((event.metaKey || event.ctrlKey) && key.toLowerCase() === 'k') {
        event.preventDefault()
        openPalette('jump')
        return
    }

    const menu = openMenus().at(-1)
    if (menu) {
        const by = { ArrowDown: 1, ArrowUp: -1 }[key]
        if (by) {
            event.preventDefault()
            moveInMenu(menu, by)
        } else if (key === 'Escape') {
            menu.open = false
            $('summary', menu)?.focus()
        }
    }

    const typing = (event.target as Element).closest('input, textarea, select, [contenteditable]')
    if (event.metaKey || event.ctrlKey || event.altKey || $('dialog[open]')) {
        return
    }
    if (typing) {
        if (key === 'Escape') {
            ;(typing as HTMLElement).blur()
        }
        return
    }

    const base = repoPath()
    if (Date.now() - goPressedAt < 1000) {
        goPressedAt = 0
        const path = { c: '', i: '/issues', p: '/pulls' }[key]
        if (path !== undefined && base) {
            event.preventDefault()
            location.href = base + path
            return
        }
    }

    const keys: Record<string, () => void> = {
        g: () => (goPressedAt = Date.now()),
        j: () => {
            step(1)
        },
        k: () => {
            step(-1)
        },
        Enter: () => {
            if (document.activeElement === document.body) {
                cursorRows()
                    .find((row) => row.dataset.cursor)
                    ?.click()
            }
        },
        t: () => {
            openPalette('find')
        },
        l: () => {
            if ($('#source')) {
                openPalette('line')
            }
        },
        b: () => {
            const picker = firstVisible('.ref-picker') as HTMLDetailsElement | undefined
            if (picker) {
                picker.open = true
            }
        },
        c: () => $('#copy-path')?.click(),
        s: toggleSplit,
        '/': () => firstVisible('[data-search]')?.focus(),
        '?': () => {
            runAction('shortcuts')
        },
    }
    const run = keys[key]
    if (run) {
        if (key !== 'Enter') {
            event.preventDefault()
        }
        run()
    }
})

/** Marks the section being read in "On this page". */
function followHeadings() {
    const links = () => $$<HTMLAnchorElement>('#page-outline a')
    if (links().length === 0) {
        return
    }
    const current = links().findLast((link) => {
        const heading = document.getElementById(decodeURIComponent(link.hash.slice(1)))
        return heading && heading.getBoundingClientRect().top < 180
    })
    for (const link of links()) {
        if (link === (current ?? links()[0])) {
            link.setAttribute('aria-current', 'true')
        } else {
            link.removeAttribute('aria-current')
        }
    }
}

addEventListener('scroll', () => requestAnimationFrame(followHeadings), { passive: true })

setUpPalette()

function start() {
    setUpDiff()
    showSelection(true)
    $('#tree [aria-current]')?.scrollIntoView({ block: 'nearest' })
    $('#queue [aria-current=page]')?.scrollIntoView({ block: 'nearest' })
}

if (document.readyState === 'loading') {
    addEventListener('DOMContentLoaded', start)
} else {
    start()
}
