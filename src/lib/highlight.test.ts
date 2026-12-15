import { describe, expect, it } from 'bun:test'
import { highlightLines, languageOf, markRanges } from './highlight'
import { symbolsOf } from './symbols'

const text = (lines: { text: string }[][]) =>
    lines.map((line) => line.map((token) => token.text).join('')).join('\n')

describe('highlightLines', () => {
    it('keeps the code as it was, including entities and empty lines', () => {
        const code = 'const a = "<b>" && `x\n\n${1}`\n'
        expect(text(highlightLines(code, 'typescript'))).toBe(code)
        expect(text(highlightLines(code, undefined))).toBe(code)
    })

    it('carries a color over several lines', () => {
        const [first, second] = highlightLines('/* one\ntwo */', 'typescript')
        expect(first?.[0]?.cls).toBe('tk-c')
        expect(second?.[0]?.cls).toBe('tk-c')
    })
})

describe('languageOf', () => {
    it('knows extensions, aliases and names', () => {
        expect(languageOf('src/a.tsx')).toBe('tsx')
        expect(languageOf('mise.toml')).toBe('ini')
        expect(languageOf('Dockerfile')).toBe('dockerfile')
        expect(languageOf('LICENSE')).toBeUndefined()
    })
})

describe('markRanges', () => {
    it('cuts tokens where a range starts and ends', () => {
        expect(markRanges([{ text: 'const', cls: 'tk-k' }, { text: ' foo' }], [[3, 7]])).toEqual([
            { text: 'con', cls: 'tk-k', marked: false },
            { text: 'st', cls: 'tk-k', marked: true },
            { text: ' f', cls: undefined, marked: true },
            { text: 'oo', cls: undefined, marked: false },
        ])
    })
})

describe('symbolsOf', () => {
    it('finds the declarations of a file', () => {
        const code =
            'export type A = {}\nconst x = 1\nexport async function go() {}\nconst f = (a) => a'
        expect(symbolsOf('a.ts', code)).toEqual([
            { name: 'A', kind: 'type', line: 1 },
            { name: 'go', kind: 'function', line: 3 },
            { name: 'f', kind: 'function', line: 4 },
        ])
        expect(symbolsOf('a.md', code)).toEqual([])
    })
})
