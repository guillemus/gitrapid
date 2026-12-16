import { bindings, defineConfig } from 'cf/config'

export default defineConfig({
    worker: {
        name: 'gitrapid',
        compatibilityDate: '2025-10-01',
        compatibilityFlags: ['nodejs_compat'],
        entrypoint: './src/index.tsx',
        env: {
            HYPERDRIVE: bindings.hyperdrive({
                id: '4d230be2eb33474bbc1b1637b2d8be4c',
            }),
        },
    },
})
