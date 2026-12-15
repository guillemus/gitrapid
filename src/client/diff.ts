import { $, $$, isWide } from './dom'

// The scroll that follows picking a file passes over others, so ignore it for a moment.
let pickedAt = 0
let thread = -1

const patches = () => $$('.patch')
const current = () => patches().findIndex((patch) => patch.dataset.active)

function setActive(patch: HTMLElement) {
    if (patch.dataset.active) {
        return
    }
    for (const other of patches()) {
        delete other.dataset.active
    }
    patch.dataset.active = 'true'

    for (const link of $$('[data-file]')) {
        if (link.dataset.file === patch.dataset.path) {
            if (link.firstElementChild) {
                $('#file-icon')?.replaceChildren(link.firstElementChild.cloneNode(true))
            }
            link.setAttribute('aria-current', 'true')
            link.scrollIntoView({ block: 'nearest' })
        } else {
            link.removeAttribute('aria-current')
        }
    }
    const name = $('#file-name')
    const index = $('#file-index')
    const select = $<HTMLSelectElement>('#file-select')
    if (name && index && select) {
        name.textContent = patch.dataset.path ?? ''
        index.textContent = String(patches().indexOf(patch) + 1)
        select.value = patch.id
    }
}

export function openPatch(patch: HTMLElement) {
    pickedAt = Date.now()
    setActive(patch)
    history.replaceState(null, '', `${location.pathname}${location.search}#${patch.id}`)
    if (isWide()) {
        patch.scrollIntoView()
    } else {
        window.scrollTo(0, 0)
    }
}

export const openPatchById = (id: string) => {
    const patch = document.getElementById(id)
    if (patch) {
        openPatch(patch)
    }
}

export function stepPatch(step: number) {
    const patch = patches()[current() + step]
    if (patch) {
        openPatch(patch)
    }
}

export function stepThread(step: number) {
    const threads = $$('.thread-row')
    thread = (thread + step + threads.length) % threads.length
    const row = threads[thread]
    const patch = row?.closest<HTMLDetailsElement>('.patch')
    if (row && patch) {
        pickedAt = Date.now()
        patch.open = true
        patch.dataset.threads = 'true'
        setActive(patch)
        row.scrollIntoView({ block: row.offsetHeight > innerHeight / 2 ? 'start' : 'center' })
    }
}

export function runDiffAction(action: string) {
    if (action === 'wrap') {
        $('.patches')?.toggleAttribute('data-wrap')
        return
    }
    const all = patches() as HTMLDetailsElement[]
    if (action === 'threads') {
        const show = !all.some((patch) => patch.hasAttribute('data-threads'))
        for (const patch of all) {
            patch.toggleAttribute('data-threads', show)
        }
    } else {
        const open = !all.some((patch) => patch.open)
        for (const patch of all) {
            patch.open = open
        }
    }
}

export function toggleSplit() {
    const link = $<HTMLAnchorElement>('[data-view]:not([aria-current])')
    if (link) {
        const patch = patches()[current()]
        location.href = link.href + (patch && current() > 0 ? `#${patch.id}` : '')
    }
}

export function setUpDiff() {
    if (!$('[data-diff-list]')) {
        return
    }
    const target = document.getElementById(location.hash.slice(1))
    if (target?.classList.contains('patch')) {
        openPatch(target)
    }
    $('#file-select')?.addEventListener('change', (event) => {
        openPatchById((event.target as HTMLSelectElement).value)
    })
    let queued = false
    addEventListener(
        'scroll',
        () => {
            if (queued || !isWide() || Date.now() - pickedAt < 700) {
                return
            }
            queued = true
            requestAnimationFrame(() => {
                queued = false
                const patch = patches().find((p) => p.getBoundingClientRect().bottom > 120)
                if (patch) {
                    setActive(patch)
                }
            })
        },
        { passive: true },
    )
}
