import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import ssrPlugin from 'vite-ssr-components/plugin'

export default defineConfig({
    server: {
        port: 3000,
        strictPort: true,
        allowedHosts: ['localhost', 'dev.test'],
        hmr: { protocol: 'wss', clientPort: 443 },
    },
    plugins: [cloudflare(), ssrPlugin({ hotReload: { morph: false } }), tailwindcss()],
})
