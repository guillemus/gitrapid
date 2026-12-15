import hljs from 'highlight.js/lib/common'
import dockerfile from 'highlight.js/lib/languages/dockerfile'
import elixir from 'highlight.js/lib/languages/elixir'
import haskell from 'highlight.js/lib/languages/haskell'
import nix from 'highlight.js/lib/languages/nix'
import scala from 'highlight.js/lib/languages/scala'

hljs.registerLanguage('dockerfile', dockerfile)
hljs.registerLanguage('elixir', elixir)
hljs.registerLanguage('haskell', haskell)
hljs.registerLanguage('nix', nix)
hljs.registerLanguage('scala', scala)

// `cls` is one of the `tk-*` classes in style.css.
export type Token = { text: string; cls?: string }

const languages: Record<string, string> = {
    mts: 'typescript',
    cts: 'typescript',
    mjs: 'javascript',
    cjs: 'javascript',
    json5: 'json',
    jsonc: 'json',
    toml: 'ini',
    conf: 'ini',
    env: 'ini',
    svelte: 'xml',
    vue: 'xml',
    astro: 'xml',
    fish: 'bash',
    nu: 'bash',
    h: 'cpp',
    hh: 'cpp',
    ex: 'elixir',
    exs: 'elixir',
    hs: 'haskell',
    sbt: 'scala',
    odin: 'go',
    zig: 'rust',
}

// Past this size highlighting costs more CPU time than it's worth.
const MAX_LENGTH = 300_000

export function languageOf(path: string) {
    const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase()
    if (name === 'dockerfile' || name === 'makefile') {
        return name
    }
    const ext = name.slice(name.lastIndexOf('.') + 1)
    const language = languages[ext] ?? ext
    return name.includes('.') && hljs.getLanguage(language) ? language : undefined
}

const classes: Record<string, string> = {
    keyword: 'tk-k',
    tag: '',
    name: 'tk-k',
    section: 'tk-k',
    'selector-tag': 'tk-k',
    'selector-class': 'tk-k',
    'selector-id': 'tk-k',
    'selector-pseudo': 'tk-k',
    literal: 'tk-n',
    number: 'tk-n',
    symbol: 'tk-n',
    bullet: 'tk-n',
    string: 'tk-s',
    regexp: 'tk-s',
    code: 'tk-s',
    subst: '',
    comment: 'tk-c',
    quote: 'tk-c',
    type: 'tk-t',
    built_in: 'tk-t',
    attribute: 'tk-t',
    attr: 'tk-t',
    function_: 'tk-f',
    class_: 'tk-t',
    meta: 'tk-c',
    link: 'tk-s',
}

const entities: Record<string, string> = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#x27;': "'",
}

function tokenClass(scopes: string, language: string) {
    const names = scopes
        .split(' ')
        .map((s) => s.replace(/^(hljs-|language-)/, ''))
        .reverse()
    if (names.includes('attr') && /^(java|type)script$|^[jt]sx$|^ts$|^js$/.test(language)) {
        return ''
    }
    return names.map((name) => classes[name]).find((cls) => cls !== undefined)
}

/** Splits `code` into lines of colored tokens. Unknown languages come back uncolored. */
export function highlightLines(code: string, language: string | undefined): Token[][] {
    if (!language || code.length > MAX_LENGTH) {
        return code.split('\n').map((text) => (text ? [{ text }] : []))
    }

    const html = hljs.highlight(code, { language, ignoreIllegals: true }).value
    const lines: Token[][] = [[]]
    const stack: (string | undefined)[] = []

    for (const [part, scopes] of html.matchAll(/<span class="([^"]*)">|<\/span>|[^<]+/g)) {
        if (scopes !== undefined) {
            const cls = tokenClass(scopes, language)
            stack.push(cls === undefined ? stack.at(-1) : cls)
            continue
        }
        if (part === '</span>') {
            stack.pop()
            continue
        }
        const text = part.replace(/&(amp|lt|gt|quot|#x27);/g, (e) => entities[e] ?? e)
        for (const [i, piece] of text.split('\n').entries()) {
            if (i > 0) {
                lines.push([])
            }
            if (piece) {
                lines.at(-1)?.push({ text: piece, cls: stack.at(-1) || undefined })
            }
        }
    }

    for (const line of lines) {
        for (const [i, token] of line.entries()) {
            // highlight.js calls both `parseInt` and the type `string` a built-in.
            if (token.cls === 'tk-t' && /^[a-z]/.test(token.text) && line[i + 1]?.text[0] === '(') {
                token.cls = 'tk-f'
            }
        }
    }
    return lines
}

/** Cuts tokens at `ranges` (sorted [start, end) columns) and marks the ones inside. */
export function markRanges(tokens: Token[], ranges: [number, number][]) {
    const result: (Token & { marked: boolean })[] = []
    let column = 0
    for (const token of tokens) {
        let rest = token.text
        while (rest) {
            const at = column
            const inside = ranges.find(([start, end]) => at >= start && at < end)
            const next = inside ? inside[1] : ranges.find(([start]) => start > at)?.[0]
            const length = next === undefined ? rest.length : Math.min(rest.length, next - at)
            result.push({ text: rest.slice(0, length), cls: token.cls, marked: !!inside })
            rest = rest.slice(length)
            column += length
        }
    }
    return result
}
