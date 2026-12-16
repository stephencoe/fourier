import { articulation } from "./acid.js";
import { automationSegment, automationTargets, readLane } from "./rack-automation.js";
import { acidArrangement } from "./rack-demo.js";
import { inserts } from "./rack-effects.js";
import { arrangementStep, audibleTracks, canAddInstrument, newRack, rackFromReconstruction, readRack, startRack } from "./rack-session.js";
import { acidParameters, instrumentState, instruments, parseRackPattern, type InstrumentState, type InstrumentType } from "./rack-instruments.js";
import type { Reconstruction } from "./reconstruction.js";
import { $, context, labels, onRouteExit, routeSignal, slider, transport } from "./ui.js";

let transfer: { source: Reconstruction; buildUp: boolean } | undefined;

export function openInRack(source: Reconstruction, buildUp = false) {
  transfer = { source, buildUp };
  location.hash = "Rack";
}

let savedRack: ReturnType<typeof newRack> | undefined;
let resetRack: ReturnType<typeof newRack> | undefined;

export function rackWorkbench() {
  if (transfer) resetRack = undefined;
  const config = transfer ? rackFromReconstruction(transfer.source) : savedRack ?? newRack();
  if (transfer) {
    const [acid, kick, hat, clap] = config.tracks;
    if (transfer.buildUp) {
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
  let initial = resetRack ?? structuredClone(config);
  let importRequest = 0;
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
    </div>
    <section aria-labelledby="rack-arrangement-title">
      <h2 id="rack-arrangement-title">Arrangement</h2>
      <div class="row rack-tools">
        <label>Loop <select id="rack-bars">${[1, 2, 3, 4].map(n => `<option>${n}</option>`).join("")}</select> bars</label>
        <label id="rack-stage-label" hidden>Build-up stage <select id="rack-stage">
          <option value="1">Kick</option><option value="2">Hats and percussion</option>
          <option value="3">Acid bass</option><option value="4">Additional synth</option>
          <option value="5">Effects</option>
        </select></label>
        <button id="rack-demo">Load acid demo</button>
      </div>
      <div class="row">
        <label>Zoom <select id="zoom"><option>Overview</option><option selected>Patterns</option><option>Bar</option><option>Track</option></select></label>
        <label><input type="checkbox" id="follow"> Follow</label>
        <label><input type="checkbox" id="curves"> Automation</label>
      </div>
      <p id="rack-position" aria-label="Playback position">Stopped</p>
      <div id="rack-arrangement" tabindex="0" role="region" aria-label="Arrangement lanes"></div>
    </section>
    <details>
      <summary>Signal routing</summary>
      <p>Instrument → insert → channel gain and mute/solo → mix → output ceiling.</p>
      <p>Post-gain sends → shared dotted-eighth delay → mix. Delay feedback is fixed at 27%.</p>
      <label><input id="rack-echo" type="checkbox"> Shared delay enabled</label>
    </details>
    <h2>Mixer</h2>
    <div class="row rack-tools">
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
  const timeline = $("rack-arrangement");
  const position = $("rack-position");
  const loopLength = $<HTMLSelectElement>("rack-bars");
  const echo = $<HTMLInputElement>("rack-echo");
  const stage = $<HTMLSelectElement>("rack-stage");
  const add = $<HTMLButtonElement>("rack-add");

  const zoom = $<HTMLSelectElement>("zoom");
  const curves = $<HTMLInputElement>("curves");
  let selected = config.tracks[0]?.id;
  function select(id: number) {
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
    add.disabled = !canAddInstrument(config.tracks, type.value as InstrumentType);
  }

  function paintPlayhead() {
    if (currentStep < 0) {
      timeline.style.removeProperty("--rack-playhead");
      position.textContent = "Stopped";
    } else {
      timeline.style.setProperty("--rack-playhead", String(currentStep));
      if ($<HTMLInputElement>("follow").checked) {
        const width = timeline.querySelector(".rack-measures")!.clientWidth;
        timeline.scrollLeft = width * currentStep / (16 * config.bars) - timeline.clientWidth / 4;
      }
      position.textContent = `Bar ${Math.floor(currentStep / 16) + 1} · Beat ${Math.floor(currentStep % 16 / 4) + 1}`;
    }
    for (const lane of timeline.querySelectorAll(".rack-events")) {
      const now = [...lane.children].find(cell => (cell as HTMLElement).dataset.step === String(currentStep));
      lane.classList.toggle("rack-onset", Boolean(now) && !lane.classList.contains("rack-silent"));
    }
  }

  function renderArrangement() {
    if (!config.tracks.some(track => track.id === selected)) selected = config.tracks[0]?.id;
    for (const card of tracks.querySelectorAll<HTMLElement>(".rack-track")) {
      const current = Number(card.dataset.id) === selected;
      card.querySelector("[name=select]")!.setAttribute("aria-pressed", String(current));
      card.querySelector<HTMLElement>(".inspector")!.hidden = !current;
    }
    const level = zoom.selectedIndex;
    timeline.style.setProperty("--measure", ["0px","12rem","max(22rem, 75vw)","52rem"][level]);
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
      const focus = level === 3 && selected === track.id;
      const label = document.createElement("button");
      label.innerHTML = lane.firstElementChild!.innerHTML;
      label.setAttribute("aria-pressed", String(selected === track.id));
      label.onclick = () => {
        select(track.id);
        timeline.querySelectorAll("button")[config.tracks.indexOf(track)].focus({ preventScroll: true });
      };
      lane.firstElementChild!.replaceWith(label);
      const cells = lane.lastElementChild as HTMLElement;
      cells.style.height = focus ? "7rem" : "2.8rem";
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
        const name = note === null ? "Rest" : !definition.pitched ? "Hit" :
          ["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"][note % 12] + (Math.floor(note / 12) - 1);
        const { accent, tie, legato } = articulation(events.slice(barStart, barStart + 16), index, patch);
        const gate = track.type === "acid" ? tie ? 1 : legato ? Math.max(.85, patch.gate) : patch.gate : .7;
        const info = name + (accent ? " !" : "") + (tie ? " ↗" : "");
        cell.title = `Bar ${Math.floor(step / 16) + 1}, step ${index + 1}, ${!overview ? info : "Active beat"}`;
        if (!overview && note !== null && definition.pitched) {
          cell.style.top = (1 - (note - low) / spread) * (focus ? 60 : 68) + "%";
          cell.style.setProperty("--gate", gate * 100 + "%");
        }
        if (!overview && note === null) cell.classList.add("rest");
        if (accent && !overview) cell.classList.add("accent");
        if (!overview && level >= 2) cell.textContent = note === null ? "·" : focus ?
          info + (definition.pitched ? " " + Math.round(gate * 100) + "%" : "") : accent ? "!" : tie ? "↗" : "";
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
    for (const meter of tracks.querySelectorAll("meter")) {
      const analyser = player?.meter(Number(meter.dataset.track));
      if (!analyser) continue;
      analyser.getFloatTimeDomainData(samples);
      meter.value = samples.reduce((peak, n) => Math.max(peak, Math.abs(n)), 0);
    }
    frame = requestAnimationFrame(() => monitor(audio));
  }

  function renderTrack(track: InstrumentState) {
    const definition = instruments[track.type];
    const automation = definition.parameters.filter(parameter =>
      "min" in parameter && automationTargets.some(target => target === parameter.id));
    const card = document.createElement("fieldset");
    card.className = "synth-section rack-track";
    card.dataset.id = String(track.id);
    card.innerHTML = `

      <div class="row rack-mix">
        <button name="select">${definition.name} ${track.id}</button>
        <meter aria-label="Channel peak" data-track="${track.id}" max="0.24"></meter>
        ${slider(`rack-gain-${track.id}`, "Gain", 0, 1, track.gain, 0.01)}
        <label><input name="mute" type="checkbox" ${track.mute ? "checked" : ""}> Mute</label>
        <label><input name="solo" type="checkbox" ${track.solo ? "checked" : ""}> Solo</label>
      </div>
      <div class="inspector">
      <details>
        <summary>Patch</summary>
        <div class="row rack-parameters">${definition.parameters.map(parameter => {
          const current = track.parameters[parameter.id];
          if ("choices" in parameter) return `<label>${parameter.label}<select data-param="${parameter.id}">
            ${parameter.choices.map((choice, index) => `<option value="${index}" ${index === current ? "selected" : ""}>${choice}</option>`).join("")}
            </select></label>`;
          const id = `rack-${track.id}-${parameter.id}`;
          return slider(id, parameter.label, parameter.min, parameter.max, current, parameter.step)
            .replace("<input ", `<input data-param="${parameter.id}" `);
        }).join("")}</div>
      </details><details><summary>Pattern</summary>
        <label>${definition.pitched ? "Notes 24–84, dot for rest" : "Triggers (1 or 0)"}
          <textarea name="pattern" rows="2" maxlength="512"></textarea></label>
        ${track.type === "acid" ? "<small>Append ! for accent or ~ for slide.</small>" : ""}
        <small>16 steps per bar. Separate bars with |.</small>
        <small class="rack-error" aria-live="polite"></small>
      </details>
      <details>
        <summary>Effects</summary>
        <div class="row rack-tools">
          <label>Insert <select name="insert">${inserts.map(insert =>
            `<option ${insert === track.insert ? "selected" : ""}>${insert}</option>`).join("")}</select></label>
          <label><input name="bypass" type="checkbox" ${track.bypass ? "checked" : ""}> Bypass insert</label>
          ${slider(`rack-send-${track.id}`, "Shared delay send", 0, 1, track.send, 0.01)}
        </div>
      </details>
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
      <details><summary>Manage instrument</summary>
        <button name="reset">Reset instrument</button><button name="remove">Remove</button>
      </details>
      </div>`;
    card.querySelector<HTMLButtonElement>("[name=select]")!.onclick = () => select(track.id);
    const pattern = card.querySelector("textarea")!;
    const error = card.querySelector(".rack-error")!;
    pattern.value = track.pattern;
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
      } else if (input instanceof HTMLInputElement && input.name === "bypass") {
        track.bypass = input.checked;
      } else if (input instanceof HTMLInputElement && input.id.startsWith("rack-send-")) {
        track.send = input.valueAsNumber;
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
      player?.reset(track.id);
      const replacement = renderTrack(track);
      replacement.querySelectorAll("details").forEach((details, index) => {
        details.open = card.querySelectorAll("details")[index].open;
      });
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
    echo.checked = config.echo;
    $("rack-stage-label").hidden = !config.buildUp;
    renderArrangement();
    labels();
  }
  function stop() {
    player?.dispose();
    player = undefined;
    tracks.querySelectorAll("meter").forEach(m => m.value = 0);
    cancelAnimationFrame(frame);
    queuedSteps.length = 0;
    currentStep = -1;
    paintPlayhead();
    status.textContent = "Stopped";
  }

  echo.oninput = () => {
    config.echo = echo.checked;
    player?.sync();
  };
  $("rack-demo").onclick = () => {
    importRequest++;
    stop();
    Object.assign(config, acidArrangement());
    initial = structuredClone(config);
    nextId = 6;
    render();
    message.textContent = "Evolving acid arrangement loaded";
  };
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
    if (nextId > 1e9) nextId = 1;
    while (config.tracks.some(track => track.id === nextId)) nextId++;
    const track = instrumentState(kind, nextId++);
    config.tracks.push(track);
    player?.sync();
    selected = track.id;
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
    importRequest++;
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
      initial = structuredClone(config);
      nextId = Math.max(0, ...config.tracks.map(track => track.id)) + 1;
      render();
      message.textContent = "Settings loaded";
    } catch (problem) {
      if (!signal.aborted && request === importRequest) message.textContent = (problem as Error).message;
    }
  };
  onRouteExit(stop);
  onRouteExit(() => { savedRack = structuredClone(config); resetRack = initial; });
  window.addEventListener("pagehide", stop, { signal });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }, { signal });
  render();
}
