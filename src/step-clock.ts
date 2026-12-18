// Use the audio clock as the source of truth. The interval only fills lookahead.
export function stepClock(
  audio: BaseAudioContext, start: number, stepCount: number,
  duration: (step: number) => number,
  schedule: (step: number, at: number, length: number) => void,
  loop = true,
  lookahead = 0.075,
) {
  let time = start;
  let step = 0;
  let started = false;
  let stopped = false;
  function advance(length: number) {
    step++;
    if (loop && step === stepCount) step = 0;
    time += length;
  }
  function tick() {
    if (stopped || step === stepCount || audio.state !== "running") return;
    const now = audio.currentTime;
    if (!started && time < now + 0.02) time = now + 0.02;
    // Keep the original beat positions after an underrun. Expired steps
    // would otherwise start together or restart the pattern mid-bar.
    let skipped = 0;
    while (step < stepCount && time < now) {
      advance(duration(step));
      if (++skipped === 4096 && time < now) {
        // Bound catch-up after a long interruption or a suspended tab.
        if (!loop) { step = stepCount; return; }
        time = now + 0.02;
        step = 0;
        break;
      }
    }
    while (step < stepCount && time < now + lookahead) {
      const length = duration(step);
      if (time >= audio.currentTime) {
        schedule(step, time, length);
        started = true;
      }
      advance(length);
    }
  }
  tick();
  const timer = setInterval(tick, 20);
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
