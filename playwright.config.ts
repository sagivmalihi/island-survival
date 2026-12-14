import { createHash } from 'node:crypto';
import { defineConfig } from '@playwright/test';

/**
 * Port for `vite preview`. Derived from the checkout path so parallel worktrees do not
 * fight over one port; override with E2E_PORT.
 */
function previewPort(): number {
  const fromEnv = Number(process.env.E2E_PORT);
  if (Number.isInteger(fromEnv) && fromEnv > 0) return fromEnv;
  const hash = createHash('sha1')
    .update(import.meta.dirname)
    .digest();
  return 4200 + (hash.readUInt16BE(0) % 800);
}

const PORT = previewPort();
const CI = process.env.CI !== undefined;

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'e2e/test-results',
  fullyParallel: false,
  workers: 1,
  forbidOnly: CI,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${String(PORT)}`,
    trace: 'retain-on-failure',
  },
  webServer: {
    // Serves the production build in dist/ (`npm run e2e` builds it first).
    command: `npx vite preview --host 127.0.0.1 --port ${String(PORT)} --strictPort`,
    url: `http://127.0.0.1:${String(PORT)}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    {
      name: 'ipad-landscape',
      use: {
        browserName: 'chromium',
        viewport: { width: 1180, height: 820 },
        hasTouch: true,
        isMobile: true,
        // A real iPad is 2x, but SwiftShader needs ~400 ms per frame at 2x (e2e: 78 s vs 26 s).
        // CSS layout is identical at 1x; only the pixel density of screenshots differs.
        deviceScaleFactor: 1,
        launchOptions: {
          args: [
            // Software WebGL (SwiftShader) so the 3D view renders on machines without a GPU.
            '--use-gl=angle',
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
            '--ignore-gpu-blocklist',
            // A fake camera, for the selfie screen later. Never a real face.
            '--use-fake-device-for-media-stream',
            '--use-fake-ui-for-media-stream',
          ],
        },
      },
    },
  ],
});
