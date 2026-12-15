export const cx = (...classes: (string | false | null | undefined)[]) =>
    classes.filter(Boolean).join(' ')

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export const plural = (count: number, noun: string) =>
    `${count.toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`

export function formatRelativeTime(date: string) {
    const age = Date.now() - new Date(date).getTime()
    const ago = (unit: number, noun: string) => `${plural(Math.floor(age / unit), noun)} ago`

    if (age < MINUTE) {
        return 'just now'
    }
    if (age < HOUR) {
        return ago(MINUTE, 'minute')
    }
    if (age < DAY) {
        return ago(HOUR, 'hour')
    }
    if (age < 2 * DAY) {
        return 'yesterday'
    }
    if (age < 7 * DAY) {
        return ago(DAY, 'day')
    }
    if (age < 30 * DAY) {
        return ago(7 * DAY, 'week')
    }
    return age < 365 * DAY ? ago(30 * DAY, 'month') : ago(365 * DAY, 'year')
}

/** `8m`, `5h`, `3d`, `2w`, for the narrow columns. */
export function formatAge(date: string) {
    const age = Math.max(0, Date.now() - new Date(date).getTime())
    const units: [number, string][] = [
        [365 * DAY, 'y'],
        [30 * DAY, 'mo'],
        [7 * DAY, 'w'],
        [DAY, 'd'],
        [HOUR, 'h'],
        [MINUTE, 'm'],
    ]
    const unit = units.find(([ms]) => age >= ms)
    return unit ? `${Math.floor(age / unit[0])}${unit[1]}` : 'now'
}

export function formatDuration(start: string, end: string) {
    const seconds = Math.max(0, Math.round((Date.parse(end) - Date.parse(start)) / 1000))
    if (seconds < 60) {
        return `${seconds}s`
    }
    const minutes = Math.floor(seconds / 60)
    return minutes < 60
        ? `${minutes}m ${seconds % 60}s`
        : `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

export function formatBytes(bytes: number) {
    if (bytes < 1024) {
        return `${bytes} B`
    }
    return bytes < 1024 * 1024
        ? `${(bytes / 1024).toFixed(1)} KB`
        : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** 1200 is `1.2k` and 49100 is `49k`. */
export const formatCount = (count: number) =>
    count < 1000
        ? String(count)
        : new Intl.NumberFormat('en-US', {
              notation: 'compact',
              maximumSignificantDigits: count < 10_000 ? 2 : 3,
          })
              .format(count)
              .toLowerCase()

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
