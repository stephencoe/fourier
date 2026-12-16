import { canAddInstrument, newRack, readRack, startRack } from "./rack-session.js";
import { instrumentState, instruments, parseRackPattern, type InstrumentState, type InstrumentType } from "./rack-instruments.js";
import type { Reconstruction } from "./reconstruction.js";
import { $, context, labels, onRouteExit, routeSignal, slider, transport } from "./ui.js";

let transfer: Reconstruction | undefined;

export function openInRack(source: Reconstruction) {
  transfer = source;
  location.hash = "Rack";
}

export function rackWorkbench() {
  const config = newRack();
  if (transfer) {
    const { bpm, patch, sequence, mixer } = transfer;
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
    transfer = undefined;
  }
  const initial = structuredClone(config);
  let nextId = Math.max(0, ...config.tracks.map(track => track.id)) + 1;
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
  const add = $<HTMLButtonElement>("rack-add");

  function updateAdd() {
    add.disabled = !canAddInstrument(config.tracks, type.value as InstrumentType);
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
        <label>${definition.pitched ? "MIDI notes 24–84, dot for rest" : "Triggers (1 or 0)"}
          <textarea name="pattern" rows="2" maxlength="512"></textarea></label>
        ${track.type === "acid" ? "<small>Append ! for accent or ~ for slide.</small>" : ""}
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
      replacement.querySelector<HTMLButtonElement>("[name=reset]")!.focus();
      labels();
    };
    card.querySelector<HTMLButtonElement>("[name=remove]")!.onclick = () => {
      config.tracks.splice(config.tracks.indexOf(track), 1);
      player?.sync();
      card.remove();
      updateAdd();
      (add.disabled ? type : add).focus();
    };
    return card;
  }

  function render() {
    tracks.replaceChildren(...config.tracks.map(renderTrack));
    $<HTMLInputElement>("rack-tempo").value = String(config.bpm);
    updateAdd();
    labels();
  }
  function stop() {
    player?.dispose();
    player = undefined;
    status.textContent = "Stopped";
  }

  type.onchange = updateAdd;
  add.onclick = () => {
    const kind = type.value as InstrumentType;
    if (!canAddInstrument(config.tracks, kind)) return;
    const track = instrumentState(kind, nextId++);
    config.tracks.push(track);
    player?.sync();
    tracks.append(renderTrack(track));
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
    const playing = startRack(audio, config);
    player = playing;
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
