import { registerSW } from 'virtual:pwa-register';

/** Chrome and Edge announce that they would install the app, and wait for us to ask. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const UPDATE_CHECK_MS = 60 * 60 * 1000;

class Pwa {
  offlineReady = $state(false);
  updateReady = $state(false);
  installed = $state(
    window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
  );
  readonly isAppleMobile =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  #prompt = $state.raw<InstallPromptEvent | null>(null);
  #apply: (reload?: boolean) => Promise<void>;

  constructor() {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.#prompt = event as InstallPromptEvent;
    });
    window.addEventListener('appinstalled', () => {
      this.installed = true;
      this.#prompt = null;
    });
    this.#apply = registerSW({
      onOfflineReady: () => (this.offlineReady = true),
      onNeedRefresh: () => (this.updateReady = true),
      onRegisteredSW: (_url, registration) => {
        if (!registration) return;
        if (registration.active) this.offlineReady = true;
        // An installed app can stay open for days.
        setInterval(() => void registration.update().catch(() => {}), UPDATE_CHECK_MS);
      },
    });
  }

  get canInstall(): boolean {
    return this.#prompt !== null;
  }

  async install(): Promise<void> {
    const result = await this.#prompt?.prompt();
    if (result?.outcome === 'accepted') this.#prompt = null;
  }

  update(): Promise<void> {
    return this.#apply(true);
  }
}

export const pwa = new Pwa();
