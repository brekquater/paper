import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'test',
  testMatch: 'browser.spec.mjs',
  // Starting the 70 MB wasm takes a while without a GPU.
  timeout: 300_000,
  use: {
    baseURL: 'http://127.0.0.1:8790',
    browserName: 'chromium',
    // No GPU on CI: WebGL through SwiftShader.
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
  },
  webServer: { command: 'node test/serve.mjs', url: 'http://127.0.0.1:8790/examples/vanilla/', reuseExistingServer: true },
});
