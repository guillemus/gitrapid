import { raw } from 'hono/html'
import { fileKind } from '../lib/file-kind'
import { cx } from '../lib/format'
import { iconSvg, type IconName } from '../lib/icons'

export type { IconName }

export const Icon = (props: { name: IconName; class?: string; size?: number }) =>
    raw(iconSvg(props.name, props.size, props.class))

export function FileIcon({ path, size = 17 }: { path: string; size?: number }) {
    const kind = fileKind(path)
    return 'icon' in kind ? (
        <Icon name={kind.icon} size={size} class={kind.color} />
    ) : (
        <span
            class={cx(
                'w-[17px] shrink-0 text-center font-mono text-xs leading-[17px] font-[750]',
                kind.color,
            )}
        >
            {kind.text}
        </span>
    )
}

export const FolderIcon = ({ size = 17, open = false }: { size?: number; open?: boolean }) => (
    <Icon name={open ? 'folder-open' : 'folder'} size={size} class="text-folder" />
)

export const RapidMark = () => (
    <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        class="shrink-0 text-primary"
        aria-hidden="true"
    >
        <path fill="currentColor" d="M0 5H10L18 16L10 27H0L8 16Z M14 5H24L32 16L24 27H14L22 16Z" />
    </svg>
)
