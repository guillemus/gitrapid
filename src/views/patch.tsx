import type { Child } from 'hono/jsx'
import { changedRanges, splitRows, type DiffLine } from '../lib/diff'
import { domId } from '../lib/format'
import { highlightLines, languageOf, markRanges, type Token } from '../lib/highlight'

export const patchId = (path: string) => domId('diff-', path)

export type TokenLine = DiffLine & { tokens: Token[] }

/** Colors both sides of a hunk on their own, so each one reads as valid code. */
export function withTokens(path: string, lines: DiffLine[], color = true): TokenLine[] {
    const language = color ? languageOf(path) : undefined
    const side = (skip: 'add' | 'remove') => {
        const kept = lines.filter((line) => line.type !== skip)
        const tokens = highlightLines(kept.map((line) => line.content).join('\n'), language)
        return new Map(kept.map((line, i) => [line, tokens[i] ?? []]))
    }
    const before = side('add')
    const after = side('remove')
    return lines.map((line) => ({ ...line, tokens: after.get(line) ?? before.get(line) ?? [] }))
}

function Code({ line }: { line: TokenLine }) {
    return (
        <>
            {markRanges(line.tokens, changedRanges(line)).map(({ text, cls, marked }) =>
                marked ? (
                    <mark class={cls}>{text}</mark>
                ) : cls ? (
                    <span class={cls}>{text}</span>
                ) : (
                    text
                ),
            )}
        </>
    )
}

const signs: Partial<Record<DiffLine['type'], string>> = { add: '+', remove: '−' }

function Half({ line, side }: { line: TokenLine | null; side: 'left' | 'right' }) {
    if (!line) {
        return <div class="patch-line w-1/2 border-border" data-type="none" />
    }
    return (
        <div class="patch-line w-1/2 min-w-0" data-type={line.type}>
            <span class="num">{side === 'left' ? line.oldLineNumber : line.newLineNumber}</span>
            <span class="sign">{signs[line.type]}</span>
            <code class="min-w-0 flex-1 text-xs leading-6 [overflow-wrap:anywhere] whitespace-pre-wrap">
                <Code line={line} />
            </code>
        </div>
    )
}

/** `after` renders what goes under a line, such as its review thread. */
export function PatchLines(props: {
    lines: TokenLine[]
    split?: boolean
    /** One column of numbers, for excerpts. */
    single?: boolean
    after?: (line: DiffLine) => Child
}) {
    if (props.split) {
        return (
            <>
                {splitRows(props.lines).map(({ left, right }) => (
                    <>
                        <div class="flex divide-x divide-border">
                            <Half line={left as TokenLine | null} side="left" />
                            <Half line={right as TokenLine | null} side="right" />
                        </div>
                        {left && props.after?.(left)}
                        {right && right !== left && props.after?.(right)}
                    </>
                ))}
            </>
        )
    }
    return (
        <>
            {props.lines.map((line) => (
                <>
                    <div class="patch-line" data-type={line.type}>
                        {props.single ? (
                            <span class="num">{line.newLineNumber ?? line.oldLineNumber}</span>
                        ) : (
                            <>
                                <span class="num num-old">{line.oldLineNumber}</span>
                                <span class="num num-new">{line.newLineNumber}</span>
                            </>
                        )}
                        <span class="sign">{signs[line.type]}</span>
                        <code class="pr-4 whitespace-pre">
                            <Code line={line} />
                        </code>
                    </div>
                    {props.after?.(line)}
                </>
            ))}
        </>
    )
}
