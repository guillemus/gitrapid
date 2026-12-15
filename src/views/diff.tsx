import type { PRFile } from '../github'
import { computeInlineHighlights, parseDiff, type DiffLine } from '../lib/diff'
import { cx } from '../lib/format'
import { Icon } from './icons'

const rowStyles = {
    add: {
        row: 'bg-[#2ea04326]',
        num: 'text-[#3fb950]',
        mark: 'bg-[#2ea04366]',
        prefix: '+',
    },
    remove: {
        row: 'bg-[#f8514926]',
        num: 'text-[#f85149]',
        mark: 'bg-[#f8514966]',
        prefix: '-',
    },
    header: {
        row: 'bg-[#388bfd1a] text-muted-foreground',
        num: 'text-muted-foreground',
        mark: '',
        prefix: ' ',
    },
    context: { row: '', num: 'text-muted-foreground', mark: '', prefix: ' ' },
}

function DiffRow({ line }: { line: DiffLine }) {
    const style = rowStyles[line.type]
    return (
        <div class={cx('flex', style.row)}>
            <div class={cx('w-12 shrink-0 px-2 text-right select-none', style.num)}>
                {line.oldLineNumber ?? ''}
            </div>
            <div class={cx('w-12 shrink-0 px-2 text-right select-none', style.num)}>
                {line.newLineNumber ?? ''}
            </div>
            <div class={cx('w-4 shrink-0 text-center select-none', style.num)}>{style.prefix}</div>
            <div class="flex-1 px-2 whitespace-pre">
                {line.segments
                    ? line.segments.map((seg) =>
                          seg.changed ? (
                              <span class={cx('rounded-sm', style.mark)}>{seg.text}</span>
                          ) : (
                              seg.text
                          ),
                      )
                    : line.content}
            </div>
        </div>
    )
}

function FileDiff({ file }: { file: PRFile }) {
    const lines = file.patch ? computeInlineHighlights(parseDiff(file.patch)) : []

    return (
        <details open id={file.filename} class="overflow-hidden rounded-md border border-border">
            <summary class="flex items-center gap-2 bg-muted px-3 py-2 font-mono">
                <Icon name="chevron-right" class="chevron shrink-0 text-muted-foreground" />
                <span class="truncate font-semibold">{file.filename}</span>
                <span class="text-[#3fb950]">+{file.additions}</span>
                <span class="text-[#f85149]">-{file.deletions}</span>
                <span class="ml-auto text-xs text-muted-foreground">{file.status}</span>
            </summary>
            {lines.length > 0 ? (
                <div class="overflow-x-auto border-t border-border">
                    <div class="min-w-fit font-mono text-xs leading-5">
                        {lines.map((line) => (
                            <DiffRow line={line} />
                        ))}
                    </div>
                </div>
            ) : (
                <div class="border-t border-border p-4 text-muted-foreground">
                    {file.patch === undefined
                        ? 'Diff not available (binary or too large).'
                        : 'No changes.'}
                </div>
            )}
        </details>
    )
}

export function DiffViewer({ files }: { files: PRFile[] }) {
    if (files.length === 0) {
        return <div class="text-muted-foreground">No file changes</div>
    }
    return (
        <div class="space-y-4 pb-6">
            {files.map((file) => (
                <FileDiff file={file} />
            ))}
        </div>
    )
}
