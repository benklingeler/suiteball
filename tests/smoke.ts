/** Plays the finished build in Chrome until the first tool is on the ball. Run with `bun run smoke` after a build. */
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { version } from '../package.json';

const TIMEOUT_MS = 60_000;

const server = await preview({ preview: { port: 0, open: false }, logLevel: 'error' });
const address = server.resolvedUrls?.local[0];
if (!address) throw new Error('The preview server has no address');

const browser = await chromium.launch({
  channel: 'chrome',
  // Machines without a graphics card, like the ones in CI, draw in software.
  args: ['--enable-unsafe-swiftshader'],
});

try {
  const page = await browser.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto(address);
  const shown = await page.locator('meta[name="version"]').getAttribute('content');
  if (shown !== version) throw new Error(`The page shows version ${shown} instead of ${version}`);

  await page.getByRole('button', { name: 'Start buying' }).click();
  await page.locator('body[data-screen="briefing"]').waitFor();
  await page.keyboard.press('Enter');
  await page.locator('body[data-screen="playing"]').waitFor();
  await page.keyboard.down('KeyW');
  await page.locator('#cost').filter({ hasNotText: /^€0$/ }).waitFor();

  if (errors.length > 0) throw new Error(`Errors in the browser:\n${errors.join('\n')}`);
  console.log(`Version ${version} starts, and the ball picks up its first tool.`);
} finally {
  await browser.close();
  await server.close();
}
