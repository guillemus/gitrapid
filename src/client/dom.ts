// The type parameter names what the selector finds, like the DOM's own `querySelector`.
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
export const $ = <T extends HTMLElement>(selector: string, root: ParentNode = document) =>
    root.querySelector<T>(selector)

export const $$ = <T extends HTMLElement>(selector: string, root: ParentNode = document) => [
    ...root.querySelectorAll<T>(selector),
]

export const isVisible = (el: HTMLElement) => el.offsetParent !== null

export const firstVisible = (selector: string) => $$(selector).find(isVisible)

export const isWide = () => matchMedia('(width >= 56rem)').matches

const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }

export const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => entities[c] ?? c)
