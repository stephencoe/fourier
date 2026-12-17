export interface ScoreTempo { tick: number; us: number }
export interface ScoreMeter { tick: number; beats: number; unit: number }
export interface ScoreTiming {
  ppq: number;
  tempos: ScoreTempo[];
  meters: ScoreMeter[];
}
export interface ScoreNote {
  tick: number;
  duration: number;
  pitch: number;
  velocity: number;
  articulation?: "staccato" | "legato";
  accent?: boolean;
  glide?: boolean;
}
export interface ScorePhrase {
  id: string;
  name: string;
  length: number;
  notes: ScoreNote[];
  pedal?: { tick: number; down: boolean }[];
  expression?: { tick: number; value: number }[];
}
export interface MusicScore extends ScoreTiming {
  version: 1;
  title: string;
  phrases: ScorePhrase[];
  sections: { name: string; phrase: string; repeat: number }[];
}

export const scoreLimit = 1024 * 1024;
export const scoreNotesLimit = 4096;
export const scoreQuarterLimit = 1024;
const object = (value: unknown) =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
function integer(value: unknown, min: number, max: number, label: string) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max)
    throw Error(`Invalid ${label} (expected ${min}–${max}).`);
  return value;
}
function name(value: unknown, label: string) {
  if (typeof value !== "string" || !value.trim() || value.length > 100) throw Error(`Invalid ${label}.`);
  return value;
}
function list(value: unknown, max: number, label: string) {
  if (!Array.isArray(value) || value.length > max) throw Error(`Invalid ${label}.`);
  return value as unknown[];
}
function flag(value: unknown, label: string) {
  if (typeof value !== "boolean") throw Error(`Invalid ${label}.`);
  return value;
}
function ordered<T extends { tick: number }>(items: T[], label: string, initial = false) {
  if ((initial && items[0]?.tick !== 0) || items.some((item, i) => i > 0 && item.tick <= items[i - 1].tick))
    throw Error(`Invalid order in ${label}.`);
  return items;
}

export function readScoreTiming(raw: unknown): ScoreTiming {
  const x = object(raw);
  const ppq = integer(x.ppq, 1, 32767, "ticks per quarter");
  const limit = ppq * scoreQuarterLimit;
  const tempos = ordered(list(x.tempos, 1024, "tempo changes").map(raw => {
    const t = object(raw);
    return { tick: integer(t.tick, 0, limit, "tempo tick"), us: integer(t.us, 60000, 0xffffff, "microseconds per quarter") };
  }), "tempo map", true);
  const meters = ordered(list(x.meters, 1024, "time signatures").map(raw => {
    const m = object(raw);
    const unit = integer(m.unit, 1, 32, "beat unit");
    if (unit & (unit - 1)) throw Error("The time signature denominator must be a power of two.");
    return { tick: integer(m.tick, 0, limit, "meter tick"), beats: integer(m.beats, 1, 32, "beats per bar"), unit };
  }), "meter map", true);
  return { ppq, tempos, meters };
}

function readPhrase(raw: unknown, limit: number): ScorePhrase {
  const x = object(raw);
  const length = integer(x.length, 1, limit, "phrase length");
  const notes = list(x.notes, scoreNotesLimit, "notes").map(raw => {
    const n = object(raw);
    const tick = integer(n.tick, 0, length - 1, "note onset");
    const articulation = n.articulation;
    if (articulation !== undefined && articulation !== "staccato" && articulation !== "legato")
      throw Error("Invalid note articulation.");
    return {
      tick, duration: integer(n.duration, 1, length - tick, "note duration"),
      pitch: integer(n.pitch, 0, 127, "MIDI pitch"), velocity: integer(n.velocity, 1, 127, "velocity"),
      ...(articulation && { articulation }),
      ...(n.accent !== undefined && { accent: flag(n.accent, "accent") }),
      ...(n.glide !== undefined && { glide: flag(n.glide, "glide") }),
    } satisfies ScoreNote;
  });
  const pedal = x.pedal === undefined ? undefined : ordered(list(x.pedal, 1024, "pedal changes").map(raw => {
    const e = object(raw);
    return { tick: integer(e.tick, 0, length, "pedal tick"), down: flag(e.down, "pedal state") };
  }), "sustain pedal");
  const expression = x.expression === undefined ? undefined : ordered(list(x.expression, 1024, "expression changes").map(raw => {
    const e = object(raw);
    return { tick: integer(e.tick, 0, length, "expression tick"), value: integer(e.value, 0, 127, "expression") };
  }), "expression");
  notes.sort((a, b) => a.tick - b.tick || a.pitch - b.pitch);
  return { id: name(x.id, "phrase ID"), name: name(x.name, "phrase name"), length, notes,
    ...(pedal && { pedal }), ...(expression && { expression }) };
}

export function readScore(raw: unknown): MusicScore {
  const x = object(raw);
  if (x.version !== 1) throw Error("Unsupported musical score version.");
  const timing = readScoreTiming(x);
  const title = name(x.title, "score title");
  const phrases = list(x.phrases, 32, "phrases").map(p => readPhrase(p, timing.ppq * scoreQuarterLimit));
  const byId = new Map(phrases.map(p => [p.id, p]));
  if (!phrases.length || byId.size !== phrases.length) throw Error("Provide uniquely named phrase IDs.");
  const sections = list(x.sections, 64, "sections").map(raw => {
    const s = object(raw);
    const phrase = name(s.phrase, "phrase reference");
    if (!byId.has(phrase)) throw Error("A section refers to a missing phrase.");
    return { name: name(s.name, "section name"), phrase, repeat: integer(s.repeat, 1, 64, "repetition") };
  });
  let length = 0, count = 0, controls = 0;
  for (const section of sections) {
    const phrase = byId.get(section.phrase)!;
    length += phrase.length * section.repeat;
    count += phrase.notes.length * section.repeat;
    controls += (3 + (phrase.pedal?.length ?? 0) + (phrase.expression?.length ?? 0)) * section.repeat;
  }
  if (length > timing.ppq * scoreQuarterLimit || count > scoreNotesLimit || controls > 8192 ||
      phrases.reduce((sum, p) => sum + p.notes.length, 0) > scoreNotesLimit)
    throw Error("The score exceeds the playback length or note limit.");
  return { version: 1, title, ...timing, phrases, sections };
}

export function pitchName(pitch: number) {
  return `${["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"][pitch % 12]}${Math.floor(pitch / 12) - 1}`;
}

export function upperBound<T>(items: readonly T[], seek: number, position: (item: T) => number) {
  let lo = 0, hi = items.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (position(items[mid]) <= seek) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function scoreTime(timing: ScoreTiming) {
  let seconds = 0;
  const anchors = timing.tempos.map((tempo, i) => {
    const previous = timing.tempos[i - 1];
    if (previous) seconds += (tempo.tick - previous.tick) * previous.us / (timing.ppq * 1e6);
    return { ...tempo, seconds };
  });
  return {
    at(tick: number) {
      const t = anchors[Math.max(0, upperBound(anchors, tick, t => t.tick) - 1)];
      return t.seconds + (tick - t.tick) * t.us / (timing.ppq * 1e6);
    },
    tick(seconds: number) {
      const t = anchors[Math.max(0, upperBound(anchors, seconds, t => t.seconds) - 1)];
      return t.tick + (seconds - t.seconds) * timing.ppq * 1e6 / t.us;
    },
  };
}

export function scoreGrid(timing: ScoreTiming, length: number) {
  const marks: { tick: number; bar: number; beat: number }[] = [];
  let bar = 1;
  for (const [i, meter] of timing.meters.entries()) {
    const end = Math.min(length, timing.meters[i + 1]?.tick ?? length);
    const beatLength = timing.ppq * 4 / meter.unit;
    for (let tick = meter.tick, beat = 0; tick < end; tick = meter.tick + beat * beatLength) {
      marks.push({ tick, bar, beat: beat % meter.beats + 1 });
      if (++beat % meter.beats === 0 || meter.tick + beat * beatLength >= end) bar++;
    }
  }
  return marks;
}

type ExpandedPhrase = ScorePhrase & { boundaries?: number[] };

export function scorePhrase(score: MusicScore, id?: string): ExpandedPhrase {
  if (id !== undefined) {
    const phrase = score.phrases.find(p => p.id === id);
    if (!phrase) throw Error("The score phrase is missing.");
    return phrase;
  }
  if (!score.sections.length) return score.phrases[0];
  const byId = new Map(score.phrases.map(p => [p.id, p]));
  const result: Required<ExpandedPhrase> = { id: "", name: score.title, length: 0, notes: [], pedal: [], expression: [], boundaries: [] };
  for (const section of score.sections) {
    const phrase = byId.get(section.phrase)!;
    for (let i = 0; i < section.repeat; i++) {
      const offset = result.length;
      result.notes.push(...phrase.notes.map(n => ({ ...n, tick: n.tick + offset })));
      for (const event of [{ tick: 0, down: false }, ...phrase.pedal ?? [], { tick: phrase.length, down: false }])
        result.pedal.push({ ...event, tick: event.tick + offset });
      for (const event of [{ tick: 0, value: 127 }, ...phrase.expression ?? []])
        result.expression.push({ ...event, tick: event.tick + offset });
      result.length += phrase.length;
      result.boundaries.push(result.length);
    }
  }
  return result;
}

export function soundingNotes(phrase: ExpandedPhrase, from = 0, to = phrase.length, uniform = false) {
  const pedal = uniform ? [] : phrase.pedal ?? [];
  const releases = pedal.filter(event => !event.down);
  return phrase.notes.flatMap(note => {
    const writtenEnd = note.tick + note.duration;
    const keyUp = !uniform && note.articulation === "staccato" ? note.tick + note.duration / 2 : writtenEnd;
    // At a shared boundary the pedal change takes effect before key-up.
    const state = pedal[upperBound(pedal, keyUp, event => event.tick) - 1];
    const boundaries = phrase.boundaries ?? [];
    const boundary = boundaries[upperBound(boundaries, note.tick, x => x)] ?? phrase.length;
    const end = state?.down ? Math.min(boundary, releases[upperBound(releases, keyUp, e => e.tick)]?.tick ?? phrase.length) : keyUp;
    const tick = Math.max(from, note.tick);
    const duration = Math.min(end, to) - tick;
    return duration > 0 && note.tick < to ? [{
      ...note, tick, duration, ...(uniform && { velocity: 80, accent: false, glide: false, articulation: undefined }),
    }] : [];
  }).sort((a, b) => a.tick - b.tick || a.pitch - b.pitch);
}

export function emptyScore(title = "Untitled phrase", bpm = 120, bars = 2): MusicScore {
  const ppq = 480;
  return { version: 1, title, ppq, tempos: [{ tick: 0, us: Math.round(60e6 / bpm) }],
    meters: [{ tick: 0, beats: 4, unit: 4 }],
    phrases: [{ id: "phrase", name: "Phrase", length: bars * 4 * ppq, notes: [] }], sections: [] };
}

interface PitchedStep { note: number | null; accent: boolean; slide: boolean }
export function scoreFromSteps(title: string, bpm: number, steps: readonly PitchedStep[],
  gate: number | ((step: PitchedStep) => number), velocity = (step: PitchedStep) => step.accent ? 119 : 79): MusicScore {
  const score = emptyScore(title, bpm);
  const phrase = score.phrases[0], unit = score.ppq / 4;
  phrase.name = title;
  phrase.length = steps.length * unit;
  phrase.notes = steps.flatMap((step, index) => step.note === null ? [] : [{
    tick: index * unit, pitch: step.note, velocity: velocity(step),
    duration: Math.min(phrase.length - index * unit, Math.round(unit * (typeof gate === "number" ? gate : gate(step)))),
    ...(step.accent && { accent: true }), ...(step.slide && { glide: true }),
  }]);
  return score;
}
