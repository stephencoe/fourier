import { compressor, duck } from "./dynamics.js";
import { room } from "./room.js";
import { connectEffect, defaultDelay, defaultSaturation, delayReturn, type EffectSettings } from "./effects.js";

export const inserts = ["Off", "Saturation", "Delay", "Reverb", "Compression", "Sidechain"] as const;
export type Insert = typeof inserts[number];

export function rackEcho(audio: BaseAudioContext, input: AudioNode, output: AudioNode, wet = 0.3) {
  let echo: ReturnType<typeof delayReturn> | undefined;
  let duration = .11;
  return {
    update(enabled: boolean) {
      if (enabled && !echo) {
        echo = delayReturn(audio, input, output, { ...defaultDelay, mix: wet });
        echo.tempo(audio.currentTime, duration);
      } else if (!enabled && echo) {
        echo.dispose();
        echo = undefined;
      }
    },
    tempo(time: number, step: number) { duration = step; echo?.tempo(time, step); },
    dispose() { echo?.dispose(); echo = undefined; },
  };
}

export function rackInsert(audio: BaseAudioContext, input: AudioNode, output: AudioNode, key?: AudioNode) {
  let effect: EffectSettings | undefined;
  let duration = .11;
  let graph = connectEffect(audio, input, output);
  return {
    update(insert: Insert, configured?: EffectSettings) {
      const next = insert === configured?.kind ? configured :
        insert === "Compression" ? compressor : insert === "Sidechain" ? duck : insert === "Reverb" ? room : insert === "Delay" ? defaultDelay : insert === "Saturation" ? defaultSaturation : undefined;
      if (next === effect) return;
      graph.dispose();
      graph = connectEffect(audio, input, output, next, key);
      graph.tempo(audio.currentTime, duration);
      effect = next;
    },
    tempo(time: number, step: number) {
      duration = step;
      graph.tempo(time, step);
    },
    dispose() { graph.dispose(); },
  };
}
