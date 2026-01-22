import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs))
}

/**
 * Format a date as relative time (e.g., "5 hours ago", "2 days ago")
 * If older than 1 month, returns formatted date like "Nov 14"
 */
export function formatRelativeTime(date: Date | string): string {
    const d = typeof date === 'string' ? new Date(date) : date
    const now = new Date()
    const diffMs = now.getTime() - d.getTime()
    const diffSeconds = Math.floor(diffMs / 1000)
    const diffMinutes = Math.floor(diffSeconds / 60)
    const diffHours = Math.floor(diffMinutes / 60)
    const diffDays = Math.floor(diffHours / 24)

    // More than ~30 days, show formatted date
    if (diffDays > 30) {
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    }

    if (diffDays >= 14) {
        const weeks = Math.floor(diffDays / 7)
        return weeks === 1 ? 'last week' : `${weeks} weeks ago`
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
