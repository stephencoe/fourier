import { breatheCandidates, breatheRack } from "./breathe.js";
import { bindNativeActions, nativeActions, takeNative } from "./native-patch-ui.js";
import { createRiff, riffEffectsPath, riffFields, riffNames, riffPaths } from "./riff.js";
import { playScore } from "./score-player.js";
import { bindKeyboard, keyboardMarkup } from "./synth-keys.js";
import { $, context, routeSignal } from "./ui.js";

export function riffInstrument() {
  const incoming = takeNative("riff");
  const presets = breatheCandidates();
  let patch = incoming?.instrument === "riff" ? incoming : presets[0];
  const signal = routeSignal();
  let engine: ReturnType<typeof createRiff> | undefined;
  let phrase: ReturnType<typeof playScore> | undefined;

  $("content").innerHTML = `
    <h1>Riff voices</h1>
    <div class="row transport"><button id="riff-phrase">Play test phrase</button><button id="riff-stop">Stop</button>
    <label>Octave <select id="riff-octave"><option>2</option><option selected>3</option><option>4</option><option>5</option></select></label></div>
    <div id="riff-keys" class="synth-keys" role="group" aria-label="Riff keyboard">${keyboardMarkup()}</div>
    <p>Play the keys or use A–K and the keys above them.</p>
    <label>Source <select id="riff-source">${presets.map(({ settings }) =>
      `<option value="${settings.source}">${riffNames[settings.source]}</option>`).join("")}</select></label>
    <p id="riff-path"></p>
    <fieldset><legend>Source settings</legend><div class="row" id="riff-voice"></div></fieldset>
    <fieldset><legend>Effects</legend>
      <label><input id="riff-processed" type="checkbox"> Enable processing</label>
      <p>${riffEffectsPath}</p><div class="row" id="riff-effects"></div>
    </fieldset>
    ${nativeActions}
    <p><a href="#Breathe">Back to Breathe study</a></p>`;

  const source = $<HTMLSelectElement>("riff-source");
  const processed = $<HTMLInputElement>("riff-processed");
  const name = $<HTMLInputElement>("native-name");
  function stop() {
    phrase?.dispose();
    phrase = undefined;
    engine?.dispose();
    engine = undefined;
  }
  const clear = bindKeyboard($("riff-keys"), () => Number($<HTMLSelectElement>("riff-octave").value), signal,
    (token, note) => {
      const audio = context();
      void audio.resume().catch(() => clear());
      phrase?.dispose();
      phrase = undefined;
      (engine ??= createRiff(audio, audio.destination, patch.settings)).noteOn(token, note);
    }, token => engine?.noteOff(token), stop);

  function fields(id: string, controls: Record<string, readonly [string, number, number, number]>, values: Record<string, number>) {
    const items = Object.entries(controls).map(([key, [title, min, max, step]]) => {
      const label = document.createElement("label");
      label.textContent = title;
      const input = document.createElement("input");
      input.type = "number";
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(values[key]);
      input.onchange = () => {
        if (input.validity.valid && Number.isFinite(input.valueAsNumber)) values[key] = input.valueAsNumber;
        else input.value = String(values[key]);
        clear();
      };
      label.append(input);
      return label;
    });
    $(id).replaceChildren(...items);
  }
  function show() {
    const settings = patch.settings;
    source.value = settings.source;
    processed.checked = settings.processed;
    $("riff-path").textContent = riffPaths[settings.source];
    fields("riff-voice", riffFields[settings.source], settings.voice);
    fields("riff-effects", riffFields.effects, settings.effects);
  }
  source.onchange = () => {
    clear();
    const next = presets.find(candidate => candidate.settings.source === source.value)!;
    const previousName = patch.name;
    patch = { ...patch, name: next.name, settings: { ...structuredClone(next.settings), processed: processed.checked } };
    if (name.value === previousName) name.value = patch.name;
    show();
  };
  processed.onchange = () => { clear(); patch.settings.processed = processed.checked; };
  $("riff-stop").onclick = clear;
  $("riff-phrase").onclick = () => {
    clear();
    phrase = playScore(breatheRack(patch, patch.settings.processed), () => {}, { loop: false });
  };
  signal.addEventListener("abort", clear, { once: true });
  bindNativeActions(patch.name, (id, name) => ({ ...patch, id, name }), patch.id);
  show();
}
