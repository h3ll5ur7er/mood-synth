class Toast {
  message = $state<string | null>(null);
  action = $state.raw<{ label: string; run: () => void } | null>(null);
  #timer: ReturnType<typeof setTimeout> | undefined;

  show(
    message: string,
    action: { label: string; run: () => void } | null = null,
    seconds = action ? 12 : 3,
  ): void {
    clearTimeout(this.#timer);
    this.message = message;
    this.action = action;
    this.#timer = setTimeout(() => this.hide(), seconds * 1000);
  }

  hide(): void {
    this.message = null;
    this.action = null;
  }
}

export const toast = new Toast();
export const notify = (message: string): void => toast.show(message);
