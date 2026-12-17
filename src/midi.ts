import { readScore, scorePhrase, scoreTime, type MusicScore, type ScoreMeter } from "./music-score.js";

export const midiLimit = 1024 * 1024;
export interface MidiNote {
  track:number; channel:number; note:number; velocity:number;
  tick:number; end:number; at:number; duration:number;
}

export function readMidi(data:Uint8Array) {
  function invalid():never { throw Error("Invalid or truncated MIDI file."); }
  if (data.length > midiLimit) throw Error("Choose a MIDI file up to 1 MiB.");
  let cursor=0, limit=data.length;
  function byte():number { return cursor<limit ? data[cursor++] : invalid(); }
  function word() { return byte()*256+byte(); }
  function long() { return word()*65536+word(); }
  function variable() {
    let value=0;
    for (let i=0;i<4;i++) {
      const b=byte();
      value=value*128+(b&127);
      if (b<128) return value;
    }
    return invalid();
  }
  if (long()!==0x4d546864 || long()!==6) invalid();
  const format=word(), count=word(), division=word();
  if (format>1 || !count || count>32 || (!format && count!==1) || !division || division>=32768)
    throw Error("Use format 0 or 1, up to 32 tracks and quarter-note timing.");
  const notes:MidiNote[]=[];
  const tempos=[{tick:0,us:500000}];
  const meters: ScoreMeter[] = [{ tick: 0, beats: 4, unit: 4 }];
  const controls: { tick: number; track: number; channel: number; control: 11 | 64; value: number }[] = [];
  let endTick = 0;
  let events=0;
  for (let track=1;track<=count;track++) {
    limit=data.length;
    if (long()!==0x4d54726b) invalid();
    const length=long();
    limit=cursor+length;
    if (limit>data.length) invalid();
    let tick=0, running=0, ended=false;
    const held=new Map<number,MidiNote[]>();
    while (cursor<limit) {
      if (++events>50000) throw Error("Limit of 50,000 MIDI events exceeded.");
      tick+=variable();
      let status=byte();
      if (status<128) {
        if (!running) invalid();
        status=running;
        cursor--;
      }
      running=status<240 ? status : 0;
      if (status===255 || status===240 || status===247) {
        const meta=status===255 ? byte() : -1;
        const size=variable();
        if (cursor+size>limit) invalid();
        if (meta===81) {
          if (size!==3) invalid();
          const us=byte()*65536+word();
          if (!us) invalid();
          tempos.push({tick,us});
        } else if (meta === 88) {
          if (size !== 4) invalid();
          const beats = byte(), denominator = byte();
          if (!beats || denominator > 7) invalid();
          meters.push({ tick, beats, unit: 2 ** denominator });
          word();
        } else {
          cursor+=size;
          if (meta===47) {
            if (size || cursor!==limit) invalid();
            ended=true;
            endTick = Math.max(endTick, tick);
          }
        }
        continue;
      }
      if (status>=240) invalid();
      const type=status>>4, channel=(status&15)+1;
      const note=byte(), velocity=type===12 || type===13 ? 0 : byte();
      if (note>127 || velocity>127) invalid();
      const key=channel*128+note;
      if (type === 11 && (note === 11 || note === 64))
        controls.push({ tick, track, channel, control: note, value: velocity });
      if (type===9 && velocity) {
        if (notes.length>=4096) throw Error("Limit of 4096 notes exceeded.");
        const event={track,channel,note,velocity,tick,end:tick,at:0,duration:0};
        notes.push(event);
        const queue=held.get(key) ?? [];
        queue.push(event);
        held.set(key,queue);
      } else if (type===8 || type===9) {
        const event=held.get(key)?.shift();
        if (event) event.end=tick;
      }
    }
    if (!ended || [...held.values()].some(q=>q.length)) invalid();
  }
  if (cursor!==data.length || !notes.length) invalid();
  const sortMap = <T extends { tick: number }>(map: T[]) =>
    [...new Map(map.map(event => [event.tick, event])).values()].sort((a, b) => a.tick - b.tick);
  const timing = { ppq: division, tempos: sortMap(tempos), meters: sortMap(meters) };
  const time = scoreTime(timing);
  if (time.at(endTick) > 600) throw Error("Choose a piece up to ten minutes.");
  for (const event of notes) {
    event.at = time.at(event.tick);
    event.duration = time.at(event.end) - event.at;
  }
  return { notes: notes.sort((a, b) => a.tick - b.tick), division, bpm: 60e6 / timing.tempos[0].us,
    timing, controls: controls.sort((a, b) => a.tick - b.tick), endTick };
}

export function midiPatterns(notes:MidiNote[], division:number) {
  const lanes:string[][]=[];
  let skipped=0;
  for (const n of notes) {
    const step=Math.round(n.tick*4/division);
    if (step>=64 || n.note<24 || n.note>84) { skipped++; continue; }
    let lane=lanes.find(l=>l[step]===".");
    if (!lane) {
      if (lanes.length===3) { skipped++; continue; }
      lane=Array(64).fill(".");
      lanes.push(lane);
    }
    lane[step]=String(n.note)+(n.velocity>=96?"!":"");
  }
  return {skipped,patterns:lanes.map(l=>[0,16,32,48].map(i=>l.slice(i,i+16).join(" ")).join(" | "))};
}


export function scoreFromMidi(file: ReturnType<typeof readMidi>, title: string, track = 0, channel = 0): MusicScore {
  const match = (event: { track: number; channel: number }) =>
    (!track || event.track === track) && (!channel || event.channel === channel);
  const notes = file.notes.filter(note => match(note) && note.end > note.tick);
  if (!notes.length) throw Error("The selected tracks and channels have no notes with a duration.");
  const length = Math.max(...notes.map(n => n.end));
  const controls = file.controls.filter(match);
  const sources = new Set(controls.map(e => `${e.track}:${e.channel}`));
  // CCs address channels, while a Fourier phrase represents one part.
  const unambiguous = sources.size <= 1 && (!controls.length || notes.every(n => n.channel === controls[0].channel));
  const events = (cc: 11 | 64) => unambiguous ?
    [...new Map(controls.filter(e => e.control === cc).map(e => [e.tick, e])).values()] : [];
  const pedal = events(64).map(e => ({ tick: e.tick, down: e.value >= 64 }));
  const expression = events(11).map(e => ({ tick: e.tick, value: e.value }));
  const end = Math.max(length, file.endTick);
  return readScore({
    version: 1, title: title.slice(0, 100), ...file.timing,
    phrases: [{ id: "midi", name: "Imported phrase", length: end,
      notes: notes.map(n => ({ pitch: n.note, tick: n.tick, duration: n.end - n.tick, velocity: n.velocity })),
      pedal, expression }],
    sections: [],
  });
}

function midiDelta(value: number) {
  const bytes = [value & 127];
  while ((value >>>= 7)) bytes.unshift((value & 127) | 128);
  return bytes;
}

export function writeMidi(score: MusicScore, phraseId?: string) {
  const phrase = scorePhrase(score, phraseId);
  if (!phrase.notes.length) throw Error("Add a note before exporting MIDI.");
  if (scoreTime(score).at(phrase.length) > 600) throw Error("Export a MIDI phrase up to ten minutes.");
  const events: { tick: number; order: number; bytes: number[] }[] = [];
  const put = (tick: number, order: number, ...bytes: number[]) => {
    if (tick <= phrase.length) events.push({ tick, order, bytes });
  };
  for (const { tick, us } of score.tempos) put(tick, 0, 255, 81, 3, us >>> 16, (us >>> 8) & 255, us & 255);
  for (const { tick, beats, unit } of score.meters) put(tick, 0, 255, 88, 4, beats, Math.log2(unit), 24, 8);
  for (const event of phrase.pedal ?? []) put(event.tick, 1, 0xb0, 64, event.down ? 127 : 0);
  for (const event of phrase.expression ?? []) put(event.tick, 1, 0xb0, 11, event.value);
  const lastEnd = new Map<number, number>();
  for (const { tick, duration, pitch, velocity } of phrase.notes) {
    const end = tick + duration;
    if (end < (lastEnd.get(pitch) ?? 0))
      throw Error("MIDI cannot reliably exchange nested notes of the same pitch on one channel.");
    lastEnd.set(pitch, end);
    put(tick, 3, 0x90, pitch, velocity);
    put(end, 2, 0x80, pitch, 0);
  }
  put(phrase.length, 4, 255, 47, 0);
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  let tick = 0;
  const track = events.flatMap(event => {
    const bytes = [...midiDelta(event.tick - tick), ...event.bytes];
    tick = event.tick;
    return bytes;
  });
  const n = track.length;
  return new Uint8Array([
    77, 84, 104, 100, 0, 0, 0, 6, 0, 0, 0, 1, score.ppq >>> 8, score.ppq & 255,
    77, 84, 114, 107, n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, ...track,
  ]);
}
