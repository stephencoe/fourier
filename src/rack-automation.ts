export const automationTargets = ["cutoff", "resonance", "depth"] as const;
export type AutomationTarget = typeof automationTargets[number];
export interface AutomationLane {
  mode: "step" | "linear";
  points: { beat: number; value: number }[];
}
export type Automation = Partial<Record<AutomationTarget, AutomationLane>>;

export function readLane(mode: unknown, points: unknown, min: number, max: number): AutomationLane {
  if ((mode !== "step" && mode !== "linear") || !Array.isArray(points) || points.length > 16)
    throw new Error("Choose Step or Linear and enter up to 16 points.");
  let previous = 0;
  const valid = points.map(point => {
    if (!point || !Number.isInteger(point.beat) || point.beat <= previous || point.beat > 16 ||
        !Number.isFinite(point.value) || point.value < min || point.value > max)
      throw new Error(`Use increasing beats 1–16 and values from ${min} to ${max}.`);
    previous = point.beat;
    return { beat: point.beat, value: point.value };
  });
  return { mode, points: valid };
}

export function automationSegment(lane: AutomationLane, step: number, bars: number, base: number) {
  const beat = 1 + step / 4;
  const points = lane.points.filter(point => point.beat <= bars * 4);
  const previous = points.filter(point => point.beat <= beat).at(-1);
  const next = points.find(point => point.beat > beat);
  const anchor = previous ?? { beat: 1, value: base };
  if (lane.mode === "step" || !next) return [anchor.value, anchor.value] as const;
  const sample = (at: number) => anchor.value + (next.value - anchor.value) *
    (at - anchor.beat) / (next.beat - anchor.beat);
  return [sample(beat), sample(beat + 0.25)] as const;
}
