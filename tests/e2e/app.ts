import { expect, test as base, type Page } from '@playwright/test';

/** Everyday actions, named the way a listener would describe them. */
export class App {
  constructor(readonly page: Page) {}

  get title() {
    return this.page.getByRole('heading', { level: 1 });
  }
  get panels() {
    return this.page.getByRole('navigation', { name: 'Panels' });
  }
  knob(name: string) {
    return this.page.getByRole('slider', { name, exact: true });
  }
  genreLink(name: string) {
    return this.page.locator('.stage').getByRole('button', { name, exact: true });
  }

  async open(path = ''): Promise<void> {
    await this.page.goto(`./${path}`);
    await expect(this.title).toBeVisible();
    await this.page.evaluate(() => document.fonts.ready);
  }

  async play(): Promise<void> {
    await this.page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(this.page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 20_000 });
  }

  /** Open a panel and return it. */
  async panel(name: string) {
    const button = this.panels.getByRole('button', { name, exact: true });
    if ((await button.getAttribute('aria-pressed')) !== 'true') await button.click();
    return this.page.getByRole('region', { name, exact: true });
  }
}

export const test = base.extend<{ app: App }>({
  app: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.addInitScript(() => {
      // Software rendering is slow, and sharpness is not what these tests are about.
      if (!localStorage.getItem('mood-synth:preferences')) {
        localStorage.setItem('mood-synth:preferences', JSON.stringify({ quality: 'low', welcomed: true }));
      }
    });
    await use(new App(page));
    expect(errors, 'errors in the console').toEqual([]);
  },
});

export { expect };
