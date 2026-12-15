import { describe, expect, it } from 'bun:test'
import { headingsOf, rewriteHtml } from './html'

const source = { owner: 'o', repo: 'r', ref: 'dev', path: 'docs/guide.md' }

describe('rewriteHtml', () => {
    it('keeps links to GitHub threads and files inside GitRapid', () => {
        expect(rewriteHtml('<a href="https://github.com/a/b/pull/12">x</a>')).toBe(
            '<a href="/a/b/pull/12">x</a>',
        )
        expect(rewriteHtml('<a href="https://github.com/a/b/blob/main/x.ts#L4">x</a>')).toBe(
            '<a href="/a/b/blob/main/x.ts#L4">x</a>',
        )
    })

    it('opens everything else in a new tab', () => {
        expect(rewriteHtml('<a href="https://hono.dev/?a=1&amp;b=2" rel="nofollow">x</a>')).toBe(
            '<a href="https://hono.dev/?a=1&amp;b=2" target="_blank" rel="nofollow">x</a>',
        )
        expect(rewriteHtml('<a href="https://github.com/a/b/wiki">x</a>')).toContain('_blank')
    })

    it('resolves relative links and images from the file', () => {
        expect(rewriteHtml('<a href="../LICENSE">x</a>', source)).toBe(
            '<a href="/o/r?ref=dev&amp;path=LICENSE">x</a>',
        )
        expect(rewriteHtml('<img src="./img/a.png">', source)).toBe(
            '<img src="/_/raw/o/r?ref=dev&amp;path=docs%2Fimg%2Fa.png">',
        )
    })

    it('points anchors at the ids GitHub writes', () => {
        expect(rewriteHtml('<a class="anchor" href="#setup">x</a>')).toBe(
            '<a class="anchor" href="#user-content-setup">x</a>',
        )
    })
})

describe('headingsOf', () => {
    it('reads the text and id of each heading', () => {
        const html =
            '<h2 class="heading-element" dir="auto">Run <code>it</code> &amp; go</h2><a id="user-content-run" class="anchor" href="#run"></a>'
        expect(headingsOf(html)).toEqual([
            { id: 'user-content-run', level: 2, text: 'Run it & go' },
        ])
    })
})
