import { Marked } from 'marked'

const escapeHtml = (s: string) =>
    s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')

const isSafeUrl = (url: string) =>
    !/^(javascript|data|vbscript):/i.test(url.replace(/[\x00-\x20]/g, ''))

// Raw HTML from GitHub is shown as text, never rendered.
const marked = new Marked({
    gfm: true,
    renderer: {
        html({ text }) {
            return escapeHtml(text)
        },
        link({ href, title, tokens }) {
            const text = this.parser.parseInline(tokens)
            if (!isSafeUrl(href)) {
                return text
            }
            const t = title ? ` title="${escapeHtml(title)}"` : ''
            return `<a href="${escapeHtml(href)}"${t} target="_blank" rel="noopener noreferrer">${text}</a>`
        },
        image({ href, title, text }) {
            if (!isSafeUrl(href)) {
                return escapeHtml(text)
            }
            const t = title ? ` title="${escapeHtml(title)}"` : ''
            return `<img src="${escapeHtml(href)}" alt="${escapeHtml(text)}"${t} loading="lazy">`
        },
    },
})

export function renderMarkdown(content: string) {
    return marked.parse(content.replace(/<!--[\s\S]*?-->/g, ''), {
        async: false,
    })
}
