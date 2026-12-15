import { cx } from '../lib/format'
import { Icon, RapidMark } from './icons'
import { Button } from './ui'

// GitHub pre-fills the fine-grained token form from these params. Read-only, nothing else.
export const NEW_TOKEN_URL =
    'https://github.com/settings/personal-access-tokens/new?' +
    new URLSearchParams({
        name: 'GitRapid',
        description: 'Read-only access for GitRapid',
        expires_in: '90',
        contents: 'read',
        issues: 'read',
        pull_requests: 'read',
        metadata: 'read',
    }).toString()

// Nine tracks climbing to the right, with commits on the way. The bold ones stand out.
function BranchTracks() {
    const bold = [1, 5, 8]
    const gaps = [106, 93, 80]
    return (
        <svg
            viewBox="0 0 502 180"
            class="w-full max-w-[502px] text-sky"
            fill="none"
            stroke="currentColor"
            aria-hidden="true"
        >
            {Array.from({ length: 9 }, (_, i) => (
                <path
                    d={`M-20 ${169 - i * 14} H${35 + i * 42} l46 -46 h${gaps[i % 3]} l56 -56 H540`}
                    stroke-opacity={bold.includes(i) ? 1 : 0.44}
                    stroke-width={bold.includes(i) ? 3 : 1.6}
                />
            ))}
            {[160, 244, 328, 412].map((x, i) => (
                <circle cx={x} cy={109 - i * 28} r="6" stroke-width="3" />
            ))}
        </svg>
    )
}

export function TokenPage({ next, error }: { next: string; error?: string }) {
    return (
        <main class="flex min-h-dvh">
            <div class="hidden w-[528px] max-w-[40vw] shrink-0 flex-col items-center justify-center gap-4 overflow-hidden bg-[#2654da] px-3 text-white md:flex">
                <span class="text-[74px] leading-[107px] font-[720] tracking-[-0.054em]">
                    GitRapid
                </span>
                <span class="text-2xl leading-[35px] font-[480] tracking-[-0.032em]">
                    A faster GitHub UI.
                </span>
                <span class="h-[26px]" />
                <BranchTracks />
            </div>
            <form
                method="post"
                action="/_/token"
                class="mx-auto flex w-full max-w-[502px] flex-col justify-center gap-3.5 px-6 py-10"
                data-signals="{show_token: false}"
            >
                <span class="md:hidden">
                    <RapidMark />
                </span>
                <input type="hidden" name="next" value={next} />
                <h1 class="text-[31px] leading-[45px] font-[665] tracking-[-0.032em]">
                    Connect to GitHub
                </h1>
                <p class="text-base leading-[25px] text-muted-foreground">
                    Use a personal access token to browse the repositories you choose.
                </p>
                <h2 class="mt-1 flex items-center gap-2.5 text-base leading-[23px] font-[620]">
                    <Icon name="key-round" size={19} class="text-primary" />
                    Create a read-only token
                </h2>
                <p class="text-[15px] leading-6 font-[440] text-secondary-foreground">
                    The GitHub form selects read access for code, issues, pull requests and
                    metadata. Choose repositories and generate your token.
                </p>
                <Button icon="external-link" href={NEW_TOKEN_URL} external class="w-[210px]">
                    Create token on GitHub
                </Button>
                <label for="token" class="mt-2 text-sm leading-5 font-semibold">
                    Personal access token
                </label>
                <div
                    class={cx(
                        'flex h-[46px] items-center gap-[11px] rounded-lg border-[1.5px] bg-background px-3.5',
                        error ? 'border-red' : 'border-line focus-within:border-primary',
                    )}
                >
                    <Icon name="key-round" size={17} class="text-muted-foreground" />
                    <input
                        id="token"
                        name="token"
                        type="password"
                        data-attr:type="$show_token ? 'text' : 'password'"
                        required
                        autofocus
                        autocomplete="off"
                        spellcheck={false}
                        placeholder="github_pat_…"
                        aria-invalid={error ? 'true' : undefined}
                        aria-describedby={error ? 'token-error' : undefined}
                        class="min-w-0 flex-1 bg-transparent text-[15px] leading-[22px] font-[460] outline-none"
                    />
                    <button
                        type="button"
                        class="icon-button"
                        aria-label="Show token"
                        data-on:click="$show_token = !$show_token"
                    >
                        <span data-show="!$show_token">
                            <Icon name="eye" size={17} />
                        </span>
                        <span data-show="$show_token" style="display: none">
                            <Icon name="eye-off" size={17} />
                        </span>
                    </button>
                </div>
                {error && (
                    <p
                        id="token-error"
                        role="alert"
                        class="-mt-0.5 text-sm leading-[21px] font-medium text-red"
                    >
                        {error}
                    </p>
                )}
                <Button primary class="h-11 text-[15px] font-semibold">
                    Connect to GitHub
                </Button>
                <p class="flex items-center gap-2 text-[13px] leading-[19px] text-muted-foreground">
                    <Icon name="lock-keyhole" size={14} />
                    GitRapid stores your token until you sign out.
                </p>
            </form>
        </main>
    )
}
