import { playScore } from "./score-player.js";
import { startRack, type RackConfig } from "./rack-session.js";
import { bindKeyboard, keyboardMarkup } from "./synth-keys.js";
import { $, context, routeSignal, slider, value } from "./ui.js";

export const guideMarkup = `
  <div class="row">
    <button id="hear">Listen to phrase</button><button id="perform">Play along</button>
    <button id="quiet">Stop</button>
    <label><input type="checkbox" id="band" checked> Rack backing</label>
  </div>
  <p id="cue"></p>
  <progress id="pulse" aria-label="Position in phrase" hidden></progress>
  <div class="synth-keys" id="practice" role="group" aria-label="Practice keyboard">${keyboardMarkup()}</div>
  <div class="row">
    <button id="previous">Previous note</button><button id="advance">Next note</button>
    <label><input type="checkbox" id="wait" checked> Wait for the right key</label>
    ${slider("pace","Tempo (BPM)",60,180,96)}
  </div>
  <p>Tap the marked key or type its letter. Take your time while stopped. Play along follows the beat even if you skip a note.</p>`;

type Voice = { noteOn(token:string, note:number):void; noteOff(token:string):void; dispose():void };

interface TimedPhrase {
  events: { note: number; tick: number; duration: number }[];
  signal: AbortSignal;
  rack(speed: number, listen: boolean): RackConfig;
}

export function performanceGuide(phrase: (number|null)[], octave: number,
  backing: ((tempo:number, listen:boolean, band:boolean) => RackConfig) | TimedPhrase,
  voice: (audio:AudioContext, tempo:number) => Voice, position?: (step:number) => void) {
  const timed = typeof backing === "function" ? undefined : backing;
  const signal = timed?.signal ?? routeSignal();
  const keys = $("practice");
  const pulse = $<HTMLProgressElement>("pulse");
  pulse.max = phrase.length;
  const notes = phrase.flatMap((note,step) => note === null ? [] : [{note,step}]);
  const tempo = () => value("pace");
  let index = 0;
  let session: {dispose():void} | undefined;
  let live: Voice | undefined;
  let frame = 0;
  const queue: { step:number; at:number }[] = [];
  function show(i:number, prefix = "Try") {
    if (!notes.length) { $("cue").textContent = "Add notes to practise this phrase."; return; }
    index = (i + notes.length) % notes.length;
    const {note} = notes[index];
    if (note < 12*(octave+1) || note > 12*(octave+2)) octave = Math.floor(note/12)-1;
    const key = note - 12 * (octave + 1);
    keys.querySelector(".cue")?.classList.remove("cue");
    const target = keys.querySelector<HTMLElement>(`[data-key="${key}"]`)!;
    target.classList.add("cue");
    const name = target.querySelector("span")!.textContent;
    $("cue").textContent = `${prefix} · ${name}${Math.floor(note/12)-1} · ${timed ? "hold "+Math.round(timed.events[index].duration*100000/tempo()) : "tap "+Math.round(10500/tempo())} ms · note ${index+1} of ${notes.length}`;
    $("paceOut").textContent = String(tempo());
  }
  function stop() {
    pulse.hidden = true;
    position?.(-1);
    cancelAnimationFrame(frame);
    queue.length = 0;
    session?.dispose();
    session = undefined;
    live?.dispose();
    live = undefined;
    show(index);
  }
  const clear = bindKeyboard(keys, () => octave, signal, (token,note) => {
    const audio = context();
    void audio.resume();
    live ??= voice(audio,tempo());
    live.noteOn(token,note);
    if (!session && $<HTMLInputElement>("wait").checked && note === notes[index]?.note) show(index+1);
  }, token => live?.noteOff(token), stop);
  function run(listen:boolean) {
    clear();
    const audio = context();
    void audio.resume();
    show(0,"Ready");
    if (typeof backing !== "function") {
      const rate = tempo() / 100;
      const rack = backing.rack(rate, listen);
      pulse.max = rack.scoreClock!.to;
      pulse.hidden = false;
      let cue = 0;
      session = playScore(rack, tick => {
        while (cue < backing.events.length && backing.events[cue].tick <= tick) show(cue++, "Now");
        pulse.value = tick;
        position?.(tick);
      }, { loop: false, onEnd: clear });
      return;
    }
    const config = backing(tempo(),listen,$<HTMLInputElement>("band").checked);
    session = startRack(audio,config,(step,at) => queue.push({step,at}));
    pulse.hidden = false;
    let origin = audio.currentTime;
    function draw() {
      while (queue.length && queue[0].at <= audio.currentTime) {
        const event = queue.shift()!;
        position?.(event.step);
        const step = event.step % phrase.length, at = event.at;
        if (step === 0) origin = at;
        const i = notes.findIndex(n => n.step >= step);
        show(i < 0 ? 0 : i, phrase[step] === null ? "Next" : "Now");
      }
      pulse.value = Math.max(0,(audio.currentTime-origin)*tempo()/15);
      frame = requestAnimationFrame(draw);
    }
    draw();
  }
  $("hear").onclick = () => run(true);
  $("perform").onclick = () => run(false);
  $("quiet").onclick = () => { clear(); show(0); };
  $("previous").onclick = () => { clear(); show(index-1); };
  $("advance").onclick = () => { clear(); show(index+1); };
  $("pace").oninput = $("band").onchange = clear;
  signal.addEventListener("abort",clear,{once:true});
  show(0);
  return clear;
}
