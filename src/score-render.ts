import { scoreTime } from "./music-score.js";
import { createRackSession, type RackConfig } from "./rack-session.js";
import { soundAsset } from "./workspace.js";

const renderRate = 24000;
const maxSeconds = 20;
let rendering = false;

export async function renderScoreCandidate(rack: RackConfig, name: string) {
  if (rendering) throw Error("A score render is already running.");
  if (!rack.scoreClock) throw Error("Choose a score phrase to render.");
  const clock = rack.scoreClock;
  const timing = scoreTime(clock);
  const length = (timing.at(clock.to) - timing.at(clock.from)) / (clock.speed ?? 1);
  if (length > maxSeconds) throw Error("Select a score loop no longer than 20 seconds to compare.");
  rendering = true;
  try {
    const audio = new OfflineAudioContext(2, Math.ceil((length + 2) * renderRate), renderRate);
    const session = createRackSession(audio, rack, 0);
    try {
      let at = 0;
      for (let step = 0; step < session.stepCount; step++) {
        const duration = session.stepDuration(step);
        session.schedule(step, at, duration);
        at += duration;
      }
      const rendered = await audio.startRendering();
      const left = rendered.getChannelData(0), right = rendered.getChannelData(1);
      const mono = left.map((sample, i) => .5 * (sample + right[i]));
      return soundAsset(name, mono, renderRate, "experiment", undefined, "Rendered Score selection with a two-second tail");
    } finally { session.dispose(); }
  } finally { rendering = false; }
}
