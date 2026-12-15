import type { IconName } from './icons'

// How a file looks in lists: two letters in a color, or an icon.
export type FileKind = { color: string } & ({ text: string } | { icon: IconName })

const text = (color: string, value: string): FileKind => ({ color, text: value })

const images = 'png jpg jpeg gif webp avif svg ico bmp'.split(' ')
const kinds: Record<string, FileKind> = {
    ts: text('text-primary', 'TS'),
    mts: text('text-primary', 'TS'),
    cts: text('text-primary', 'TS'),
    tsx: text('text-teal', 'Tx'),
    js: text('text-amber', 'JS'),
    mjs: text('text-amber', 'JS'),
    cjs: text('text-amber', 'JS'),
    jsx: text('text-amber', 'Jx'),
    css: text('text-purple', '#'),
    scss: text('text-purple', '#'),
    html: text('text-red', '<>'),
    json: text('text-amber', '{}'),
    jsonc: text('text-amber', '{}'),
    toml: text('text-red', '≡'),
    yaml: text('text-red', '≡'),
    yml: text('text-red', '≡'),
    py: text('text-primary', 'Py'),
    go: text('text-teal', 'Go'),
    rs: text('text-amber', 'Rs'),
    rb: text('text-red', 'Rb'),
    java: text('text-red', 'Jv'),
    kt: text('text-purple', 'Kt'),
    swift: text('text-amber', 'Sw'),
    c: text('text-primary', 'C'),
    h: text('text-purple', 'H'),
    cpp: text('text-primary', 'C+'),
    cs: text('text-green', 'C#'),
    php: text('text-purple', 'Ph'),
    odin: text('text-primary', 'Od'),
    zig: text('text-amber', 'Zg'),
    sh: text('text-green', '$'),
    bash: text('text-green', '$'),
    fish: text('text-green', '$'),
    nu: text('text-green', '$'),
    sql: text('text-teal', 'Sq'),
    vue: text('text-green', 'Vu'),
    svelte: text('text-red', 'Sv'),
    md: { color: 'text-primary', icon: 'book-open' },
    mdx: { color: 'text-primary', icon: 'book-open' },
    ...Object.fromEntries(
        images.map((ext) => [ext, { color: 'text-muted-foreground', icon: 'image' } as const]),
    ),
}

const extension = (path: string) => /\.([^./]+)$/.exec(path)?.[1]?.toLowerCase() ?? ''

export const fileKind = (path: string): FileKind =>
    kinds[extension(path)] ?? { color: 'text-muted-foreground', icon: 'file' }

export const isImage = (path: string) => images.includes(extension(path))

export const isMarkdown = (path: string) => /\.(md|mdx|markdown)$/i.test(path)
