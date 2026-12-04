import { defineConfig } from '@playwright/test';

// The React demo in Chromium, against the real wasm in ../paper/wasm (packages/ is served).
export default defineConfig({
  testDir: 'test',
  testMatch: ['browser.spec.mjs', 'consumer.spec.mjs'],
  timeout: 300_000,
  use: {
    baseURL: 'http://127.0.0.1:8791',
    browserName: 'chromium',
    // No GPU on CI: WebGL through SwiftShader.
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
  },
  webServer: {
    command: 'node ../paper/test/serve.mjs',
    env: { PAPER_SERVE_ROOT: '..', PORT: '8791' },
    url: 'http://127.0.0.1:8791/paper-react/examples/react/',
    reuseExistingServer: true,
  },
});
