// Only the newest request can publish. Keep at most one render in flight.
export function previewQueue(signal: AbortSignal, delay: number) {
  type Render = (current: () => boolean) => Promise<void>;
  let timer: ReturnType<typeof setTimeout>;
  let pending: Render | undefined;
  let running = false;
  let revision = 0;
  function schedule() {
    clearTimeout(timer);
    if (!pending || running || signal.aborted) return;
    timer = setTimeout(async () => {
      const render = pending;
      if (!render || signal.aborted) return;
      pending = undefined;
      const request = revision;
      running = true;
      try {
        await render(() => request === revision && !signal.aborted);
      } finally {
        running = false;
        schedule();
      }
    }, delay);
  }
  signal.addEventListener("abort", () => {
    pending = undefined;
    clearTimeout(timer);
  }, { once: true });
  return (render: Render) => {
    revision++;
    pending = render;
    schedule();
  };
}
