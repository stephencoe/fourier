import { driveCurve } from "./acid.js";

export const inserts = ["Off", "Saturation", "Delay"] as const;
export type Insert = typeof inserts[number];

export function rackEcho(audio: BaseAudioContext, input: AudioNode, output: AudioNode, wet = 0.3) {
  const delay = audio.createDelay(1);
  const feedback = audio.createGain();
  const returnGain = audio.createGain();
  const damping = audio.createBiquadFilter();
  damping.type = "lowpass";
  damping.frequency.value = 3400;
  feedback.gain.value = 0;
  returnGain.gain.value = 0;
  delay.delayTime.value = 0.33;
  input.connect(delay);
  delay.connect(damping).connect(feedback).connect(delay);
  delay.connect(returnGain).connect(output);
  return {
    update(enabled: boolean) {
      const now = audio.currentTime;
      feedback.gain.setTargetAtTime(enabled ? 0.27 : 0, now, 0.01);
      returnGain.gain.setTargetAtTime(enabled ? wet : 0, now, 0.01);
    },
    tempo(time: number, stepLength: number) {
      delay.delayTime.setValueAtTime(stepLength * 3, time);
    },
    dispose() {
      input.disconnect(delay);
      for (const node of [delay, damping, feedback, returnGain]) node.disconnect();
    },
  };
}

export function rackInsert(audio: BaseAudioContext, input: AudioNode, output: AudioNode) {
  const dry = audio.createGain();
  const saturation = audio.createWaveShaper();
  saturation.curve = driveCurve(1.8, 0.65);
  const wet = audio.createGain();
  wet.gain.value = 0;
  input.connect(dry).connect(output);
  input.connect(saturation).connect(wet).connect(output);
  const echo = rackEcho(audio, input, output, 0.32);
  return {
    update(insert: Insert) {
      const saturated = insert === "Saturation";
      dry.gain.setTargetAtTime(saturated ? 0 : 1, audio.currentTime, 0.01);
      wet.gain.setTargetAtTime(saturated ? 1 : 0, audio.currentTime, 0.01);
      echo.update(insert === "Delay");
    },
    tempo: echo.tempo,
    dispose() {
      echo.dispose();
      for (const node of [dry, saturation, wet]) node.disconnect();
    },
  };
}
