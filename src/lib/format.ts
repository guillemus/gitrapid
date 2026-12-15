export const cx = (...classes: (string | false | null | undefined)[]) =>
    classes.filter(Boolean).join(' ')

export function formatRelativeTime(date: string) {
    const d = new Date(date)
    const diffMinutes = Math.floor((Date.now() - d.getTime()) / 60_000)
    const diffHours = Math.floor(diffMinutes / 60)
    const diffDays = Math.floor(diffHours / 24)

    if (diffDays > 30) {
        const sameYear = d.getFullYear() === new Date().getFullYear()
        return `on ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: sameYear ? undefined : 'numeric' })}`
    }
    if (diffDays >= 14) {
        return `${Math.floor(diffDays / 7)} weeks ago`
    }
    if (diffDays >= 7) {
        return 'last week'
    }
    if (diffDays >= 2) {
        return `${diffDays} days ago`
    }
    if (diffDays === 1) {
        return 'yesterday'
    }
    if (diffHours >= 1) {
        return diffHours === 1 ? '1 hour ago' : `${diffHours} hours ago`
    }
    if (diffMinutes >= 1) {
        return diffMinutes === 1 ? '1 minute ago' : `${diffMinutes} minutes ago`
    }
    return 'just now'
}

export function contrastColor(hex: string) {
    const r = parseInt(hex.substring(0, 2), 16)
    const g = parseInt(hex.substring(2, 4), 16)
    const b = parseInt(hex.substring(4, 6), 16)
    return (r * 299 + g * 587 + b * 114) / 1000 > 155 ? '#000000' : '#ffffff'
}

// Stable DOM id for any string, safe to use in CSS selectors.
export function domId(prefix: string, value: string) {
    return (
        prefix + value.replace(/[^A-Za-z0-9_-]/gu, (ch) => `_${ch.codePointAt(0)?.toString(16)}_`)
    )
}

export function withQuery(path: string, params: Record<string, string | number | undefined>) {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== '') {
            q.set(k, String(v))
        }
    }
    const s = q.toString()
    return s ? `${path}?${s}` : path
}
