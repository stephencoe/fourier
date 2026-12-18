// Use the audio clock as the source of truth. The interval only fills lookahead.
export function stepClock(
  audio: BaseAudioContext, start: number, stepCount: number,
  duration: (step: number) => number,
  schedule: (step: number, at: number, length: number) => void,
  loop = true,
) {
  let time = start;
  let step = 0;
  let stopped = false;
  function tick() {
    if (stopped || step === stepCount || audio.state !== "running") return;
    const now = audio.currentTime;
    if (time < now) {
      time = now + 0.02;
      step = 0;
    }
    while (step < stepCount && time < now + 0.075) {
      const length = duration(step);
      schedule(step, time, length);
      step++;
      if (loop && step === stepCount) step = 0;
      time += length;
    }
  }
  tick();
  const timer = setInterval(tick, 20);
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
