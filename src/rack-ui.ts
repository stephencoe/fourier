import { moveZoneHistory, rememberZone, type SoundHistory } from "./sample-history.js";
import { contextSoundEditor } from "./context-sound-editor.js";
import { contextSoundPicker } from "./context-sound-picker.js";
import { soundAsset } from "./workspace.js";
import { icon, instrumentAudition, instrumentIdentity } from "./instrument-surface.js";
import { rackScoreClock } from "./rack-score.js";
import { openScore } from "./score-workbench.js";
import { scoreRack, type ScoreSelection } from "./score-player.js";
import { pitchName, scoreGrid, scorePhrase, upperBound } from "./music-score.js";
import { compressor, duck } from "./dynamics.js";
import { room } from "./room.js";
import { defaultDelay, defaultSaturation, type EffectSettings } from "./effects.js";
import { defaultDrumKit } from "./drum-kit.js";
import { riffPresets } from "./riff.js";
import { physicalDefault } from "./physical.js";
import { fmDefault } from "./fm.js";
import { openNative } from "./native-patch-ui.js";
import type { NativePatch } from "./native-patch.js";
import { patternEditor, type PatternView } from "./pattern-editor.js";
import { downloadJSON, samplePatch, savePadVariant, type EditablePatch } from "./patch-library.js";
import { openPatch } from "./patch-ui.js";
import { articulation } from "./acid.js";
import { automationSegment, automationTargets, readLane } from "./rack-automation.js";
import { arrangement, arrangements } from "./arrangements.js";
import { inserts } from "./rack-effects.js";
import { arrangementStep, audibleTracks, canAddInstrument, copyRack, copyRackTrack, fitsRackAudio, newRack, packRack, rackFileLimit, rackFromReconstruction, readRack, startRack, trackFromPatch } from "./rack-session.js";
import { acidParameters, instrumentState, instruments, parseRackPattern, rackPatternLimit, synthParameters, type InstrumentState, type InstrumentType, type RackStep } from "./rack-instruments.js";
import type { Reconstruction } from "./reconstruction.js";
import { $, context, labels, onRouteExit, chart, plot, routeSignal, slider } from "./ui.js";
import { soundColour, soundDisplayName } from "./context-sound-picker.js";
import { recordingAsset, type SamplerRecording } from "./sampler-settings.js";

function padName(recording: SamplerRecording) {
  return soundDisplayName({ name: recording.name, provenance: recording.source?.provenance ?? "file" });
}

const samplerHistories = new WeakMap<InstrumentState, SoundHistory>();

let transfer: { source: Reconstruction; buildUp: boolean } | undefined;

export function openInRack(source: Reconstruction, buildUp = false) {
  if (savedRack && !confirm("Replace Rack and discard unsaved changes?")) return;
  transfer = { source, buildUp };
  location.hash = "Rack";
}

let savedRack: ReturnType<typeof newRack> | undefined;

export function openArrangement(config: ReturnType<typeof newRack>) {
  if (savedRack && !confirm("Open this example and replace the current Rack arrangement?")) return;
  savedRack = config;
  resetRack = undefined;
  view = undefined;
  location.hash = "Rack";
}

export function addScoreToRack(score: ScoreSelection, patch: NativePatch, effect?: EffectSettings) {
  const arrangement = scoreRack(score, patch);
  const lane = arrangement.tracks[0];
  if (effect) Object.assign(lane, { insert: effect.kind, effect: { ...effect } });
  if (!savedRack?.tracks.length) {
    savedRack = arrangement;
    resetRack = undefined;
    view = undefined;
  } else {
    if (!canAddInstrument(savedRack.tracks, lane.type)) throw Error("Rack is full for this instrument. Remove a lane to make room.");
    if (!fitsRackAudio(savedRack.tracks, patch)) throw Error("Rack audio exceeds 12 MiB.");
    lane.id = Math.max(0, ...savedRack.tracks.map(track => track.id)) + 1;
    savedRack.tracks.push(lane);
  }
  view ??= { zoom: 1, curves: false, follow: false, scroll: 0 };
  view.selected = lane.id;
  location.hash = "Rack";
}

let editingEffect: { id: number; settings: EffectSettings; bypass: boolean; bpm: number } | undefined;

export function takeRackEffect() {
  const edit = editingEffect;
  editingEffect = undefined;
  return edit;
}

export function rackEffectTargets() {
  return (savedRack ?? newRack()).tracks.map(track => ({
    id: track.id, name: track.name ?? track.patch?.name ?? track.native?.name ?? instruments[track.type].name,
  }));
}

export function applyRackEffect(id: number, settings: EffectSettings, bypass: boolean) {
  const config = savedRack ?? newRack();
  const track = config.tracks.find(track => track.id === id);
  if (!track) throw Error("Rack track is unavailable.");
  track.effect = { ...settings };
  track.insert = settings.kind;
  track.bypass = bypass;
  savedRack = config;
  view ??= { zoom: 1, curves: false, follow: false, scroll: 0 };
  view.selected = id;
  location.hash = "Rack";
}

let resetRack: ReturnType<typeof newRack> | undefined;
let pendingPatch: { patch: EditablePatch; pattern?: string; bpm?: number; openPattern?: boolean } | undefined;
const rackViews = { pattern: "Pattern", sound: "Sound", effects: "Effects", mix: "Mix" } as const;
type RackView = keyof typeof rackViews;
let view: { loopBar?: number; patternViews?: Map<number, PatternView>; panel?: RackView; selected?: number; zoom: number; curves: boolean; follow: boolean; scroll: number } | undefined;

export function addPatchToRack(patch: EditablePatch, pattern?: string, bpm?: number, openPattern = false) {
  const tracks = savedRack?.tracks ?? (openPattern ? [] : newRack().tracks);
  if (!canAddInstrument(tracks, patch.instrument === "sample" ? "sample-patch" : patch.instrument)) throw new Error("Rack is full. Remove a track to make room.");
  const snapshot = patch.instrument === "sampler" ? trackFromPatch(patch, 1).native! : patch.instrument !== "sample" ? structuredClone(patch) : tracks.map(track => track.patch).find(item => item && item.id === patch.id &&
    item.name === patch.name && item.root === patch.root && item.auditionOctave === patch.auditionOctave && item.sound.id === patch.sound.id &&
    item.original.id === patch.original.id && JSON.stringify(item.shape) === JSON.stringify(patch.shape)) ?? patch;
  if (!fitsRackAudio(tracks, snapshot)) throw new Error("Rack audio exceeds 12 MiB. Remove a sample track to make room.");
  pendingPatch = { patch: snapshot, pattern, bpm, openPattern };
  location.hash = "Rack";
}


export function rackWorkbench() {
  if (transfer) { resetRack = undefined; view = undefined; }
  const config = transfer ? rackFromReconstruction(transfer.source)
    : savedRack ?? (pendingPatch?.openPattern ? { ...newRack(), bars: 1, tracks: [] } : newRack());
  if (transfer) {
    const [acid, kick, hat, clap] = config.tracks;
    if (transfer.buildUp) {
      config.arrangement = "acid";
      config.buildUp = true;
      config.stage = 1;
      acid.layer = 3;
      acid.mute = false;
      acid.send = 0.25;
      acid.insert = "Saturation";
      for (const percussion of [kick, hat, clap]) percussion.mute = false;
      hat.layer = clap.layer = 2;
      const keys = instrumentState("synth", 5);
      keys.layer = 4;
      keys.pattern = ". . 65 . . . 68 . . . 72 . . . 68 . | . . 63 . . . 67 . . . 70 . . . 67 .";
      config.tracks.push(keys);
    }
    transfer = undefined;
  }
  let initial = resetRack ?? copyRack(config);
  let importRequest = 0;
  let nextId = Math.max(0, ...config.tracks.map(track => track.id)) + 1;
  let frame = 0;
  let currentStep = -1;
  const queuedSteps: { step: number; time: number }[] = [];
  let player: ReturnType<typeof startRack> | undefined;
  const root = $("content");
  root.innerHTML = `
    <h1>Rack</h1>
    <div class="rack-transport">
    <div class="row transport" role="group" aria-label="Playback">
      <button id="play" aria-label="Play" title="Play">${icon("play")}</button>
      <button id="stop" aria-label="Stop" title="Stop">${icon("stop")}</button>
      <span role="status" id="status"></span>
    </div>
    <div class="row rack-tools">
      ${slider("rack-tempo", "Tempo (BPM)", 60, 180, config.bpm)}
    </div>
    <p id="rack-score-clock" hidden>Tempo, meter and loop follow the score.</p>
    <p id="rack-pitch-status" role="status" hidden></p>
    <p id="rack-position" aria-label="Playback position">Stopped</p>
    </div>
    <section aria-labelledby="rack-arrangement-title">
      <div class="surface-heading rack-arrangement-heading"><h2 id="rack-arrangement-title">Arrangement</h2>
      <details class="rack-library"><summary>Arrangement library and display</summary>
      <div class="row">
        <label>Library <select id="library-rack">${Object.entries(arrangements).map(([id,a]) => `<option value="${id}">${a.name}</option>`).join("")}</select></label>
        <button id="audition-rack">Listen before loading</button>
        <button id="rack-demo">Load arrangement</button>
      </div>
      <p id="rack-preview"></p>
      <label><input type="checkbox" id="curves"> Show automation curves</label>
      </details></div>
      <div class="surface-toolbar">
        <label>Loop <select id="rack-bars">${[1, 2, 3, 4].map(n => `<option>${n}</option>`).join("")}</select> bars</label>
        <label id="rack-stage-label" hidden>Build-up stage <select id="rack-stage">
        </select></label>
        <label>Zoom <select id="zoom"><option>Beats</option><option selected>Fit</option><option>Bar</option><option>Track</option></select></label>
        <label><input type="checkbox" id="follow"> Follow</label>
      </div>
      <div id="rack-arrangement" tabindex="0" role="region" aria-label="Arrangement lanes"></div>
    </section>
    <div class="row rack-tools rack-add">
      <label>Instrument <select id="rack-type">${Object.entries(instruments).filter(([type]) => type !== "sample-patch" && type !== "sampler").map(([type, definition]) =>
        `<option value="${type}">${definition.name}</option>`).join("")}</select></label>
      <button id="rack-add">${icon("plus")} Add track</button>
      <button id="rack-voice">${icon("record")} Add voice</button><a href="#Instruments">Instrument library</a>
    </div>
    <section class="rack-workspace" aria-labelledby="rack-track-title">
      <div class="rack-track-heading">
        <h2 id="rack-track-title"></h2>
        <div id="rack-track-actions" role="group" aria-label="Track actions" hidden>
          <button type="button" id="rack-track-reset" aria-label="Reset instrument" title="Reset instrument">${icon("reset")}</button>
          <button type="button" id="rack-track-remove" aria-label="Remove track" title="Remove track">${icon("trash")}</button>
        </div>
      </div>
      <div id="rack-views" class="surface-segments" role="group" aria-label="Track view">
        ${Object.entries(rackViews).map(([id, name]) =>
          `<button data-rack-view="${id}">${icon(({ pattern: "pattern", sound: "wave", effects: "effects", mix: "mix" } as const)[id as RackView])} ${name}</button>`).join("")}
      </div>
      <div id="rack-tracks"></div>
      <p id="rack-empty">Add an instrument to start a track.</p>
      <details id="rack-routing" hidden>
        <summary>Signal routing</summary>
        <p>Instrument → insert → gain and mute/solo → mix → output ceiling.</p>
        <p>Sidechain listens to Kick lanes before level and mute. Post-gain sends feed the shared dotted-eighth delay with 27% feedback.</p>
        <label><input id="rack-echo" type="checkbox"> Shared delay enabled</label>
      </details>
    </section>
    <details class="rack-files"><summary>Arrangement files</summary>
    <div class="row rack-tools">
      <button id="rack-reset">Reset Rack</button>
      <button id="rack-export">Download arrangement</button>
      <small id="rack-assets" hidden>Download includes sample audio and its original.</small>
      <label>Load arrangement <input id="rack-import" type="file" accept=".json,application/json"></label>
    </div></details><p id="rack-message" role="status"></p>`;

  const tracks = $("rack-tracks");
  const status = $("status");
  const message = $("rack-message");
  const type = $<HTMLSelectElement>("rack-type");
  const timeline = $("rack-arrangement");
  const position = $("rack-position");
  const loopLength = $<HTMLSelectElement>("rack-bars");
  const echo = $<HTMLInputElement>("rack-echo");
  const stage = $<HTMLSelectElement>("rack-stage");
  const add = $<HTMLButtonElement>("rack-add");

  const zoom = $<HTMLSelectElement>("zoom");
  const curves = $<HTMLInputElement>("curves");
  let selected = view?.selected ?? config.tracks[0]?.id;
  let panel: RackView = view?.panel ?? "pattern";
  const soundEditor = contextSoundEditor(root);
  let loopBar = view?.loopBar;
  let clipboard: { type: InstrumentType; steps: RackStep[] } | undefined;
  function setLoopBar(bar?: number) {
    loopBar = bar;
    player?.loopBar(bar);
  }
  const patternViews = view?.patternViews ?? new Map<number, PatternView>();
  const auditionSound = instrumentAudition();
  const voicePicker = contextSoundPicker(root);
  const voiceButton = $<HTMLButtonElement>("rack-voice");
  const viewButtons = [...$("rack-views").querySelectorAll<HTMLButtonElement>("button")];
  for (const button of viewButtons) button.onclick = () => {
    auditionSound.stop();
    panel = button.dataset.rackView as RackView;
    showWorkspace();
    paintPlayhead();
  };
  const follow = $<HTMLInputElement>("follow");
  if (view) {
    zoom.selectedIndex = view.zoom;
    curves.checked = view.curves;
    follow.checked = view.follow;
  }
  function allocateTrackId() {
    if (nextId > 1e9) nextId = 1;
    while (config.tracks.some(track => track.id === nextId)) nextId++;
    return nextId++;
  }
  if (pendingPatch) {
    const { patch, pattern, bpm, openPattern } = pendingPatch;
    const track = trackFromPatch(patch, allocateTrackId());
    if (pattern !== undefined) {
      parseRackPattern(track.type, pattern);
      track.pattern = pattern;
    }
    if (!savedRack && bpm !== undefined) config.bpm = bpm;
    config.tracks.push(track);
    selected = track.id;
    panel = openPattern ? "pattern" : "sound";
    message.textContent = openPattern ? "Beat ready. Press Play or change the steps in Pattern."
      : "Patch added. Press Play to hear it in the arrangement.";
    pendingPatch = undefined;
  }
  function trackName(track: InstrumentState) {
    if (track.name) return track.name;
    if (track.patch) return soundDisplayName({ name: track.patch.name, provenance: track.patch.sound.provenance });
    return track.native?.name ?? instruments[track.type].name;
  }
  function select(id: number) {
    auditionSound.stop();
    selected = id;
    renderArrangement();
  }
  curves.onchange = zoom.onchange = () => renderArrangement();
  let span = 0;
  timeline.addEventListener("touchstart", event => {
    if (event.touches.length === 2) span = Math.abs(event.touches[0].clientX - event.touches[1].clientX);
  });
  timeline.addEventListener("touchmove", event => {
    if (event.touches.length !== 2 || !event.cancelable) return;
    event.preventDefault();
    const distance = Math.abs(event.touches[0].clientX - event.touches[1].clientX);
    if (Math.abs(distance - span) > 45) {
      zoom.selectedIndex = Math.max(0, Math.min(3, zoom.selectedIndex + Math.sign(distance - span)));
      span = distance;
      renderArrangement();
    }
  }, { passive: false });

  function updateAdd() {
    voiceButton.disabled = !canAddInstrument(config.tracks, "sample-patch");
    add.disabled = !canAddInstrument(config.tracks, type.value as InstrumentType);
    $("rack-assets").hidden = !config.tracks.some(track => track.patch);
  }

  function arrangementGrid() {
    const clock = config.scoreClock;
    if (!clock) return;
    const quarter = clock.ppq;
    return {
      ticks: clock.to - clock.from, from: clock.from, ppq: quarter,
      marks: scoreGrid(clock, clock.to).filter(mark => mark.tick >= clock.from),
    };
  }

  let scoreGridView: ReturnType<typeof arrangementGrid>;

  function paintPlayhead() {
    if (currentStep < 0) {
      timeline.style.removeProperty("--rack-playhead");
      position.textContent = "Stopped";
    } else {
      const grid = scoreGridView;
      const visualSteps = grid ? 4 * grid.ticks / grid.ppq : 16 * config.bars;
      timeline.style.setProperty("--rack-playhead", String(currentStep * 16 * config.bars / visualSteps));
      if ($<HTMLInputElement>("follow").checked) {
        const width = timeline.querySelector(".rack-measures")!.clientWidth;
        timeline.scrollLeft = width * currentStep / visualSteps - timeline.clientWidth / 4;
      }
      const at = grid ? grid.from + currentStep * grid.ppq / 4 : 0;
      const mark = grid?.marks[upperBound(grid.marks, at, mark => mark.tick) - 1];
      position.textContent = mark ? `Bar ${mark.bar} · Beat ${mark.beat}` :
        grid ? `Beat ${(currentStep / 4 + 1).toFixed(2)}` : `Bar ${Math.floor(currentStep / 16) + 1} · Beat ${Math.floor(currentStep % 16 / 4) + 1}`;
    }
    const selectedPattern = tracks.querySelector<HTMLElement>(".rack-track:not([hidden]) [data-pattern-editor]");
    if (selectedPattern) {
      selectedPattern.dataset.playStep = String(config.scoreClock || currentStep < 0 ? -1 :
        currentStep % (16 * Number(selectedPattern.querySelector<HTMLSelectElement>("[data-length]")?.value ?? 1)));
      selectedPattern.dispatchEvent(new Event("pattern-playhead"));
    }
    for (const lane of timeline.querySelectorAll(".rack-events")) {
      const now = [...lane.children].find(cell => (cell as HTMLElement).dataset.step === String(currentStep));
      lane.classList.toggle("rack-onset", Boolean(now) && !lane.classList.contains("rack-silent"));
    }
  }

  function showWorkspace() {
    const track = config.tracks.find(track => track.id === selected);
    $("rack-track-title").textContent = track ? trackName(track) : "Tracks";
    $("rack-empty").hidden = !!track;
    $("rack-views").hidden = !track;
    $("rack-track-actions").hidden = !track;
    $("rack-routing").hidden = !track || panel !== "effects";
    for (const button of viewButtons) button.setAttribute("aria-pressed", String(button.dataset.rackView === panel));
    for (const card of tracks.querySelectorAll<HTMLElement>(".rack-track")) {
      card.hidden = Number(card.dataset.id) !== selected;
      for (const region of card.querySelectorAll<HTMLElement>("[data-rack-panel]")) region.hidden = region.dataset.rackPanel !== panel;
      if (!card.hidden && panel === "pattern" && !track?.score)
        card.querySelector("[data-pattern-editor]")?.dispatchEvent(new Event("pattern-show"));
    }
  }

  function renderArrangement() {
    if (!config.tracks.some(track => track.id === selected)) selected = config.tracks[0]?.id;
    showWorkspace();
    const level = zoom.selectedIndex;
    timeline.style.setProperty("--measure", ["0px","0px","max(22rem, 75vw)","52rem"][level]);
    const active = new Set(audibleTracks(config.tracks, config.stage).filter(track => track.gain > 0));
    const grid = scoreGridView = arrangementGrid();
    timeline.classList.toggle("rack-score-timeline", !!grid);
    timeline.style.setProperty("--rack-bars", String(config.bars));
    timeline.innerHTML = `
      <div class="rack-lane">
        <span>Bar</span>
        <div class="rack-measures">${grid ? grid.marks.filter(mark => mark.beat === 1).slice(0, 256).map(mark =>
          `<span class="rack-score-bar" style="left:${100 * (mark.tick - grid.from) / grid.ticks}%">${mark.bar}</span>`).join("") :
          Array.from({ length: config.bars }, (_, bar) => `<span aria-label="Bar ${bar + 1}">${bar + 1}</span>`).join("")}</div>
      </div>`;
    for (const track of config.tracks) {
      const definition = instruments[track.type];
      const events = parseRackPattern(track.type, track.pattern);
      const sampler = track.native?.instrument === "sampler" ? track.native.settings : undefined;
      const padNames = new Map(sampler?.builderView
        ? sampler.zones.map(zone => [zone.low, zone.name ?? padName(sampler.recordings[zone.recording])]) : []);
      const lane = document.createElement("div");
      lane.className = "rack-lane";
      const identity = identityFor(track);
      lane.dataset.family = identity.family;
      const enabled = active.has(track);
      lane.innerHTML = `<span><small>${enabled ? "On" : "Silent"}${config.buildUp ? " · " + track.layer : ""}</small></span>
        <div class="rack-events ${enabled ? "" : "rack-silent"}"></div>`;
      lane.lastElementChild!.setAttribute("aria-label", trackName(track) + " pattern");
      const focus = level === 3 && selected === track.id;
      const label = document.createElement("button");
      label.innerHTML = icon(identity.glyph);
      const words = document.createElement("span");
      words.append(trackName(track), lane.firstElementChild!.firstElementChild!);
      label.append(words);
      label.setAttribute("aria-pressed", String(selected === track.id));
      label.setAttribute("aria-label", `${trackName(track)}, track ${track.id}`);
      label.onclick = () => {
        select(track.id);
        timeline.querySelectorAll("button")[config.tracks.indexOf(track)].focus({ preventScroll: true });
      };
      lane.firstElementChild!.replaceWith(label);
      const cells = lane.lastElementChild as HTMLElement;
      cells.style.height = focus ? "5rem" : "2.5rem";
      if (track.score || grid) {
        const part = track.score;
        const ppq = grid?.ppq ?? 4;
        const from = grid?.from ?? 0;
        const length = grid?.ticks ?? config.bars * 16;
        const notes = part ? scorePhrase(part.document, part.phrase).notes.map(note => ({
          pitch: note.pitch, tick: note.tick * ppq / part.document.ppq, duration: note.duration * ppq / part.document.ppq,
        })) : Array.from({ length: Math.min(4096, Math.ceil(length * 4 / ppq)) }, (_, index) => {
          const note = events[index % events.length].note;
          return note === null ? [] : [{ pitch: note, tick: from + index * ppq / 4, duration: ppq * .175 }];
        }).flat();
        const visible = notes.filter(note => note.tick < from + length && note.tick + note.duration > from).slice(0, 1024);
        const low = Math.min(...visible.map(note => note.pitch));
        const span = Math.max(1, Math.max(...visible.map(note => note.pitch)) - low);
        if (grid) {
          const marks = grid.marks;
          const stride = Math.max(1, Math.ceil(marks.length / 128));
          for (let i = 0; i < marks.length; i += stride) {
            const mark = marks[i];
            const line = document.createElement("span");
            line.className = "rack-score-beat";
            line.classList.toggle("bar", mark.beat === 1);
            line.style.left = `${100 * (mark.tick - from) / length}%`;
            cells.append(line);
          }
        }
        for (const note of visible) {
          const left = Math.max(0, note.tick - from);
          const right = Math.min(length, note.tick + note.duration - from);
          const cell = document.createElement("span");
          cell.className = "rack-event rack-score-note";
          cell.dataset.step = String(Math.floor(left * 4 / ppq));
          cell.style.left = `${100 * left / length}%`;
          cell.style.width = `${100 * (right - left) / length}%`;
          cell.style.top = `${(1 - (note.pitch - low) / span) * 65}%`;
          cell.title = definition.pitched ? pitchName(note.pitch) : "Hit";
          cells.append(cell);
        }
        lane.lastElementChild!.setAttribute("aria-label", trackName(track) + " score");
        timeline.append(lane);
        continue;
      }
      const notes = events.flatMap(e => e.note === null ? [] : [e.note]);
      const low = Math.min(...notes);
      const spread = Math.max(1, Math.max(...notes) - low);
      const patch = acidParameters(track.parameters);
      const overview = !level || (level === 3 && !focus);
      for (let step = 0; step < config.bars * 16; step++) {
        const { barStart, index } = arrangementStep(step, events.length);
        const event = events[barStart + index];
        if (overview) {
          // One mark per occupied beat.
          if (index % 4 || !events.slice(barStart + index, barStart + index + 4).some(e => e.note !== null)) continue;
        } else if (event.note === null && level < 2) continue;
        const cell = document.createElement("span");
        cell.dataset.step = String(step);
        cell.className = "rack-event";
        cell.style.gridColumn = (step + 1) + (overview ? " / span 4" : "");
        cell.style.gridRow = "1";
        const note = event.note;
        const name = note === null ? "Rest" : !definition.pitched ? "Hit" : padNames.get(note) ??
          ["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"][note % 12] + (Math.floor(note / 12) - 1);
        const { accent, tie, legato } = articulation(events.slice(barStart, barStart + 16), index, patch);
        const gate = track.type === "acid" ? tie ? 1 : legato ? Math.max(.85, patch.gate) : patch.gate : .7;
        const names = [name, ...(event.additional ?? []).map(hit => padNames.get(hit.note!) ?? pitchName(hit.note!))];
        const info = names.join(" + ") + (accent ? " !" : "") + (tie ? " ↗" : "");
        cell.title = `Bar ${Math.floor(step / 16) + 1}, step ${index + 1}, ${!overview ? info : "Active beat"}`;
        if (!overview && note !== null && definition.pitched) {
          cell.style.top = (1 - (note - low) / spread) * (focus ? 60 : 68) + "%";
          cell.style.setProperty("--gate", gate * 100 + "%");
        }
        if (!overview && note === null) cell.classList.add("rest");
        if (accent && !overview) cell.classList.add("accent");
        if (!overview && level >= 2) cell.textContent = note === null ? "·" : focus ?
          info + (definition.pitched && !track.patch ? " " + Math.round(gate * 100) + "%" : "") : accent ? "!" : tie ? "↗" : "";
        cell.setAttribute("role", "img");
        cell.setAttribute("aria-label", cell.title);
        cells.append(cell);
      }
      timeline.append(lane);
      if (curves.checked) for (const key of automationTargets) {
        const curve = track.automation[key];
        const parameter = definition.parameters.find(p => p.id === key);
        if (!curve || !parameter || !("min" in parameter)) continue;
        const points: string[] = [];
        for (let step = 0; step < config.bars * 16; step++) {
          automationSegment(curve, step, config.bars, track.parameters[key]).forEach((v, i) =>
            points.push(`${step+i},${99 - 98*(v-parameter.min)/(parameter.max-parameter.min)}`));
        }
        const row = document.createElement("div");
        row.className = "rack-lane";
        row.innerHTML = `<span>${key}</span><div class="rack-events"><svg width="100%" height="36" viewBox="0 0 ${config.bars*16} 100" preserveAspectRatio="none"><polyline points="${points.join(" ")}" stroke="currentColor" vector-effect="non-scaling-stroke" stroke-width="2" fill="none"/></svg></div>`;
        timeline.append(row);
      }
    }
    paintPlayhead();
  }

  const samples = new Float32Array(512);
  function monitor(audio: AudioContext) {
    let changed = false;
    while (queuedSteps.length && queuedSteps[0].time <= audio.currentTime) {
      currentStep = queuedSteps.shift()!.step;
      changed = true;
    }
    if (changed) paintPlayhead();
    for (const meter of tracks.querySelectorAll<HTMLMeterElement>(".rack-track:not([hidden]) [data-rack-panel=mix]:not([hidden]) meter")) {
      const analyser = player?.meter(Number(meter.dataset.track));
      if (!analyser) continue;
      analyser.getFloatTimeDomainData(samples);
      meter.value = samples.reduce((peak, n) => Math.max(peak, Math.abs(n)), 0);
    }
    frame = requestAnimationFrame(() => monitor(audio));
  }

  function identityFor(track: InstrumentState) {
    return instrumentIdentity(track.type, track.native?.instrument === "sampler" && track.native.settings.builderView === "pads");
  }

  function renderTrack(track: InstrumentState) {
    const definition = instruments[track.type];
    const automation = definition.parameters.filter(parameter =>
      "min" in parameter && automationTargets.some(target => target === parameter.id));
    const card = document.createElement("fieldset");
    card.className = "rack-track";
    card.dataset.family = identityFor(track).family;
    card.dataset.id = String(track.id);
    card.innerHTML = `

      <div data-rack-panel="mix">
      <div class="row rack-mix">
        <meter aria-label="Channel peak" data-track="${track.id}" max="0.24"></meter>
        ${slider(`rack-gain-${track.id}`, "Gain", 0, 1, track.gain, 0.01)}
        <button type="button" name="mute" aria-label="Mute" title="Mute" aria-pressed="${track.mute}">${icon("mute")}</button>
        <button type="button" name="solo" aria-label="Solo" title="Solo" aria-pressed="${track.solo}">${icon("solo")}</button>
      </div></div>
      <div data-rack-panel="sound">
        <label>Track name <input name="track-name" maxlength="80" autocomplete="off"></label>
        <div class="row"><button name="audition-sound">${icon("play")} Audition sound</button>
        <small>${identityFor(track).mapping}</small></div>
        ${hasWave(track) ? chart(`rack-wave-${track.id}`, "Sample waveform") : ""}
        ${track.patch ? '<button name="source">Open sample in Instruments</button>' : ""}
        ${track.type === "synth" || track.type === "acid" || track.type === "fm" || track.type === "drums" || track.type === "physical" || track.type === "sampler" || track.type === "riff" ? '<button name="workbench">Open in Instruments</button>' : ""}
        <div class="row rack-parameters">${definition.parameters.map(parameter => {
          const current = track.parameters[parameter.id];
          if ("choices" in parameter) return `<label>${parameter.label}<select data-param="${parameter.id}">
            ${parameter.choices.map((choice, index) => `<option value="${index}" ${index === current ? "selected" : ""}>${choice}</option>`).join("")}
            </select></label>`;
          const id = `rack-${track.id}-${parameter.id}`;
          return slider(id, parameter.label, parameter.min, parameter.max, current, parameter.step)
            .replace("<input ", `<input data-param="${parameter.id}" `);
        }).join("")}</div>
      </div><div data-rack-panel="pattern">
        <div ${track.score ? "hidden" : ""}>
        ${track.native?.instrument === "sampler" && !track.native.settings.builderView && track.native.settings.zones.length === 1
          ? '<button type="button" name="edit-voice">' + icon("edit") + ' Edit pitched sound</button>' : ""}
        <div data-pattern-editor></div><details><summary>Precise pattern text</summary>
        <label>${track.type === "drums" ? "Drum masks (00–FF), append ! for Accent" : definition.pitched ? "Notes 24–84, dot for rest" : "Triggers (1 or 0)"}
          <textarea name="pattern" rows="2" maxlength="${rackPatternLimit(track.type)}"></textarea></label>
        ${track.type === "acid" ? "<small>Append ! for accent or ~ for slide.</small>" : track.type === "sampler" ? "<small>Join simultaneous hits with +, for example 60+61.</small>" : ""}
        <small>16 steps per bar. Separate bars with |.</small>
        <small class="rack-error" aria-live="polite"></small>
      </details></div>
      ${track.score ? '<p class="rack-score-label"></p><button name="score-editor">Edit or practise score</button>' : ''}
      </div><div data-rack-panel="effects">
        <div class="row rack-tools">
          <label>Insert <select name="insert">${inserts.map(insert =>
            `<option ${insert === track.insert ? "selected" : ""}>${insert}</option>`).join("")}</select></label>
          ${track.effect ? `<small>${track.effect.kind === "Reverb" ? `Room ${track.effect.decay} s` : track.effect.kind === "Delay" ? `${track.effect.steps} sixteenths · ${track.effect.feedback.toFixed(2)} feedback` : track.effect.kind === "Saturation" ? `Drive ${track.effect.drive.toFixed(2)}` : `${track.effect.threshold} dB · ${track.effect.ratio}∶1`}</small>` : ""}
          <button name="edit-effect">Edit in Effects Workbench</button>
          <label><input name="bypass" type="checkbox" ${track.bypass ? "checked" : ""}> Bypass insert</label>
          ${slider(`rack-send-${track.id}`, "Shared delay send", 0, 1, track.send, 0.01)}
        </div>
      ${automation.length ? `<details>
        <summary>Automation</summary>
        <p>Enter beat:value pairs in order, for example 1:300 5:900. Beats 1, 5, 9 and 13 start bars. Clear the points to use the patch setting.</p>
        ${automation.map(parameter => `<fieldset data-automation="${parameter.id}">
          <legend>${parameter.label}</legend>
          <div class="row">
            <label>Interpolation <select name="mode"><option value="step">Step</option><option value="linear">Linear</option></select></label>
            <label>Points <input name="points" maxlength="240" type="text" autocomplete="off"></label>
          </div>
          <small class="rack-error" aria-live="polite"></small>
        </fieldset>`).join("")}
      </details>` : ""}
      </div>`;
    if (track.score) {
      card.querySelector(".rack-score-label")!.textContent = "Score · " + scorePhrase(track.score.document, track.score.phrase).name;
      card.querySelector<HTMLButtonElement>("[name=score-editor]")!.onclick = () => {
        openScore(track.score!, track.native, score => {
          track.score = score;
          if (config.scoreClock && config.tracks.length === 1) config.scoreClock = rackScoreClock(score);
        });
      };
    }
    const rename = card.querySelector<HTMLInputElement>("[name=track-name]")!;
    rename.value = track.name ?? "";
    rename.placeholder = trackName(track);
    for (const setting of ["mute", "solo"] as const) {
      const button = card.querySelector<HTMLButtonElement>(`[name=${setting}]`)!;
      button.onclick = () => {
        track[setting] = !track[setting];
        button.setAttribute("aria-pressed", String(track[setting]));
        player?.sync();
        renderArrangement();
      };
    }
    const preview = card.querySelector<HTMLButtonElement>("[name=audition-sound]")!;
    preview.onclick = () => {
      if (player || audition) stop();
      void auditionSound.play(track).catch(error => { message.textContent = (error as Error).message; });
    };
    const source = card.querySelector<HTMLButtonElement>("[name=source]");
    if (source) source.onclick = () => {
      const patch = track.patch!;
      openPatch({ ...patch, root: track.parameters.root,
        ...(patch.shape && { shape: { ...patch.shape, cutoff: track.parameters.cutoff } }) }, true, updated => {
        if (!fitsRackAudio(config.tracks.filter(item => item !== track), updated)) throw Error("Rack audio exceeds 12 MiB.");
        const replacement = trackFromPatch(updated, track.id);
        track.patch = replacement.patch;
        track.parameters = replacement.parameters;
      });
    };
    const workbench = card.querySelector<HTMLButtonElement>("[name=workbench]");
    if (workbench) workbench.onclick = () => {
      const metadata = { version: 2 as const, id: crypto.randomUUID(), name: track.native?.name ?? definition.name };
      const patch: NativePatch = track.type === "acid"
        ? { ...metadata, instrument: "acid", settings: acidParameters(track.parameters) }
        : track.native?.instrument === "sampler"
          ? track.native
        : track.type === "riff"
          ? { ...metadata, instrument: "riff", settings: track.native?.instrument === "riff" ? track.native.settings : riffPresets[0] }
        : track.type === "physical"
          ? { ...metadata, instrument: "physical", settings: track.native?.instrument === "physical" ? track.native.settings : physicalDefault }
        : track.type === "drums"
          ? { ...metadata, instrument: "drums", settings: track.native?.instrument === "drums" ? track.native.settings : defaultDrumKit }
          : track.type === "fm"
          ? { ...metadata, instrument: "fm", settings: track.native?.instrument === "fm" ? track.native.settings : fmDefault }
          : { ...metadata, instrument: "synth", settings: synthParameters(track.parameters,
            track.native?.instrument === "synth" ? track.native.settings : undefined) };
      openNative(patch, updated => {
        if (!fitsRackAudio(config.tracks.filter(item => item !== track), updated)) throw Error("Rack audio exceeds 12 MiB.");
        const replacement = trackFromPatch(updated, track.id);
        track.native = replacement.native;
        track.parameters = replacement.parameters;
        samplerHistories.delete(track);
      }, "Rack", "Apply to Rack instance", track);
    };
    card.querySelector<HTMLButtonElement>("[name=edit-effect]")!.onclick = () => {
      const settings = track.effect ?? (track.insert === "Compression" ? compressor : track.insert === "Sidechain" ? duck : track.insert === "Reverb" ? room : track.insert === "Saturation" ? defaultSaturation : defaultDelay);
      editingEffect = { id: track.id, settings: { ...settings }, bypass: track.bypass, bpm: config.bpm };
      location.hash = "Effects";
    };
    const pattern = card.querySelector("textarea")!;
    const error = card.querySelector(".rack-error")!;
    pattern.value = track.pattern;
    const sampler = track.native?.instrument === "sampler" ? track.native.settings : undefined;
    function soundTarget(note: number, trigger: HTMLButtonElement, pitched = false): Parameters<typeof soundEditor.open>[0] | undefined {
      const patch = track.native;
      if (patch?.instrument !== "sampler") return;
      const target = patch.settings.zones.find(zone => zone.low === note);
      if (!target) return;
      const zones = (draft: typeof target) => patch.settings.zones.map(zone => zone === target ? draft : zone);
      const history: SoundHistory = samplerHistories.get(track) ?? new Map();
      samplerHistories.set(track, history);
      const entries = history.get(note);
      const historyAction = (direction: "undo" | "redo") => entries?.[direction].length ? () => {
        track.native = { ...patch, settings: moveZoneHistory(history, patch.settings, note, direction) };
      } : undefined;
      const recording = patch.settings.recordings[target.recording];
      const source = recording.source;
      const original = !source ? recording : patch.settings.recordings.find(item => item.source?.id === source.originId);
      return {
        name: target.name ?? padName(recording), label: `Rack lane ${config.tracks.indexOf(track) + 1} · ${trackName(track)}`,
        sound: recordingAsset(recording), origin: original && recordingAsset(original),
        settings: patch.settings, zone: target, trigger, pitched,
        save(draft) { return savePadVariant(patch.settings, draft, draft.name ?? padName(recording)); },
        history: { undo: historyAction("undo"), redo: historyAction("redo") },
        beat: {
          duration: () => (60 / config.bpm / 4) * .82,
          preview(draft) {
            if (track.native?.instrument === "sampler")
              player?.setSamplerZones(track.id, draft ? zones(draft) : track.native.settings.zones);
          },
        },
        apply(draft) {
          rememberZone(history, note, target, draft);
          track.native = { ...patch, settings: { ...patch.settings, zones: zones(draft) } };
        },
      };
    }
    const pitchedEdit = card.querySelector<HTMLButtonElement>("[name=edit-voice]");
    if (pitchedEdit && sampler) pitchedEdit.onclick = () => {
      const target = soundTarget(sampler.zones[0].low, pitchedEdit, true);
      if (target) soundEditor.open(target);
    };
    const padRows = sampler?.builderView === "pads" && sampler.zones.length ? [...sampler.zones].sort((a, b) => a.low - b.low)
      .map(zone => {
        const note = zone.low;
        const recording = sampler.recordings[zone.recording];
        const lineage = recording.source?.originId;
        return {
          note, name: zone.name ?? padName(recording), source: recording.name,
          family: lineage ? soundColour(lineage) : identityFor(track).family,
          edit(trigger: HTMLButtonElement) {
            const target = soundTarget(note, trigger);
            if (target) soundEditor.open(target);
          },
          audition(trigger: HTMLButtonElement) {
            const target = soundTarget(note, trigger);
            if (target) soundEditor.audition(target);
          },
        };
      }) : undefined;
    const patternView = patternViews.get(track.id) ?? {};
    patternViews.set(track.id, patternView);
    const refreshPattern = patternEditor(card.querySelector("[data-pattern-editor]")!, track.type, track.pattern, text => {
      pattern.value = text;
      pattern.dispatchEvent(new Event("input", { bubbles: true }));
    }, false, padRows, patternView, config.scoreClock ? undefined : {
      readBar: type => clipboard?.type === type ? clipboard.steps : undefined,
      copyBar: (type, steps) => { clipboard = { type, steps }; },
      arrangementBars: () => config.bars,
      loopBar: () => loopBar,
      setLoopBar,
    });
    for (const editor of card.querySelectorAll<HTMLElement>("[data-automation]")) {
      const id = editor.dataset.automation as keyof typeof track.automation;
      const parameter = automation.find(item => item.id === id)!;
      if (!("min" in parameter)) continue;
      const mode = editor.querySelector<HTMLSelectElement>("select")!;
      const points = editor.querySelector("input")!;
      const feedback = editor.querySelector(".rack-error")!;
      const lane = track.automation[id];
      mode.value = lane?.mode ?? "step";
      points.value = lane?.points.map(point => `${point.beat}:${point.value}`).join(" ") ?? "";
      editor.oninput = event => {
        event.stopPropagation();
        try {
          const values = points.value.trim().split(/\s+/).filter(Boolean).map(point => {
            const [beat, value, ...extra] = point.split(":");
            return { beat: Number(beat), value: value && !extra.length ? Number(value) : NaN };
          });
          if (values.length) track.automation[id] = readLane(mode.value, values, parameter.min, parameter.max);
          else delete track.automation[id];
          renderArrangement();
          feedback.textContent = "";
          points.removeAttribute("aria-invalid");
        } catch (problem) {
          feedback.textContent = (problem as Error).message;
          points.setAttribute("aria-invalid", "true");
        }
      };
    }
    card.oninput = event => {
      const input = event.target as HTMLInputElement | HTMLSelectElement;
      if (input === (pattern as HTMLElement)) {
        try {
          parseRackPattern(track.type, pattern.value);
          track.pattern = pattern.value.trim();
          refreshPattern(track.pattern);
          pattern.removeAttribute("aria-invalid");
          error.textContent = "";
        } catch (problem) {
          pattern.setAttribute("aria-invalid", "true");
          error.textContent = (problem as Error).message;
        }
      } else if (input.dataset.param) {
        track.parameters[input.dataset.param] = Number(input.value);
        player?.patch(track.id);
      } else if (input instanceof HTMLSelectElement && input.name === "insert") {
        track.insert = inserts[input.selectedIndex];
        if (track.effect?.kind !== track.insert) delete track.effect;
      } else if (input instanceof HTMLInputElement && input.name === "bypass") {
        track.bypass = input.checked;
      } else if (input instanceof HTMLInputElement && input.id.startsWith("rack-send-")) {
        track.send = input.valueAsNumber;
      } else if (input === rename) {
        const name = rename.value.trim();
        if (name) track.name = name;
        else delete track.name;
      } else if (input instanceof HTMLInputElement) {
        track.gain = input.valueAsNumber;
      }
      player?.sync();
      renderArrangement();
      labels();
    };
    return card;
  }

  $("rack-track-reset").onclick = () => {
    const track = config.tracks.find(track => track.id === selected);
    const card = tracks.querySelector<HTMLElement>(".rack-track:not([hidden])");
    if (!track || !card || !confirm(`Reset ${trackName(track)} to its starting settings?`)) return;
    const defaults = initial.tracks.find(item => item.id === track.id && item.type === track.type)
      ?? ((track.patch ?? track.native) ? trackFromPatch((track.patch ?? track.native)!, track.id) : instrumentState(track.type, track.id));
    const replacementState = copyRackTrack(defaults);
    if (replacementState.native?.instrument === "sampler" &&
        !fitsRackAudio(config.tracks.filter(item => item !== track), replacementState.native)) {
      message.textContent = "Rack audio exceeds 12 MiB.";
      return;
    }
    Object.assign(track, replacementState);
    auditionSound.stop();
    player?.reset(track.id);
    const replacement = renderTrack(track);
    replacement.querySelectorAll("details").forEach((details, index) => {
      details.open = card.querySelectorAll("details")[index].open;
    });
    card.replaceWith(replacement);
    drawWave(track);
    renderArrangement();
    labels();
  };

  $("rack-track-remove").onclick = () => {
    const index = config.tracks.findIndex(track => track.id === selected);
    const track = config.tracks[index];
    if (!track || !confirm(`Remove ${trackName(track)} from Rack?`)) return;
    auditionSound.stop();
    config.tracks.splice(index, 1);
    patternViews.delete(track.id);
    player?.sync();
    tracks.querySelector(".rack-track:not([hidden])")?.remove();
    selected = (config.tracks[index] ?? config.tracks.at(-1))?.id;
    renderArrangement();
    updateAdd();
    (timeline.querySelector<HTMLButtonElement>('button[aria-pressed="true"]') ?? add).focus({ preventScroll: true });
  };

  function hasWave(track: InstrumentState) {
    return track.patch || (track.native?.instrument === "sampler" && track.native.settings.zones.length > 0);
  }

  function drawWave(track: InstrumentState) {
    let audio = track.patch?.sound.data;
    if (track.native?.instrument === "sampler") {
      const { zones, recordings } = track.native.settings;
      const zone = zones[0];
      if (zone) audio = recordings[zone.recording].data.subarray(zone.start, zone.end);
    }
    if (audio) plot(`rack-wave-${track.id}`, audio);
  }

  function render() {
    tracks.replaceChildren(...config.tracks.map(renderTrack));
    config.tracks.forEach(drawWave);
    $<HTMLInputElement>("rack-tempo").value = String(config.bpm);
    updateAdd();
    loopLength.value = String(config.bars);
    const clock = config.scoreClock;
    loopLength.closest("label")!.hidden = !!clock;
    $("rack-tempo").closest("label")!.hidden = !!clock;
    $("rack-score-clock").hidden = !clock;
    if (clock) {
      const meter = clock.meters[upperBound(clock.meters, clock.from, change => change.tick) - 1];
      const tempo = clock.tempos[upperBound(clock.tempos, clock.from, change => change.tick) - 1];
      $("rack-score-clock").textContent = `Score clock · ${(60e6 / tempo.us).toFixed(1)} BPM at loop start · ${meter.beats}/${meter.unit}`;
    }
    const entry = config.arrangement && Object.hasOwn(arrangements,config.arrangement) ? arrangements[config.arrangement] : undefined;
    $("rack-arrangement-title").textContent = entry?.name ?? "Arrangement";
    stage.replaceChildren(...[...(entry?.stages ?? ["Layer 1","Layer 2","Layer 3","Layer 4"]), "Effects"].map((name,i) => new Option(name,String(i+1))));
    stage.value = String(config.stage);
    echo.checked = config.echo;
    $("rack-stage-label").hidden = !config.buildUp;
    renderArrangement();
    labels();
  }
  let audition: ReturnType<typeof startRack> | undefined;
  function stop() {
    auditionSound.stop();
    soundEditor.stopAudition();
    audition?.dispose();
    audition = undefined;
    player?.dispose();
    player = undefined;
    tracks.querySelectorAll("meter").forEach(m => m.value = 0);
    cancelAnimationFrame(frame);
    queuedSteps.length = 0;
    currentStep = -1;
    paintPlayhead();
    status.textContent = "Stopped";
    $("rack-pitch-status").hidden = true;
  }

  echo.oninput = () => {
    config.echo = echo.checked;
    player?.sync();
  };
  const library = $<HTMLSelectElement>("library-rack");
  function preview() {
    auditionSound.stop();
    if (audition) stop();
    const example = arrangement(library.value);
    $<HTMLButtonElement>("audition-rack").disabled = !example.tracks.length;
    $("rack-preview").textContent = `Preview · ${example.bpm} BPM · ${example.bars} bars · ${example.tracks.length} lanes · ${arrangements[library.value].stages.join(" → ")}`;
  }
  $("audition-rack").onclick = () => {
    stop();
    const audio = context();
    const example = arrangement(library.value);
    const playing = startRack(audio,example);
    audition = playing;
    status.textContent = "Previewing " + arrangements[library.value].name;
    void audio.resume().catch(() => {
      if (audition === playing) stop();
    });
  };
  library.onchange = preview;
  preview();
  $("rack-demo").onclick = () => {
    if (!confirm("Replace Rack and discard unsaved changes?")) return;
    importRequest++;
    stop();
    Object.assign(config, arrangement(library.value));
    setLoopBar();
    clipboard = undefined;
    patternViews.clear();
    initial = copyRack(config);
    nextId = Math.max(0,...config.tracks.map(t => t.id))+1;
    render();
    message.textContent = arrangements[library.value].name + " loaded";
  };
  loopLength.onchange = () => {
    stop();
    config.bars = Number(loopLength.value);
    if (loopBar !== undefined && loopBar >= config.bars) setLoopBar();
    renderArrangement();
  };
  stage.onchange = () => {
    config.stage = Number(stage.value);
    player?.sync();
    renderArrangement();
  };
  voiceButton.onclick = () => {
    stop();
    auditionSound.stop();
    voicePicker.open({
      title: "Add voice to Rack",
      recordingName: "Voice recording",
      addLabel: "Add voice",
      closed: () => (voiceButton.disabled ? timeline : voiceButton).focus({ preventScroll: true }),
      choose({ sound, original }, start, end) {
        if (!canAddInstrument(config.tracks, "sample-patch")) throw Error("Rack is full. Remove a track to make room.");
        const source = original ?? sound;
        if (source.id !== sound.originId) throw Error("The original sound is unavailable. Record or import a new sound.");
        const clip = start === 0 && end === sound.data.length ? sound :
          soundAsset(sound.name, sound.data.slice(start, end), sound.rate, "experiment", sound, "Trim voice for Rack");
        const patch = samplePatch(clip.name, clip, source);
        if (!fitsRackAudio(config.tracks, patch)) throw Error("Rack audio exceeds 12 MiB. Remove a sample track to make room.");
        const track = trackFromPatch(patch, allocateTrackId());
        track.pattern = String(patch.root) + " .".repeat(15) +
          " | ".concat(Array(16).fill(".").join(" ")).repeat(config.bars - 1);
        config.tracks.push(track);
        selected = track.id;
        panel = "pattern";
        tracks.append(renderTrack(track));
        renderArrangement();
        updateAdd();
        message.textContent = "Voice added at the start of the loop. Press Play to hear it with the beat.";
      },
    });
  };
  type.onchange = updateAdd;
  add.onclick = () => {
    const kind = type.value as InstrumentType;
    if (!canAddInstrument(config.tracks, kind)) return;
    const track = instrumentState(kind, allocateTrackId());
    config.tracks.push(track);
    player?.sync();
    selected = track.id;
    tracks.append(renderTrack(track));
    panel = "pattern";
    renderArrangement();
    updateAdd();
    if (add.disabled) type.focus();
    labels();
  };
  $<HTMLInputElement>("rack-tempo").oninput = event => {
    config.bpm = (event.target as HTMLInputElement).valueAsNumber;
    labels();
  };
  $("play").onclick = () => {
    if (player) return;
    auditionSound.stop();
    if (audition) stop();
    const audio = context();
    const resumed = audio.resume();
    const playing = startRack(audio, config, (step, time) => queuedSteps.push({ step, time }), true, 1, loopBar, (track, reason) => {
      const notice = $("rack-pitch-status");
      const text = `${trackName(track)} · ${reason}`;
      if (notice.textContent !== text) notice.textContent = text;
      notice.hidden = false;
    });
    player = playing;
    monitor(audio);
    status.textContent = "Playing";
    void resumed.catch(() => {
      if (player !== playing) return;
      stop();
      status.textContent = "Audio unavailable";
    });
  };
  $("stop").onclick = stop;
  $("rack-reset").onclick = () => {
    if (!confirm("Reset Rack and discard unsaved changes?")) return;
    importRequest++;
    stop();
    Object.assign(config, copyRack(initial));
    setLoopBar();
    clipboard = undefined;
    patternViews.clear();
    nextId = Math.max(0, ...config.tracks.map(track => track.id)) + 1;
    message.textContent = "";
    render();
  };
  $("rack-export").onclick = () => downloadJSON("fourier-rack", packRack(config));
  const signal = routeSignal();
  const fileInput = $<HTMLInputElement>("rack-import");
  fileInput.onchange = async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const request = ++importRequest;
    fileInput.value = "";
    try {
      if (file.size > rackFileLimit) throw new Error("Rack file is too large.");
      const next = readRack(await file.text());
      if (signal.aborted || request !== importRequest) return;
      if (!confirm("Replace Rack and discard unsaved changes?")) return;
      stop();
      Object.assign(config, next);
      setLoopBar();
      clipboard = undefined;
      patternViews.clear();
      initial = copyRack(config);
      nextId = Math.max(0, ...config.tracks.map(track => track.id)) + 1;
      render();
      message.textContent = "Settings loaded";
    } catch (problem) {
      if (!signal.aborted && request === importRequest) message.textContent = (problem as Error).message;
    }
  };
  onRouteExit(stop);
  onRouteExit(() => {
    savedRack = config;
    resetRack = initial;
    view = { selected, panel, patternViews, loopBar, zoom: zoom.selectedIndex, curves: curves.checked, follow: follow.checked, scroll: timeline.scrollLeft };
  });
  window.addEventListener("pagehide", stop, { signal });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }, { signal });
  render();
  // The route renderer wraps the workbench after this function returns.
  queueMicrotask(() => {
    if (signal.aborted) return;
    showWorkspace();
    if (view) timeline.scrollLeft = view.scroll;
  });
}
