import type { Page } from '@playwright/test';
import { expect, test } from './app';

declare global {
  interface Window {
    /** Voices that the live engine has built so far. */
    voices: number;
    /** Loudness of the speakers, sampled all the time. */
    loudness: { at: number; level: number }[];
    hide: (hidden: boolean) => void;
  }
}

/** Listen in on the speakers and count the work of the live engine. */
async function listenIn(page: Page): Promise<void> {
  await page.addInitScript(() => {
    let hidden = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    window.hide = (value) => {
      hidden = value;
      document.dispatchEvent(new Event('visibilitychange'));
    };
    window.voices = 0;
    window.loudness = [];
    const Original = window.AudioContext;
    window.AudioContext = class extends Original {
      override createBiquadFilter(): BiquadFilterNode {
        window.voices++;
        return super.createBiquadFilter();
      }
      constructor(options?: AudioContextOptions) {
        super(options);
        const ear = this.createAnalyser();
        const samples = new Float32Array(ear.fftSize);
        const connect = AudioNode.prototype.connect as (
          this: AudioNode,
          to: unknown,
          ...rest: number[]
        ) => AudioNode;
        const destination = this.destination;
        AudioNode.prototype.connect = function (this: AudioNode, to: unknown, ...rest: number[]) {
          if (to === destination) connect.call(this, ear);
          return connect.call(this, to, ...rest);
        } as typeof AudioNode.prototype.connect;
        setInterval(() => {
          ear.getFloatTimeDomainData(samples);
          const level = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
          window.loudness.push({ at: performance.now(), level });
        }, 25);
      }
    };
  });
}

const voicesPer = async (page: Page, ms: number): Promise<number> => {
  const before = await page.evaluate(() => window.voices);
  await page.waitForTimeout(ms);
  return (await page.evaluate(() => window.voices)) - before;
};

test('plays from tape while the screen is locked, without a gap', async ({ app, page }) => {
  await listenIn(page);
  await app.open('?mood=open-water');
  await app.play();
  expect(await voicesPer(page, 1500)).toBeGreaterThan(5);

  const begin = await page.evaluate(() => {
    window.hide(true);
    return performance.now();
  });
  // The live engine goes to sleep as soon as the tape has taken over.
  await expect.poll(() => voicesPer(page, 500), { timeout: 15_000 }).toBe(0);
  expect(await voicesPer(page, 2500)).toBe(0);

  await page.evaluate(() => window.hide(false));
  await expect.poll(() => voicesPer(page, 500)).toBeGreaterThan(1);
  await page.waitForTimeout(1000);

  const quietest = await page.evaluate((from) => {
    const heard = window.loudness.filter(({ at }) => at > from).map(({ level }) => level);
    // Average over about 300 ms: music may breathe, but it may not stop.
    return Math.min(
      ...heard.slice(0, -12).map((_, i) => heard.slice(i, i + 12).reduce((a, b) => a + b, 0) / 12),
    );
  }, begin);
  expect(quietest).toBeGreaterThan(0.002);
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
});

test('answers the lock-screen buttons while playing from tape', async ({ app, page }) => {
  await page.addInitScript(() => {
    const handlers: Record<string, () => void> = {};
    Object.assign(window, { press: (action: string) => handlers[action]?.() });
    navigator.mediaSession.setActionHandler = (action, handler) => {
      handlers[action] = handler as () => void;
    };
  });
  await listenIn(page);
  await app.open('?mood=open-water');
  await app.play();
  await page.evaluate(() => window.hide(true));
  await expect.poll(() => voicesPer(page, 500), { timeout: 15_000 }).toBe(0);

  const press = (action: string) =>
    page.evaluate((name) => (window as unknown as { press: (name: string) => void }).press(name), action);
  const title = (await app.title.textContent()) ?? '';
  await press('nexttrack');
  await expect(app.title).not.toHaveText(title);
  // The new track starts live at once and then moves to tape as well.
  await expect.poll(() => voicesPer(page, 300)).toBeGreaterThan(0);
  await expect.poll(() => voicesPer(page, 500), { timeout: 15_000 }).toBe(0);
  await press('pause');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
});
