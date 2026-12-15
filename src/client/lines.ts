import { $$ } from './dom'

let anchor = 0

const parse = () => {
    const [, from, to] = /^#L(\d+)(?:-L(\d+))?$/.exec(location.hash) ?? []
    return from ? { from: Number(from), to: Number(to ?? from) } : null
}

/** Highlights the lines in the URL, like `#L73-L76`. */
export function showSelection(scroll: boolean) {
    const range = parse()
    for (const line of $$('.source-line[data-selected]')) {
        delete line.dataset.selected
    }
    if (!range) {
        return
    }
    anchor = range.from
    for (let i = range.from; i <= range.to; i++) {
        const line = document.getElementById(`L${i}`)
        if (!line) {
            break
        }
        line.dataset.selected = 'true'
    }
    if (scroll) {
        document.getElementById(`L${range.from}`)?.scrollIntoView({ block: 'center' })
    }
}

function setHash(from: number, to: number) {
    const hash = from === to ? `#L${from}` : `#L${Math.min(from, to)}-L${Math.max(from, to)}`
    history.replaceState(null, '', location.pathname + location.search + hash)
}

export function goToLine(line: number) {
    setHash(line, line)
    showSelection(true)
}

export function clickLine(line: number, extend: boolean) {
    const from = extend && anchor ? anchor : line
    setHash(from, line)
    showSelection(false)
    anchor = from
}
