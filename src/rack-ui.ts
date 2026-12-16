import { arrangementStep, audibleTracks, canAddInstrument, newRack, readRack, startRack } from "./rack-session.js";
import { instrumentState, instruments, parseRackPattern, type InstrumentState, type InstrumentType } from "./rack-instruments.js";
import type { Reconstruction } from "./reconstruction.js";
import { $, context, labels, onRouteExit, routeSignal, slider, transport } from "./ui.js";

let transfer: { source: Reconstruction; buildUp: boolean } | undefined;

export function openInRack(source: Reconstruction, buildUp = false) {
  transfer = { source, buildUp };
  location.hash = "Rack";
}

export function rackWorkbench() {
  const config = newRack();
  if (transfer) {
    const { bpm, patch, sequence, mixer } = transfer.source;
    config.bpm = bpm;
    const [acid, kick, hat, clap] = config.tracks;
    acid.pattern = sequence;
    acid.gain = mixer.acidLevel;
    acid.mute = mixer.acidMute;
    for (const parameter of instruments.acid.parameters) {
      const key = parameter.id as keyof typeof patch;
      acid.parameters[key] = key === "wave" ? Number(patch.wave === "square") : Number(patch[key]);
    }
    [kick.pattern, clap.pattern, hat.pattern] = mixer.drums;
    for (const percussion of [kick, hat, clap]) {
      percussion.mute = mixer.drumsMute;
      percussion.gain = mixer.drumsLevel;
    }
    if (transfer.buildUp) {
      config.buildUp = true;
      config.stage = 1;
      acid.layer = 3;
      acid.mute = false;
      for (const percussion of [kick, hat, clap]) percussion.mute = false;
      hat.layer = clap.layer = 2;
      const keys = instrumentState("synth", 5);
      keys.layer = 4;
      keys.pattern = ". . 65 . . . 68 . . . 72 . . . 68 . | . . 63 . . . 67 . . . 70 . . . 67 .";
      config.tracks.push(keys);
    }
    transfer = undefined;
  }
  const initial = structuredClone(config);
  let nextId = Math.max(0, ...config.tracks.map(track => track.id)) + 1;
  let frame = 0;
  let currentStep = -1;
  const queuedSteps: { step: number; time: number }[] = [];
  let player: ReturnType<typeof startRack> | undefined;
  const root = $("content");
  root.innerHTML = `
    <h1>Rack</h1>
    ${transport}
    <div class="row rack-tools">
      ${slider("rack-tempo", "Tempo (BPM)", 60, 180, config.bpm)}
      <label>Instrument <select id="rack-type">${Object.entries(instruments).map(([type, definition]) =>
        `<option value="${type}">${definition.name}</option>`).join("")}</select></label>
      <button id="rack-add">Add instrument</button>
    </div>
    <section aria-labelledby="rack-arrangement-title">
      <h2 id="rack-arrangement-title">Arrangement</h2>
      <div class="row rack-tools">
        <label>Loop length <select id="rack-bars">${[1, 2, 3, 4].map(n => `<option>${n}</option>`).join("")}</select> bars</label>
        <label id="rack-stage-label" hidden>Build-up stage <select id="rack-stage">
          <option value="1">Kick</option><option value="2">Hats and percussion</option>
          <option value="3">Acid bass</option><option value="4">Additional synth</option>
        </select></label>
      </div>
      <div id="rack-arrangement"></div>
    </section>
    <div id="rack-tracks"></div>
    <div class="row rack-tools">
      <button id="rack-reset">Reset Rack</button>
      <button id="rack-export">Download settings</button>
      <label>Load settings <input id="rack-import" type="file" accept=".json,application/json"></label>
      <span id="rack-message" role="status"></span>
    </div>`;

  const tracks = $("rack-tracks");
  const status = $("status");
  const message = $("rack-message");
  const type = $<HTMLSelectElement>("rack-type");
  const timeline = $("rack-arrangement");
  const loopLength = $<HTMLSelectElement>("rack-bars");
  const stage = $<HTMLSelectElement>("rack-stage");
  const add = $<HTMLButtonElement>("rack-add");

  function updateAdd() {
    add.disabled = !canAddInstrument(config.tracks, type.value as InstrumentType);
  }

  function paintPlayhead() {
    if (currentStep < 0) timeline.style.removeProperty("--rack-playhead");
    else timeline.style.setProperty("--rack-playhead", String(currentStep));
    for (const lane of timeline.querySelectorAll(".rack-events")) {
      const now = [...lane.children].find(cell => (cell as HTMLElement).dataset.step === String(currentStep));
      lane.classList.toggle("rack-onset", Boolean(now) && !lane.classList.contains("rack-silent"));
    }
  }

  function renderArrangement() {
    const active = new Set(audibleTracks(config.tracks, config.stage).filter(track => track.gain > 0));
    timeline.style.setProperty("--rack-bars", String(config.bars));
    timeline.innerHTML = `
      <div class="rack-lane">
        <span>Bar</span>
        <div class="rack-measures">${Array.from({ length: config.bars }, (_, bar) =>
          `<span aria-label="Bar ${bar + 1}">${bar + 1}</span>`).join("")}</div>
      </div>`;
    for (const track of config.tracks) {
      const definition = instruments[track.type];
      const events = parseRackPattern(track.type, track.pattern);
      const lane = document.createElement("div");
      lane.className = "rack-lane";
      const enabled = active.has(track);
      lane.innerHTML = `<span>${definition.name} ${track.id}<small>${enabled ? "Enabled" : "Silent"}</small></span>
        <div class="rack-events ${enabled ? "" : "rack-silent"}" aria-label="${definition.name} ${track.id} pattern"></div>`;
      const cells = lane.lastElementChild!;
      for (let step = 0; step < config.bars * 16; step++) {
        const { barStart, index } = arrangementStep(step, events.length);
        const event = events[barStart + index];
        if (event.note === null) continue;
        const cell = document.createElement("span");
        cell.dataset.step = String(step);
        cell.style.gridColumn = String(step + 1);
        cell.style.gridRow = "1";
        cell.className = "rack-event";
        cell.textContent = definition.pitched ? String(event.note) : "•";
        cell.title = `Bar ${Math.floor(step / 16) + 1}, step ${index + 1}: ${definition.pitched ? event.note : "trigger"}`;
        cells.append(cell);
      }
      timeline.append(lane);
    }
    paintPlayhead();
  }

  function monitor(audio: AudioContext) {
    let changed = false;
    while (queuedSteps.length && queuedSteps[0].time <= audio.currentTime) {
      currentStep = queuedSteps.shift()!.step;
      changed = true;
    }
    if (changed) paintPlayhead();
    frame = requestAnimationFrame(() => monitor(audio));
  }

  function renderTrack(track: InstrumentState) {
    const definition = instruments[track.type];
    const card = document.createElement("fieldset");
    card.className = "synth-section rack-track";
    card.dataset.id = String(track.id);
    card.innerHTML = `
      <legend>${definition.name} ${track.id}</legend>
      <div class="row rack-mix">
        ${slider(`rack-gain-${track.id}`, "Gain", 0, 1, track.gain, 0.01)}
        <label><input name="mute" type="checkbox" ${track.mute ? "checked" : ""}> Mute</label>
        <label><input name="solo" type="checkbox" ${track.solo ? "checked" : ""}> Solo</label>
        <button name="reset">Reset instrument</button><button name="remove">Remove</button>
      </div>
      <details>
        <summary>Patch and pattern</summary>
        <div class="row rack-parameters">${definition.parameters.map(parameter => {
          const current = track.parameters[parameter.id];
          if ("choices" in parameter) return `<label>${parameter.label}<select data-param="${parameter.id}">
            ${parameter.choices.map((choice, index) => `<option value="${index}" ${index === current ? "selected" : ""}>${choice}</option>`).join("")}
            </select></label>`;
          const id = `rack-${track.id}-${parameter.id}`;
          return slider(id, parameter.label, parameter.min, parameter.max, current, parameter.step)
            .replace("<input ", `<input data-param="${parameter.id}" `);
        }).join("")}</div>
        <label>${definition.pitched ? "Notes 24–84, dot for rest" : "Triggers (1 or 0)"}
          <textarea name="pattern" rows="2" maxlength="512"></textarea></label>
        ${track.type === "acid" ? "<small>Append ! for accent or ~ for slide.</small>" : ""}
        <small>16 steps per bar. Separate bars with |.</small>
        <small class="rack-error" aria-live="polite"></small>
      </details>`;
    const pattern = card.querySelector("textarea")!;
    const error = card.querySelector(".rack-error")!;
    pattern.value = track.pattern;
    card.oninput = event => {
      const input = event.target as HTMLInputElement | HTMLSelectElement;
      if (input === (pattern as HTMLElement)) {
        try {
          parseRackPattern(track.type, pattern.value);
          track.pattern = pattern.value.trim();
          pattern.removeAttribute("aria-invalid");
          error.textContent = "";
        } catch (problem) {
          pattern.setAttribute("aria-invalid", "true");
          error.textContent = (problem as Error).message;
        }
      } else if (input.dataset.param) {
        track.parameters[input.dataset.param] = Number(input.value);
        player?.patch(track.id);
      } else if (input instanceof HTMLInputElement && (input.name === "mute" || input.name === "solo")) {
        track[input.name] = input.checked;
      } else if (input instanceof HTMLInputElement) {
        track.gain = input.valueAsNumber;
      }
      player?.sync();
      renderArrangement();
      labels();
    };
    card.querySelector<HTMLButtonElement>("[name=reset]")!.onclick = () => {
      const defaults = initial.tracks.find(item => item.id === track.id && item.type === track.type)
        ?? instrumentState(track.type, track.id);
      Object.assign(track, structuredClone(defaults));
      player?.patch(track.id);
      player?.sync();
      const replacement = renderTrack(track);
      replacement.querySelector("details")!.open = card.querySelector("details")!.open;
      card.replaceWith(replacement);
      renderArrangement();
      replacement.querySelector<HTMLButtonElement>("[name=reset]")!.focus();
      labels();
    };
    card.querySelector<HTMLButtonElement>("[name=remove]")!.onclick = () => {
      config.tracks.splice(config.tracks.indexOf(track), 1);
      player?.sync();
      card.remove();
      renderArrangement();
      updateAdd();
      (add.disabled ? type : add).focus();
    };
    return card;
  }

  function render() {
    tracks.replaceChildren(...config.tracks.map(renderTrack));
    $<HTMLInputElement>("rack-tempo").value = String(config.bpm);
    updateAdd();
    loopLength.value = String(config.bars);
    stage.value = String(config.stage);
    $("rack-stage-label").hidden = !config.buildUp;
    renderArrangement();
    labels();
  }
  function stop() {
    player?.dispose();
    player = undefined;
    cancelAnimationFrame(frame);
    queuedSteps.length = 0;
    currentStep = -1;
    paintPlayhead();
    status.textContent = "Stopped";
  }

  loopLength.onchange = () => {
    stop();
    config.bars = Number(loopLength.value);
    renderArrangement();
  };
  stage.onchange = () => {
    config.stage = Number(stage.value);
    player?.sync();
    renderArrangement();
  };
  type.onchange = updateAdd;
  add.onclick = () => {
    const kind = type.value as InstrumentType;
    if (!canAddInstrument(config.tracks, kind)) return;
    const track = instrumentState(kind, nextId++);
    config.tracks.push(track);
    player?.sync();
    tracks.append(renderTrack(track));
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
    const audio = context();
    const resumed = audio.resume();
    const playing = startRack(audio, config, (step, time) => queuedSteps.push({ step, time }));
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
    stop();
    Object.assign(config, structuredClone(initial));
    nextId = Math.max(0, ...config.tracks.map(track => track.id)) + 1;
    message.textContent = "";
    render();
  };
  $("rack-export").onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(config, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "fourier-rack.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const signal = routeSignal();
  const fileInput = $<HTMLInputElement>("rack-import");
  let importRequest = 0;
  fileInput.onchange = async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const request = ++importRequest;
    fileInput.value = "";
    try {
      if (file.size > 65536) throw new Error("Rack settings must be smaller than 64 KiB.");
      const next = readRack(await file.text());
      if (signal.aborted || request !== importRequest) return;
      stop();
      Object.assign(config, next);
      nextId = Math.max(0, ...config.tracks.map(track => track.id)) + 1;
      render();
      message.textContent = "Settings loaded";
    } catch (problem) {
      if (!signal.aborted && request === importRequest) message.textContent = (problem as Error).message;
    }
  };
  onRouteExit(stop);
  window.addEventListener("pagehide", stop, { signal });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }, { signal });
  render();
}
