import { withQuery } from './format'

type Source = { owner: string; repo: string; ref?: string; path: string }

function resolve(path: string, from: string) {
    const parts = path.startsWith('/') ? [] : from.split('/').slice(0, -1)
    for (const part of path.split('/')) {
        if (part === '..') {
            parts.pop()
        } else if (part && part !== '.') {
            parts.push(part)
        }
    }
    return parts.join('/')
}

const unescape = (s: string) => s.replace(/&amp;/g, '&')
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

function link(href: string, source?: Source) {
    const github =
        /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/(pull|issues|blob|tree)\/([^#?]+)(#.*)?$/.exec(
            href,
        )
    if (github) {
        const [, owner, repo, kind, rest, hash = ''] = github
        return kind === 'blob' || kind === 'tree' || /^\d+(\/files|\/commits)?$/.test(rest ?? '')
            ? `/${owner}/${repo}/${kind}/${rest}${hash}`
            : href
    }
    if (href.startsWith('#')) {
        return href.startsWith('#user-content-') ? href : `#user-content-${href.slice(1)}`
    }
    if (source && !/^[a-z][a-z\d+.-]*:|^\/\//i.test(href)) {
        const [path = '', hash] = href.split('#')
        const target = withQuery(`/${source.owner}/${source.repo}`, {
            ref: source.ref,
            path: resolve(decodeURI(path.replace(/\?.*$/, '')), source.path),
        })
        return target + (hash ? `#user-content-${hash}` : '')
    }
    return href
}

/**
 * Points the links in HTML that GitHub rendered (and sanitized) back at GitRapid, and opens the
 * rest in a new tab. `source` is the file it came from, to resolve relative links and images.
 */
export function rewriteHtml(html: string, source?: Source) {
    return html
        .replace(/<a (?:[^>]*? )?href="[^"]*"[^>]*>/g, (tag) =>
            tag.replace(/ target="[^"]*"/, '').replace(/ href="([^"]*)"/, (_, href: string) => {
                const target = link(unescape(href), source)
                const external = /^https?:/.test(target) ? ' target="_blank"' : ''
                return ` href="${escape(target)}"${external}`
            }),
        )
        .replace(/ (src|srcset)="(?!https?:|data:|\/\/)([^" ]+)"/g, (all, name, src: string) =>
            source
                ? ` ${name}="${escape(
                      withQuery(`/_/raw/${source.owner}/${source.repo}`, {
                          ref: source.ref,
                          path: resolve(decodeURI(unescape(src)), source.path),
                      }),
                  )}"`
                : all,
        )
}

export type Heading = { id: string; text: string; level: number }

export function headingsOf(html: string): Heading[] {
    const pattern = /<h([1-6])[^>]*>([\s\S]*?)<\/h\1><a id="([^"]+)" class="anchor"/g
    return [...html.matchAll(pattern)].map(([, level, text = '', id = '']) => ({
        id,
        level: Number(level),
        text: text
            .replace(/<[^>]+>/g, '')
            .replace(
                /&(amp|lt|gt|quot|#39);/g,
                (e) => ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"' })[e] ?? "'",
            )
            .trim(),
    }))
}
