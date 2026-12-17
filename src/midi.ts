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
        } else {
          cursor+=size;
          if (meta===47) {
            if (size || cursor!==limit) invalid();
            ended=true;
          }
        }
        continue;
      }
      if (status>=240) invalid();
      const type=status>>4, channel=(status&15)+1;
      const note=byte(), velocity=type===12 || type===13 ? 0 : byte();
      if (note>127 || velocity>127) invalid();
      const key=channel*128+note;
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
  tempos.sort((a,b)=>a.tick-b.tick);
  const ticks=[...new Set(notes.flatMap(n=>[n.tick,n.end]))].sort((a,b)=>a-b);
  const times=new Map<number,number>();
  let seconds=0,last=0,us=500000,i=0;
  function advance(tick:number) {
    seconds+=(tick-last)*us/(division*1e6);
    last=tick;
  }
  for (const tick of ticks) {
    while (i<tempos.length && tempos[i].tick<=tick) {
      advance(tempos[i].tick);
      us=tempos[i++].us;
    }
    advance(tick);
    times.set(tick,seconds);
  }
  if (seconds>600) throw Error("Choose a piece up to ten minutes.");
  for (const event of notes) {
    event.at=times.get(event.tick)!;
    event.duration=times.get(event.end)!-event.at;
  }
  const bpm=60e6/tempos.filter(t=>!t.tick).at(-1)!.us;
  return {notes:notes.sort((a,b)=>a.tick-b.tick),division,bpm};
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
