import { chromium } from '@playwright/test';
import { createServer } from 'vite';

/** Open the sound lab in several tabs, so measurements run side by side. */
export async function openLab(tabs = 4) {
  const server = await createServer({ logLevel: 'error', server: { port: 0, hmr: false } });
  await server.listen();
  const url = `http://localhost:${server.httpServer.address().port}/tools/lab/index.html`;
  const browser = await chromium.launch();
  const pages = await Promise.all(
    Array.from({ length: tabs }, async () => {
      const page = await browser.newPage();
      page.on('pageerror', (error) => console.error('page error:', error.message));
      await page.goto(url);
      await page.waitForFunction(() => 'lab' in window);
      return page;
    }),
  );
  return {
    pages,
    /** Spread a list of jobs over the tabs. */
    async map(items, job) {
      const queue = items.map((item, index) => ({ item, index }));
      const results = new Array(items.length);
      await Promise.all(
        pages.map(async (page) => {
          for (let next = queue.shift(); next; next = queue.shift())
            results[next.index] = await job(page, next.item);
        }),
      );
      return results;
    },
    async close() {
      await browser.close();
      await server.close();
    },
  };
}
