import type { Study } from "./studies.js";

type Reference = {
  passage: string; documented: string; hypothesis: string; difference: string; uncertainty: string;
  cue: string; evidence?: { label: string; url: string };
};

export const referenceNotes: Record<Study, Reference> = {
  acid: {
    passage: "The recognisable rising acid line through its first clear filter build in Tweekin Acid Funk (6:18).",
    documented: "The earlier catalogue review identified this mix and estimated about 126 BPM. Roland describes cutoff, resonance, envelope, accent and slide controls for its TB-303 recreation.",
    hypothesis: "Check whether a quick saw sweep or a slower high-resonance square sweep gives the closer interaction between attack, glide and the rising filter.",
    difference: "Fourier's original one-bar acid riff repeats through an original four-bar filter build. Its biquad and separate accent envelope approximate the behaviour of an acid instrument.",
    uncertainty: "Exact notes, slide and accent placements, filter gestures, instrument and production chain for this mix.",
    cue: "Compare dry attacks first. Then listen through the arrangement build for the shape of the opening filter. Add drive separately.",
    evidence: { label: "Roland TB-03 controls", url: "https://www.roland.com/global/products/tb-03/" },
  },
  night: {
    passage: "The exposed repeated pluck after the vocal section in the linked 3:34 Insomnia entry.",
    documented: "The earlier catalogue review identified this entry and estimated about 127 BPM. Longer mixes have different timing.",
    hypothesis: "A darker, fast-decaying square with a quieter triangle may preserve the hollow centre and spaces between notes better than a saw with a detuned upper square.",
    difference: "Night Glass has an original D4–A4 practice riff, a separate acid bass loop, and a programmed delay.",
    uncertainty: "Riff pitches and register, whether the transient comes from layering or filtering, the actual envelope and the stereo processing.",
    cue: "Compare the dry plucks on one score, then add only delay. Hear where the reply lands when the bass and offbeats enter.",
  },
  canopy: {
    passage: "The exposed introduction piano and the transition to the first full break and bass in the linked 4:23 The Lighter entry.",
    documented: "The earlier catalogue review identified this entry and estimated about 170 BPM. The shipped backing is an independently synthesized break and original bass pattern.",
    hypothesis: "A closer, brighter hammer sound may make the piano attacks clearer over the break than the original triangle, sine and tremolo patch.",
    difference: "Canopy uses an original piano phrase, a synthesized straight bar, printed cuts with rolls and reverse, and independent sub and kick entries.",
    uncertainty: "Source piano, source break, slice boundaries, swing, bass notes and production settings. The printed break is tied to its render tempo.",
    cue: "Compare the pianos in isolation. Solo the straight break, then its cuts, and bring bass back in. Compare the selected snare and piano gaps with the linked passage.",
  },
  dream: {
    passage: "The exposed opening piano of Children – Dream Version (7:07), before comparing its relationship to the first full groove.",
    documented: "The earlier catalogue review estimated 137.08 BPM for this entry. The 7:33 Full Length version is a separate catalogue entry.",
    hypothesis: "The owner supplied an unverified F minor / A-flat major transcription and about 137 BPM. Check tonic, register and note timing independently before using reference practice material.",
    difference: "After the Rain uses an original D-minor-like foundation and a different piano melody. The touch-and-pedal phrase uses the same original pitches to compare expression.",
    uncertainty: "Reference notes and expressive timing, tonic, damper behavior, piano source and the actual ambience.",
    cue: "Start dry with hammer and strings, FM and filtered triangle on the same short phrase. Enable the written pedal, then compare room and delay separately before adding bass and pads.",
  },
};
