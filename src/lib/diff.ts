import { diffWords } from 'diff'

export type DiffSegment = {
    text: string
    changed: boolean
}

export type DiffLine = {
    type: 'add' | 'remove' | 'context' | 'header'
    content: string
    oldLineNumber?: number
    newLineNumber?: number
    segments?: DiffSegment[]
}

export function parseDiff(patch: string): DiffLine[] {
    const lines = patch.split('\n')
    const result: DiffLine[] = []
    let oldLine = 0
    let newLine = 0

    for (const line of lines) {
        if (line.startsWith('@@')) {
            const match = line.match(/@@ -(\d+),?\d* \+(\d+),?\d* @@/)
            if (match && match[1] && match[2]) {
                oldLine = parseInt(match[1], 10)
                newLine = parseInt(match[2], 10)
            }
            result.push({ type: 'header', content: line })
        } else if (line.startsWith('+')) {
            result.push({
                type: 'add',
                content: line.slice(1),
                newLineNumber: newLine++,
            })
        } else if (line.startsWith('-')) {
            result.push({
                type: 'remove',
                content: line.slice(1),
                oldLineNumber: oldLine++,
            })
        } else if (line.startsWith(' ')) {
            result.push({
                type: 'context',
                content: line.slice(1),
                oldLineNumber: oldLine++,
                newLineNumber: newLine++,
            })
        }
    }

    return result
}

export function computeInlineHighlights(lines: DiffLine[]): DiffLine[] {
    const result: DiffLine[] = []
    let i = 0

    while (i < lines.length) {
        const current = lines[i]
        if (!current) {
            i++
            continue
        }

        const next = lines[i + 1]

        // Look for remove followed by add (a modification)
        if (current.type === 'remove' && next && next.type === 'add') {
            const oldLine = current
            const newLine = next

            const changes = diffWords(oldLine.content, newLine.content)

            const oldSegments: DiffSegment[] = []
            const newSegments: DiffSegment[] = []

            for (const part of changes) {
                if (part.removed) {
                    oldSegments.push({ text: part.value, changed: true })
                } else if (part.added) {
                    newSegments.push({ text: part.value, changed: true })
                } else {
                    oldSegments.push({ text: part.value, changed: false })
                    newSegments.push({ text: part.value, changed: false })
                }
            }

            result.push({ ...oldLine, segments: oldSegments })
            result.push({ ...newLine, segments: newSegments })
            i += 2
            continue
        }

        result.push(current)
        i++
    }

    return result
}

export type Hunk = {
    range: string
    section: string
    oldStart: number
    newStart: number
    lines: DiffLine[]
}

export function parseHunks(patch: string): Hunk[] {
    const hunks: Hunk[] = []
    for (const line of computeInlineHighlights(parseDiff(patch))) {
        if (line.type === 'header') {
            const [, range = line.content, section = ''] =
                /^(@@ .*? @@) ?(.*)$/.exec(line.content) ?? []
            const [, oldStart, newStart] = /-(\d+)\S* \+(\d+)/.exec(range) ?? []
            hunks.push({
                range,
                section,
                oldStart: Number(oldStart ?? 0),
                newStart: Number(newStart ?? 0),
                lines: [],
            })
        } else {
            hunks.at(-1)?.lines.push(line)
        }
    }
    return hunks
}

export type SplitRow = { left: DiffLine | null; right: DiffLine | null }

/** Puts each run of removed lines next to the added lines that replace it. */
export function splitRows(lines: DiffLine[]): SplitRow[] {
    const rows: SplitRow[] = []
    let removed: DiffLine[] = []
    let added: DiffLine[] = []
    const flush = () => {
        for (let i = 0; i < Math.max(removed.length, added.length); i++) {
            rows.push({ left: removed[i] ?? null, right: added[i] ?? null })
        }
        removed = []
        added = []
    }

    for (const line of lines) {
        if (line.type === 'remove') {
            if (added.length > 0) {
                flush()
            }
            removed.push(line)
        } else if (line.type === 'add') {
            added.push(line)
        } else {
            flush()
            rows.push({ left: line, right: line })
        }
    }
    flush()
    return rows
}

/** The columns that changed in a line, or none when most of the line did. */
export function changedRanges(line: DiffLine): [number, number][] {
    const segments = line.segments ?? []
    const changed = segments.filter((s) => s.changed).reduce((sum, s) => sum + s.text.length, 0)
    if (changed > line.content.length / 2) {
        return []
    }
    const ranges: [number, number][] = []
    let column = 0
    for (const { text, changed } of segments) {
        if (changed) {
            ranges.push([column, column + text.length])
        }
        column += text.length
    }
    return ranges
}
