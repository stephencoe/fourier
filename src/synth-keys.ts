const codes = ["KeyA", "KeyW", "KeyS", "KeyE", "KeyD", "KeyF", "KeyT", "KeyG", "KeyY", "KeyH", "KeyU", "KeyJ", "KeyK"];
const names = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B", "C"];

export function keyboardMarkup() {
  return names.map((name, index) => `<button type="button" data-key="${index}" class="${name.includes("♯") ? "sharp" : "natural"}" aria-label="${name}${index === 12 ? " next octave" : ""}"><span>${name}</span><kbd>${codes[index].slice(-1)}</kbd></button>`).join("");
}

export function bindKeyboard(
  keys: HTMLElement, octave: () => number, signal: AbortSignal,
  play: (token: string, note: number) => void, stop: (token: string) => void, panic: () => void,
) {
  const active = new Map<string, HTMLButtonElement>();
  const pointers = new Set<number>();
  const options = { signal };
  function keyAt(target: EventTarget | null) {
    return target instanceof Element ? target.closest<HTMLButtonElement>("[data-key]") : null;
  }
  function off(token: string) {
    const key = active.get(token);
    if (!key) return;
    active.delete(token);
    key.classList.toggle("pressed", [...active.values()].includes(key));
    stop(token);
  }
  function on(token: string, key: HTMLButtonElement) {
    if (active.get(token) === key) return;
    off(token);
    active.set(token, key);
    key.classList.add("pressed");
    play(token, 12 * (octave() + 1) + Number(key.dataset.key));
  }
  function clear() {
    for (const key of active.values()) key.classList.remove("pressed");
    active.clear();
    for (const id of pointers) {
      if (keys.hasPointerCapture(id)) keys.releasePointerCapture(id);
    }
    pointers.clear();
    panic();
  }
  keys.addEventListener("pointerdown", event => {
    const key = keyAt(event.target);
    if (!key || event.button !== 0) return;
    event.preventDefault();
    key.focus({ preventScroll: true });
    keys.setPointerCapture(event.pointerId);
    pointers.add(event.pointerId);
    on("pointer" + event.pointerId, key);
  }, options);
  keys.addEventListener("pointermove", event => {
    if (!pointers.has(event.pointerId)) return;
    const token = "pointer" + event.pointerId;
    const key = keyAt(document.elementFromPoint(event.clientX, event.clientY));
    if (key && keys.contains(key)) on(token, key);
    else off(token);
  }, options);
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const)
    keys.addEventListener(type, event => {
      pointers.delete(event.pointerId);
      off("pointer" + event.pointerId);
    }, options);
  window.addEventListener("keydown", event => {
    if (keys.closest("[hidden]") || event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return;
    if (event.target instanceof Element && event.target.closest("input, select:not([data-note-shortcuts]), textarea, [contenteditable]")) return;
    const index = codes.indexOf(event.code);
    const key = index < 0 ? null : keys.querySelector<HTMLButtonElement>(`[data-key="${index}"]`);
    const focused = keyAt(event.target);
    const target = key ?? (["Space", "Enter"].includes(event.code) && keys.contains(focused) ? focused : null);
    if (!target) return;
    event.preventDefault();
    if (!event.repeat) on(event.code, target);
  }, options);
  window.addEventListener("keyup", event => off(event.code), options);
  window.addEventListener("blur", clear, options);
  window.addEventListener("pagehide", clear, options);
  document.addEventListener("visibilitychange", () => { if (document.hidden) clear(); }, options);
  return clear;
}
