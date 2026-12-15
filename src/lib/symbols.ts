export type Symbol = { name: string; kind: 'type' | 'function'; line: number }

type Rule = [kind: Symbol['kind'], pattern: RegExp]

const js: Rule[] = [
    ['function', /^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\*?\s+([\w$]+)/],
    ['type', /^(?:export\s+)?(?:declare\s+)?(?:type|interface|enum|const enum)\s+([\w$]+)/],
    ['type', /^(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([\w$]+)/],
    [
        'function',
        /^(?:export\s+)?const\s+([\w$]+)(?::[^=]+)?\s*=\s*(?:async\s*)?(?:function\b|(?:<[^>]*>)?\(|[\w$]+\s*=>)/,
    ],
]
const python: Rule[] = [
    ['function', /^\s{0,4}(?:async\s+)?def\s+(\w+)/],
    ['type', /^class\s+(\w+)/],
]
const go: Rule[] = [
    ['function', /^func\s+(?:\([^)]*\)\s*)?(\w+)/],
    ['type', /^type\s+(\w+)/],
]
const rust: Rule[] = [
    ['function', /^\s{0,4}(?:pub(?:\([^)]*\))?\s+)?(?:async\s+|const\s+|unsafe\s+)*fn\s+(\w+)/],
    ['type', /^(?:pub(?:\([^)]*\))?\s+)?(?:struct|enum|trait|type|union)\s+(\w+)/],
]
const odin: Rule[] = [
    ['function', /^(\w+)\s*::\s*(?:#force_inline\s+)?proc\b/],
    ['type', /^(\w+)\s*::\s*(?:distinct|struct|enum|union|bit_set)\b/],
]
const ruby: Rule[] = [
    ['function', /^\s*def\s+([\w.?!]+)/],
    ['type', /^\s*(?:class|module)\s+([\w:]+)/],
]
const cFamily: Rule[] = [
    [
        'type',
        /^\s*(?:(?:public|private|protected|internal|static|final|abstract|sealed|data|open|partial|typedef|export)\s+)*(?:class|interface|struct|enum|record|object|trait|protocol|extension)\s+(\w+)/,
    ],
    ['function', /^\s*(?:[\w@]+\s+)*(?:fun|func)\s+(\w+)/],
    [
        'function',
        /^(?:\s{4}|\t)?(?!return|else|new|throw|case)(?:[\w<>[\],.*&:]+\s+)+[*&]?(\w+)\s*\([^;]*$/,
    ],
]
const shell: Rule[] = [['function', /^(?:function\s+)?([\w-]+)\s*\(\)/]]
const sql: Rule[] = [
    ['type', /^create\s+(?:table|view|type)\s+(?:if\s+not\s+exists\s+)?([\w."]+)/i],
    ['function', /^create\s+(?:or\s+replace\s+)?function\s+([\w."]+)/i],
]

const rules: Record<string, Rule[]> = {
    ...Object.fromEntries(
        ['ts', 'tsx', 'js', 'jsx', 'mts', 'cts', 'mjs', 'cjs'].map((ext) => [ext, js]),
    ),
    ...Object.fromEntries(
        ['c', 'h', 'cc', 'cpp', 'hpp', 'java', 'kt', 'cs', 'swift', 'scala'].map((ext) => [
            ext,
            cFamily,
        ]),
    ),
    py: python,
    go,
    rs: rust,
    odin,
    rb: ruby,
    sh: shell,
    bash: shell,
    sql,
}

/** Top-level declarations, found line by line with patterns instead of a parser. */
export function symbolsOf(path: string, code: string): Symbol[] {
    const list = rules[path.slice(path.lastIndexOf('.') + 1).toLowerCase()]
    if (!list) {
        return []
    }
    const found: Symbol[] = []
    for (const [i, text] of code.split('\n').entries()) {
        for (const [kind, pattern] of list) {
            const name = text.length < 400 ? pattern.exec(text)?.[1] : undefined
            if (name) {
                found.push({ name, kind, line: i + 1 })
                break
            }
        }
    }
    return found
}
