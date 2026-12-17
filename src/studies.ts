import acidScore from "./music/acid.json" with { type: "json" };
import nightScore from "./music/night.json" with { type: "json" };
import canopyScore from "./music/canopy.json" with { type: "json" };
import dreamScore from "./music/dream.json" with { type: "json" };
import { readScore } from "./music-score.js";
import { dreamBpm, dreamCandidate, dreamPiano } from "./dream.js";
import { canopy } from "./canopy.js";
import { acidBass, comparison, comparisons } from "./reconstruction.js";
import { glass } from "./dance.js";
import { pianoPatch } from "./canopy.js";
import { arrangement } from "./arrangements.js";
import { trackFromPatch } from "./rack-session.js";
import type { NativePatch } from "./native-patch.js";

export const studies = {
  acid: {
    route:"Reconstructions", title:"001 · Acid bass", lead:0, bpm:126,
    reference:"Josh Wink · Higher State of Consciousness (Tweekin Acid Funk)", url:acidBass.reference.url,
    target:"Follow the rising resonant line. Does the bite persist across slides? B pushes resonance and drive with a longer sweep.",
    stages: comparisons, hints:["Start with a steady saw and listen for the buzz.","Resonance picks out a narrow band of harmonics.","The envelope sweeps that band down after each attack.","Accents push harder. Slides connect pitches across steps.","Drive adds upper harmonics. Compare the sustained edge of A and B."],
  },
  night: {
    route:"Night", title:"002 · Night Glass", lead:4, bpm:127,
    reference:"Faithless · Insomnia", url:"https://open.spotify.com/track/3XTefle3zvDkjgS1Fiq14A",
    target:"At the exposed riff after the vocal, compare the hollow attack and space between repeats. B brings the square down an octave and tightens the tail.",
    stages:["Saw","Square","Pluck","Filter","Echo"],
    hints:["Hear the continuous buzz.","Two slightly detuned tones beat together.","A short decay separates taps.","The highs fall away first.","The delay answers between taps."],
  },
  canopy: {
    route:"Canopy", title:"003 · Canopy", lead:0, bpm:170,
    reference:"DJ SS · The Lighter (explicit)", url:"https://open.spotify.com/track/6tkNpYnAeGfANgcpLC8x8r",
    target:"Compare the opening piano before the break. Listen for hammer brightness and how long the body rings. B uses a filtered saw and removes tremolo.",
    stages:["Body","Overtone","Decay","Filter","Echo"],
    hints:["Hear the fundamental and its harmonics.","A high sine sharpens the attack.","Let the sound ring after the key lifts.","The moving cutoff softens the tail.","Listen for space around the taps."],
  },
  dream: {
    route:"Dream", title:"004 · After the Rain", lead:0, bpm:dreamBpm,
    reference:"Robert Miles · Children – Dream Version (7:07)", url:"https://open.spotify.com/track/7cEkyAXkwXCxTR3IKE0XHu",
    target:"Listen to the exposed piano near the opening for the hammer edge and ringing tail. When the groove arrives, pick out how the piano sits above the kick, offbeat bass and pads.",
    stages:["Single tone","String colour","Hammer and decay","Body and stereo","Delay and reverb"],
    hints:["Compare the dry centre string with the brief FM transient.","A adds beating from three strings. B adds harmonics through FM.",
      "Try a soft note, then a firm one. Compare the brighter attack and how the high notes decay.",
      "Compare A’s soundboard and stereo width with B’s centred FM tone. Listen dry before adding space.",
      "Add the repeat and room tail. Listen through the beat to see whether the next piano note stays clear."],
  },
};
export const studyScores = {
  acid: readScore(acidScore), night: readScore(nightScore),
  canopy: readScore(canopyScore), dream: readScore(dreamScore),
};

export type Study = keyof typeof studies;

export function candidate(id:Study, step:number, alternate:boolean): NativePatch {
  if (id === "dream") return dreamCandidate(step, alternate);
  if (id === "acid") {
    const patch = {...acidBass.patch};
    if (alternate) Object.assign(patch,{resonance:17, drive:5, decay:.17, depth:3550});
    return {version:2, instrument:"acid", name:"Acid bass", id:crypto.randomUUID(),
      settings:comparison({...acidBass,patch},step).patch};
  }
  const patch = id === "night" ? glass(step,crypto.randomUUID()) : pianoPatch();
  const p = patch.settings;
  if (id === "night") {
    if (alternate && step >= 1) Object.assign(p.oscillators[1],{octave:0,level:.48});
    if (alternate && step >= 2) Object.assign(p.envelope,{decay:.135,release:.08});
    if (alternate && step >= 3) Object.assign(p.filter,{cutoff:890,resonance:4});
  } else {
    if (alternate) {
      p.oscillators[0].wave = "sawtooth";
      p.lfo.amplitude = 0;
      Object.assign(p.envelope,{attack:.008,decay:.38,sustain:.13,release:.56});
      Object.assign(p.filter,{cutoff:750,envelope:3300});
    }
    if (step < 1) p.oscillators[1].level = 0;
    p.envelope.bypass = step < 2;
    p.filter.bypass = step < 3;
  }
  return patch;
}

export function production(id:Study, step:number, alternate:boolean, bpm:number) {
  const rack = arrangement(id, id === "canopy" ? canopy(bpm) : undefined);
  rack.bpm = bpm;
  if (id === "dream") {
    rack.tracks[0] = { ...dreamPiano(step, alternate), layer: 1 };
    return rack;
  }
  const lane = rack.tracks[studies[id].lead];
  const voice = trackFromPatch(candidate(id,step,alternate),lane.id);
  Object.assign(lane,{native:voice.native,parameters:voice.parameters,automation:{}});
  if (id === "acid") lane.pattern = acidBass.sequence;
  if (step < 4 || id === "acid") { lane.insert="Off"; lane.send=0; }
  return rack;
}
