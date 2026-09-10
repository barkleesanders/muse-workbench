// Optional development check: install Playwright 1.57+ and its Chromium browser.

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { startServer } from '../src/server.mjs';

const dir = mkdtempSync(join(tmpdir(), 'workbench-browser-'));
const output = process.env.WORKBENCH_BROWSER_OUTPUT || dir;
mkdirSync(output, { recursive: true });
const app = await startServer({ dir: join(dir, 'state'), port: 0 });
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(app.url);
  await page.getByText('Create a bot', { exact: true }).click();
  await page.locator('#bot-form input[name=name]').fill('Research');
  await page.locator('#bot-form button').click();
  await page.getByRole('button', { name: 'Research · echo', exact: true }).waitFor();
  await page.locator('#chat-form input').fill('Architecture');
  await page.locator('#chat-form button').click();
  await page.getByRole('heading', { name: 'Architecture', exact: true }).waitFor();
  await page.locator('#task-form textarea').fill('Explain the parent and child task relationship.');
  await page.locator('#task-form button').click();
  await page.locator('.task .completed').waitFor();
  assert.match(await page.locator('#tasks').innerText(), /Echo test backend/);
  await page.locator('.task summary').click();
  await page.waitForTimeout(2100);
  assert.ok(
    (await page.locator('.task details').getAttribute('open')) !== null,
    'Polling preserves expanded events',
  );
  await page.reload();
  await page.locator('.task .completed').waitFor();
  await page.screenshot({ path: join(output, 'workbench-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'UI mobile overflow',
  );
  await page.screenshot({ path: join(output, 'workbench-mobile.png'), fullPage: true });
  await page.goto(`${app.url}/magazine.html`);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `Magazine horizontal overflow at ${width}`,
    );
  }
  await page.screenshot({ path: join(output, 'magazine-cover.png') });
  await page.emulateMedia({ media: 'print' });
  await page.setViewportSize({ width: 1280, height: 1024 });
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll('.spread,.masthead,.colophon')].flatMap((s) => {
      const box = s.getBoundingClientRect();
      return [...s.querySelectorAll('h1,h2,h3,p,.masthead-top,.masthead-bottom,.footer-meta')]
        .filter((n) => n.getBoundingClientRect().bottom > box.bottom + 1)
        .map((n) => ({
          section: s.id || s.className,
          tag: n.tagName,
          bottom: n.getBoundingClientRect().bottom - box.bottom,
        }));
    }),
  );
  assert.deepEqual(clipped, [], 'Print content must fit each spread');
  await page.pdf({
    path: join(output, 'magazine.pdf'),
    preferCSSPageSize: true,
    printBackground: true,
  });
  assert.deepEqual(errors, []);
  writeFileSync(
    join(output, 'browser-results.json'),
    JSON.stringify(
      {
        uiFlow: 'create bot/chat/task; completion; reload persistence',
        eventDetailsSurvivePolling: true,
        widths: [375, 768, 1440],
        printClipping: clipped,
        pageErrors: errors,
        pdf: 'magazine.pdf',
      },
      null,
      2,
    ),
  );
  console.log(`Browser checks passed; artifacts: ${output}`);
} finally {
  await browser.close();
  await app.close();
}
