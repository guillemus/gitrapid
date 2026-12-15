import type { Context } from 'hono'
import type { Child } from 'hono/jsx'
import { jsxRenderer } from 'hono/jsx-renderer'
import { Link, Script, ViteClient } from 'vite-ssr-components/hono'
import { SlotContext, toHtml } from './views/ui'

declare module 'hono' {
    interface ContextRenderer {
        (
            content: string | Promise<string>,
            props?: { title?: string },
        ): Response | Promise<Response>
    }
}

// Prefetch same-origin pages on hover so navigation feels instant.
const speculationRules = JSON.stringify({
    prefetch: [
        {
            where: {
                and: [
                    { href_matches: '/*' },
                    { not: { href_matches: '/_/*' } },
                    // Datastar loads these links in place, so a prefetch would be wasted.
                    { not: { selector_matches: '[data-url]' } },
                ],
            },
            eagerness: 'moderate',
        },
    ],
})

// Runs before the first paint, so a closed panel never flashes open and the theme never flips.
const restorePanels = `{
    const { dataset } = document.documentElement;
    const theme = localStorage.getItem('theme');
    if (theme) dataset.theme = theme;
    for (const panel of ['side', 'outline']) {
        if (localStorage.getItem(panel) === 'closed') dataset[panel] = 'closed';
    }
    dataset.url = location.pathname + location.search;
}`

function Document({ children, title }: { children?: Child; title?: string }) {
    return (
        <html lang="en">
            <head>
                <meta charset="utf-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1" />
                <title>{title ? `${title} · GitRapid` : 'GitRapid'}</title>
                <link rel="icon" href="/favicon.png" type="image/png" />
                <ViteClient />
                <Link href="/src/style.css" rel="stylesheet" />
                <script dangerouslySetInnerHTML={{ __html: restorePanels }} />
                {/* `async` runs these while the page is still streaming in. */}
                <script type="module" src="/datastar.js" async />
                <Script src="/src/client/main.ts" async />
                <script
                    type="speculationrules"
                    dangerouslySetInnerHTML={{ __html: speculationRules }}
                />
            </head>
            <body class="min-h-dvh bg-background font-sans text-sm text-foreground antialiased">
                {children}
            </body>
        </html>
    )
}

export const renderer = jsxRenderer(Document)

// Sends the page top to bottom: the shell goes out at once, then each `Await` slot is written in
// document order as soon as it and every slot before it are ready.
export async function streamPage(c: Context, content: Child, title?: string) {
    const slots: Promise<string>[] = []
    const shell = await toHtml(
        <SlotContext.Provider value={slots}>
            <Document title={title}>{content}</Document>
        </SlotContext.Provider>,
    )
    const parts = `<!DOCTYPE html>${shell}`.split(/<!--slot:(\d+)-->/)

    const encoder = new TextEncoder()
    const body = new ReadableStream({
        async start(controller) {
            for (const [i, part] of parts.entries()) {
                const html = i % 2 === 0 ? part : await slots[Number(part)]
                controller.enqueue(encoder.encode(html))
            }
            controller.close()
        },
    })

    return c.body(body, 200, { 'Content-Type': 'text/html; charset=UTF-8' })
}
