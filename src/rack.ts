import { createAcid, driveCurve, type AcidPatch, type AcidStep } from "./acid.js";
import { sequence } from "./kit.js";
import { libraryRate, librarySound } from "./library.js";
import { synth } from "./score.js";

export interface RackSettings {
  acidLevel: number;
  drumsLevel: number;
  acidMute: boolean;
  drumsMute: boolean;
  delay: boolean;
  saturation: boolean;
  drums: [string, string, string];
}

export const rackSettings: RackSettings = {
  acidLevel: 0.85, drumsLevel: 0.42, acidMute: false, drumsMute: false,
  delay: false, saturation: true,
  drums: ["1000100010001000", "0000100000001000", "0010001000100010"],
};

export function renderRackDrums(bpm: number, drums: RackSettings["drums"]) {
  return sequence([synth(0, 1, 65), librarySound(1).data, synth(2, 1, 65)], drums, libraryRate, bpm);
}

export function createRack(audio: BaseAudioContext, destination: AudioNode, patch: AcidPatch,
  initial: RackSettings, start: number) {
  const acidLevel = audio.createGain();
  const drumsLevel = audio.createGain();
  const mix = audio.createGain();
  const ceiling = audio.createWaveShaper();
  ceiling.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.max(-0.28, Math.min(0.28, i / 512 - 1)));
  const saturator = audio.createWaveShaper();
  saturator.curve = driveCurve(1.8, 0.65);
  const dry = audio.createGain();
  const wet = audio.createGain();
  const master = audio.createGain();
  master.gain.value = 0.75;
  mix.connect(dry).connect(ceiling);
  mix.connect(saturator).connect(wet).connect(ceiling);
  ceiling.connect(master).connect(destination);
  acidLevel.connect(mix);
  drumsLevel.connect(mix);
  const delay = audio.createDelay(1);
  const delaySend = audio.createGain();
  const feedback = audio.createGain();
  feedback.gain.value = 0.27;
  const echo = audio.createGain();
  echo.gain.value = 0.3;
  acidLevel.connect(delaySend).connect(delay);
  delay.connect(feedback).connect(delay);
  delay.connect(echo).connect(mix);
  const acid = createAcid(audio, acidLevel, patch, start);
  const sources = new Set<AudioBufferSourceNode>();
  let settings = initial;
  let cachedBar: AudioBuffer | undefined;
  let cacheKey = "";
  const level = (n: number) => Math.max(0, Math.min(1, n));
  function update(next: RackSettings, immediate = false) {
    settings = next;
    const apply = (param: AudioParam, value: number) => {
      if (immediate) param.value = value;
      else param.setTargetAtTime(value, audio.currentTime, 0.01);
    };
    apply(acidLevel.gain, next.acidMute ? 0 : level(next.acidLevel));
    apply(drumsLevel.gain, next.drumsMute ? 0 : level(next.drumsLevel) * 0.55);
    apply(dry.gain, Number(!next.saturation));
    apply(wet.gain, Number(next.saturation));
    apply(delaySend.gain, Number(next.delay));
    apply(echo.gain, next.delay && !next.acidMute ? 0.3 : 0);
  }
  update(initial, true);
  function schedule(steps: readonly AcidStep[], index: number, next: AcidPatch, at: number, duration: number) {
    acid.schedule(steps, index, next, at, duration);
    if (index !== 0) return;
    const bpm = 15 / duration;
    if (cachedBar) delay.delayTime.setTargetAtTime(duration * 3, at, 0.02);
    else delay.delayTime.setValueAtTime(duration * 3, at);
    const key = [bpm, ...settings.drums].join("/");
    if (!cachedBar || cacheKey !== key) {
      const data = renderRackDrums(bpm, settings.drums);
      cachedBar = audio.createBuffer(1, data.length, libraryRate);
      cachedBar.copyToChannel(new Float32Array(data), 0);
      cacheKey = key;
    }
    // An underrun can restart the clock while the preceding percussion bar is active.
    for (const source of sources) source.stop(at);
    const source = audio.createBufferSource();
    source.buffer = cachedBar;
    source.connect(drumsLevel);
    sources.add(source);
    source.onended = () => {
      source.disconnect();
      sources.delete(source);
    };
    source.start(at);
  }
  return {
    acid, update, schedule,
    dispose(time: number) {
      acid.dispose(time);
      master.gain.setTargetAtTime(0, time, 0.004);
      for (const source of sources) source.stop(time + 0.025);
      setTimeout(() => {
        for (const node of [acidLevel, drumsLevel, mix, dry, wet, saturator, ceiling, master,
          delaySend, delay, feedback, echo]) node.disconnect();
      }, 50);
    },
  };
}
