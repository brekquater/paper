import { defineConfig } from '@playwright/test';

// The website's browser test (test/site.spec.mjs), served from .site/ under its real base path.
export default defineConfig({
  testDir: 'test',
  testMatch: 'site.spec.mjs',
  timeout: 300_000,
  use: {
    baseURL: 'http://127.0.0.1:8792',
    browserName: 'chromium',
    // No GPU on CI: WebGL through SwiftShader.
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
  },
  webServer: {
    command: 'node test/serve.mjs',
    env: { PAPER_SERVE_ROOT: '.site', PORT: '8792' },
    url: 'http://127.0.0.1:8792/paper/index.html',
    reuseExistingServer: true,
  },
});
