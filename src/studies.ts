import acidScore from "./music/acid.json" with { type: "json" };
import nightScore from "./music/night.json" with { type: "json" };
import canopyScore from "./music/canopy.json" with { type: "json" };
import dreamScore from "./music/dream.json" with { type: "json" };
import { arrangement } from "./arrangements.js";
import { canopy, pianoPatch } from "./canopy.js";
import { glass } from "./dance.js";
import { dreamCandidate } from "./dream.js";
import { readScore, scorePhrase } from "./music-score.js";
import type { NativePatch } from "./native-patch.js";
import { physicalPresets } from "./physical.js";
import { rackScoreClock } from "./rack-score.js";
import { canAddInstrument, trackFromPatch } from "./rack-session.js";
import { acidBass } from "./reconstruction.js";
import type { ScoreSelection } from "./score-player.js";
import { presetPatch } from "./synth-presets.js";

export const studies = {
  acid: {
    route: "Reconstructions", title: "001 · Acid bass", lead: 0,
    reference: "Josh Wink · Higher State of Consciousness (Tweekin Acid Funk)", url: acidBass.reference.url,
  },
  night: {
    route: "Night", title: "002 · Night Glass", lead: 4,
    reference: "Faithless · Insomnia", url: "https://open.spotify.com/track/3XTefle3zvDkjgS1Fiq14A",
  },
  canopy: {
    route: "Canopy", title: "003 · Canopy", lead: 0,
    reference: "DJ SS · The Lighter", url: "https://open.spotify.com/track/6tkNpYnAeGfANgcpLC8x8r",
  },
  dream: {
    route: "Dream", title: "004 · After the Rain", lead: 0,
    reference: "Robert Miles · Children – Dream Version", url: "https://open.spotify.com/track/7cEkyAXkwXCxTR3IKE0XHu",
  },
};
export type Study = keyof typeof studies;

export const studyScores = {
  acid: readScore(acidScore), night: readScore(nightScore),
  canopy: readScore(canopyScore), dream: readScore(dreamScore),
};

export function listeningCandidates(id: Study): NativePatch[] {
  const identity = { version: 2 as const, id: crypto.randomUUID() };
  if (id === "acid") {
    const dry = { ...acidBass.patch, drive: 1 };
    return [
      { ...identity, name: "Saw · quick sweep", instrument: "acid", settings: dry },
      { ...identity, id: crypto.randomUUID(), name: "Square · slower sweep", instrument: "acid",
        settings: { ...dry, wave: "square", cutoff: 260, resonance: 17, depth: 3470, decay: .17, glide: .075 } },
    ];
  }
  if (id === "night") {
    const prior = glass(4, identity.id);
    const hollow = glass(4, crypto.randomUUID());
    Object.assign(hollow.settings.oscillators[0], { wave: "square", level: .64 });
    Object.assign(hollow.settings.oscillators[1], { wave: "triangle", octave: 0, level: .17 });
    hollow.settings.detune = 2;
    Object.assign(hollow.settings.envelope, { attack: .008, decay: .12, sustain: .04, release: .08 });
    Object.assign(hollow.settings.filter, { cutoff: 820, resonance: 3.2, envelope: 2900 });
    return [{ ...prior, name: "Saw and upper square" }, { ...hollow, name: "Hollow square pluck" }];
  }
  if (id === "canopy") {
    const settings = structuredClone(physicalPresets[7].settings);
    Object.assign(settings, { hardness: .73, brightness: .66, decay: 2.45, body: .32, spread: .26, detune: 2.8 });
    return [pianoPatch(), { ...identity, name: "Close hammer piano", instrument: "physical", settings }];
  }
  const subtractive = presetPatch(5);
  Object.assign(subtractive.envelope, { attack: .008, decay: .53, sustain: .24, release: .47 });
  Object.assign(subtractive.filter, { cutoff: 1120, envelope: 2400 });
  subtractive.lfo.amplitude = 0;
  return [dreamCandidate(3, false), dreamCandidate(3, true),
    { ...identity, name: "Filtered triangle piano", instrument: "synth", settings: subtractive }];
}

export function studyArrangement(id: Study, score: ScoreSelection, patch: NativePatch) {
  const bpm = 60e6 / score.document.tempos[0].us;
  const rack = id === "canopy" ? arrangement(id, canopy(Math.max(60, Math.min(180, bpm)))) : arrangement(id);
  rack.bpm = Math.max(60, Math.min(180, bpm));
  const old = rack.tracks[studies[id].lead];
  const voice = trackFromPatch(patch, old.id);
  if (!canAddInstrument(rack.tracks.filter(lane => lane !== old), voice.type))
    throw new RangeError("The backing already uses the available Rack lanes for this instrument.");
  const selected = score.document.sections.length && score.phrase === studyScores[id].phrases[0].id &&
    score.document.title === studyScores[id].title ? { document: score.document } : score;
  const length = Math.max(rack.bars * 4 * score.document.ppq, scorePhrase(selected.document, selected.phrase).length);
  rack.scoreClock = rackScoreClock(selected, 0, length);
  rack.tracks[studies[id].lead] = {
    ...old, type: voice.type, native: voice.native, parameters: voice.parameters, pattern: voice.pattern,
    score: selected, automation: old.type === voice.type ? old.automation : {},
  };
  return rack;
}
