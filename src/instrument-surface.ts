import { samplerRegionSeconds } from "./sampler-settings.js";
import { createInstrument, instrumentState, parseRackPattern, type InstrumentState, type InstrumentType } from "./rack-instruments.js";
import { context, onRouteExit, plotColour } from "./ui.js";

const paths = {
  play: '<path d="m8 5 12 7-12 7z"/>',
  slide: '<path d="M6 17 17 6m-7 0h7v7"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4zm12 1 5 5m0-5-5 5"/>',
  solo: '<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="4" y="12" width="4" height="7" rx="1"/><rect x="16" y="12" width="4" height="7" rx="1"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
  record: '<circle cx="12" cy="12" r="6"/>',
  edit: '<path d="m15 4 5 5M4 20l5-1L21 7l-4-4L5 15z"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  importAudio: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  reset: '<path d="M3 11a9 9 0 1 1 2.6 7.4M3 4v7h7"/>',
  trash: '<path d="M3 6h18M5 6l1 14h12l1-14M9 6V3h6v3m-5 4v6m4-6v6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  keys: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v14m6-14v14M7 5v8m6-8v8"/>',
  pads: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  wave: '<path d="M2 12h3l3-7 5 14 3-7h6"/>',
  beat: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/>',
  mix: '<path d="M6 4v5m0 4v7m6-16v10m0 4v2m6-16v2m0 4v10M3 9h6m0 5h6m0-8h6"/>',
  effects: '<path d="M3 16c3 0 3-8 6-8s3 8 6 8 3-8 6-8"/>',
  pattern: '<path d="M3 6h4m4 0h4m4 0h2M3 12h2m4 0h8m4 0h1M3 18h6m4 0h4m4 0h1"/>',
} as const;

export function icon(name: keyof typeof paths) {
  return `<svg class="surface-icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
}

export const instrumentViewButtons = `<div class="surface-segments" role="group" aria-label="Instrument view">
  <button type="button" data-instrument-view="play">${icon("play")} Play</button>
  <button type="button" data-instrument-view="shape">${icon("mix")} Shape</button>
  <button type="button" data-instrument-view="source">${icon("wave")} Source</button>
</div>`;

export function bindInstrumentViews(root: HTMLElement, initial = "play", change?: (view: string) => void) {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-instrument-view]")];
  const panels = root.querySelectorAll<HTMLElement>("[data-instrument-panel]");
  function select(view: string) {
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.instrumentView === view));
    for (const panel of panels) panel.hidden = panel.dataset.instrumentPanel !== view;
  }
  for (const button of buttons) button.onclick = () => {
    const view = button.dataset.instrumentView!;
    change?.(view);
    select(view);
  };
  select(initial);
  return select;
}


export function instrumentIdentity(type: InstrumentType, pads = false) {
  if (type === "drums" || pads) return { family: "kit", glyph: "pads", mapping: "Drum kit" } as const;
  if (type === "kick" || type === "hat" || type === "sample") return { family: "percussion", glyph: "beat", mapping: "Percussion" } as const;
  if (type === "sample-patch" || type === "sampler") return { family: "sample", glyph: "wave", mapping: "Sample keyboard" } as const;
  return { family: type === "acid" ? "bass" : "keys", glyph: "keys", mapping: "Keyboard" } as const;
}

export function waveformThumbnail(canvas: HTMLCanvasElement, data: Float32Array) {
  const drawing = canvas.getContext("2d")!;
  drawing.strokeStyle = plotColour("trace");
  drawing.beginPath();
  for (let x = 0; x < canvas.width; x++) {
    const start = Math.floor(x * data.length / canvas.width);
    const end = Math.max(start + 1, Math.floor((x + 1) * data.length / canvas.width));
    let low = 0, high = 0;
    for (let i = start; i < end; i++) {
      low = Math.min(low, data[i]);
      high = Math.max(high, data[i]);
    }
    drawing.moveTo(x + .5, (1 - high) * canvas.height / 2);
    drawing.lineTo(x + .5, (1 - low) * canvas.height / 2 + .5);
  }
  drawing.stroke();
}

export function instrumentAudition() {
  let cleanup: (() => void) | undefined;
  const stop = () => { cleanup?.(); cleanup = undefined; };
  onRouteExit(stop);
  return {
    stop,
    async play(track: InstrumentState) {
      stop();
      const audio = context();
      const at = audio.currentTime + .025;
      let problem: string | undefined;
      const voice = createInstrument(audio, track, at, reason => { problem = reason; });
      voice.output.gain.value = .18;
      const ceiling = audio.createWaveShaper();
      ceiling.curve = Float32Array.from({ length: 257 }, (_, index) => Math.max(-.165, Math.min(.165, index / 128 - 1)));
      voice.output.connect(ceiling).connect(audio.destination);
      const steps = parseRackPattern(track.type, track.pattern);
      const sampler = track.native?.instrument === "sampler" ? track.native.settings : undefined;
      const zone = sampler?.zones[0];
      let hold = .9;
      if (sampler && zone && voice.scheduleNote) {
        const note = Math.max(zone.low, Math.min(zone.high, zone.root));
        const velocity = Math.min(zone.loud / 127, Math.max(zone.quiet / 127, .65));
        if (zone.oneShot) hold = Math.max(hold, samplerRegionSeconds(sampler.recordings[zone.recording], zone, note) + .1);
        voice.scheduleNote(note, at, .24, velocity, false, false);
      }
      else {
        const first = steps.findIndex(step => step.note !== null);
        const firstPattern = parseRackPattern(track.type, instrumentState(track.type, track.id).pattern);
        voice.schedule(first < 0 ? firstPattern : steps, first < 0 ? firstPattern.findIndex(step => step.note !== null) : first, at, .19);
      }
      const timer = window.setTimeout(stop, hold * 1000);
      const dispose = () => {
        clearTimeout(timer);
        voice.dispose(audio.currentTime);
        ceiling.disconnect();
      };
      cleanup = dispose;
      try {
        if (problem) throw Error(problem);
        await audio.resume();
      }
      catch (error) {
        if (cleanup === dispose) stop();
        throw error;
      }
    },
  };
}
