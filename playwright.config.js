const { defineConfig } = require('@playwright/test');
const baseURL = 'http://127.0.0.1:4173';
module.exports = defineConfig({
  testDir: 'tests/browser',
  use: {baseURL, channel: process.env.PLAYWRIGHT_CHANNEL || undefined},
  webServer: {command: 'python3 -m http.server 4173 --bind 127.0.0.1 --directory docs', url: baseURL, reuseExistingServer: !process.env.CI},
});
