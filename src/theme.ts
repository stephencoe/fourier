const preferenceKey = "fourier.review.theme";

export function setupTheme(select: HTMLSelectElement, redraw?: () => void) {
  const system = matchMedia("(prefers-color-scheme: dark)");
  try {
    const stored = localStorage.getItem(preferenceKey);
    if (stored === "light" || stored === "dark") select.value = stored;
  } catch {
    // The switch still works for this page when storage is blocked.
  }

  function apply() {
    const choice = select.value;
    document.documentElement.dataset.theme =
      choice === "system" ? (system.matches ? "dark" : "light") : choice;
    redraw?.();
  }

  select.addEventListener("change", () => {
    try {
      if (select.value === "system") localStorage.removeItem(preferenceKey);
      else localStorage.setItem(preferenceKey, select.value);
    } catch {
      // Apply the requested finish even without storage.
    }
    apply();
  });
  system.addEventListener("change", () => {
    if (select.value === "system") apply();
  });
  apply();
}
