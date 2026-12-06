// Browser tests of the focus mode. Run with `pnpm test:browser` (needs the browsers: `pnpm exec playwright install chromium webkit`).
// They are not part of `pnpm test` and not of the CI: they need the browsers, which cost minutes (docs/CI.md).
import {defineConfig, devices} from '@playwright/test';

const port = Number(process.env.RUMBOS_HARNESS_PORT ?? 4173);

export default defineConfig({
    testDir: '.',
    testMatch: '*.spec.mjs',
    timeout: 30000,
    fullyParallel: false,
    workers: 1,
    reporter: [['list']],
    use: {baseURL: `http://127.0.0.1:${port}`},
    projects: [
        {name: 'chromium-mobile', use: {...devices['Pixel 7']}},
        {name: 'webkit-mobile', use: {...devices['iPhone 14']}},
    ],
    webServer: {
        command: 'node server.mjs',
        url: `http://127.0.0.1:${port}/harness/host.html`,
        reuseExistingServer: !process.env.CI,
        env: {RUMBOS_HARNESS_PORT: String(port)},
    },
});
