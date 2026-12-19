import { sampleSpeed, type SamplePatch } from "./patch-library.js";
import { sampleCeiling, startSampleVoice } from "./sample-voice.js";
import { pitchName } from "./music-score.js";
import { soundAsset } from "./workspace.js";

const capturePrefix = "Captured note · ";
export const captureLimit = 12;
export const captureHistory = (history: readonly string[]) => history.some(step => step.startsWith(capturePrefix));

export function captureMatches(played: SamplePatch, current?: SamplePatch) {
  return !!current && played.sound === current.sound && played.root === current.root && played.shape === current.shape;
}

export function captureTiming(patch: SamplePatch, note: number, held?: number) {
  const speed = sampleSpeed(note, patch.root);
  const natural = patch.sound.duration / speed;
  const release = patch.shape ? Math.min(patch.shape.release, natural / 3) : .03;
  const early = held !== undefined && held < natural - (patch.shape ? release : 0);
  const gate = early ? held : natural - (patch.shape ? release : 0);
  const duration = early ? Math.min(natural, held + (patch.shape?.release ?? release)) : natural;
  return { speed, gate, duration, early };
}

export async function renderCapturedNote(patch: SamplePatch, note: number, held?: number) {
  const { sound, original, shape, root } = patch;
  const { speed, gate, duration, early } = captureTiming(patch, note, held);
  if (original.id !== sound.originId) throw Error("The original recording is unavailable. Reopen its saved sound before capturing.");
  if (!Number.isFinite(duration) || duration <= 0 || duration > captureLimit)
    throw Error(`The played sound exceeds the ${captureLimit}-second capture limit. Play a shorter note or trim the source.`);
  // The live context uses the device rate. Its offline counterpart uses a portable rate.
  const rate = 48000;
  const frames = Math.max(1, Math.ceil(duration * rate));
  const audio = new OfflineAudioContext(1, frames, rate);
  const voice = startSampleVoice(audio, sound.data, sound.rate, { speed, shape });
  if (early) {
    // Schedule release at its measured audio-clock time using the same voice controller.
    voice.renderStop(gate);
  }
  const rendered = await audio.startRendering();
  const data = rendered.getChannelData(0).map(frame => Math.max(-1, Math.min(1, frame / sampleCeiling)));
  const semitones = note - root;
  const recipe = `${capturePrefix}${sound.name.slice(0, 512)} · ${pitchName(root)} → ${pitchName(note)} (${semitones >= 0 ? "+" : ""}${semitones} semitones) · ${speed.toFixed(5)}× · gate ${gate.toFixed(4)} s · ${rate} Hz mono · source frames 0–${sound.data.length} at ${sound.rate} Hz · ${frames} rendered frames · velocity 1 · ${shape ? "shape " + JSON.stringify(shape) : "unshaped"}`;
  return { sound: soundAsset(`${patch.name} ${pitchName(note)}`, data, rate, "experiment", sound, recipe), original };
}
