const key = "fourier-headphones";
let enabled = false;
try { enabled = localStorage.getItem(key) === "true"; } catch {}

export const headphonesEnabled = () => enabled;

export function bindHeadphones(button: HTMLButtonElement) {
  const reflect = () => button.setAttribute("aria-pressed", String(enabled));
  reflect();
  button.onclick = () => {
    enabled = !enabled;
    try { localStorage.setItem(key, String(enabled)); } catch {}
    reflect();
    button.dispatchEvent(new Event("listeningchange"));
  };
}
