import type { InstrumentType, RackStep } from "./rack-instruments.js";

export function clearPatternRow(type: InstrumentType, steps: readonly RackStep[], note: number): RackStep[] {
  return steps.map(step => {
    if (type === "drums") {
      const mask = (step.note ?? 0) & ~note;
      return mask ? { ...step, note: mask } : emptyStep();
    }
    const hits = [step, ...(step.additional ?? [])].filter(hit => hit.note !== null && hit.note !== note);
    const [first, ...additional] = hits;
    return first ? { note: first.note, accent: first.accent, slide: first.slide,
      ...(additional.length && { additional }) } : emptyStep();
  });
}

export const emptyStep = (): RackStep => ({ note: null, accent: false, slide: false });

export function rotatePatternBar(steps: readonly RackStep[], offset: number) {
  const cut = (steps.length - offset % steps.length) % steps.length;
  return [...steps.slice(cut), ...steps.slice(0, cut)];
}
