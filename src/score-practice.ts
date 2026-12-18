import { createAcid } from "./acid.js";
import { createFM } from "./fm.js";
import { scorePhrase, scoreTime, soundingNotes } from "./music-score.js";
import type { NativePatch } from "./native-patch.js";
import { guideMarkup, performanceGuide } from "./performance.js";
import { createRiff } from "./riff.js";
import { createPhysical } from "./physical.js";
import { scoreRack, type ScoreSelection } from "./score-player.js";
import { createSampler } from "./sampler.js";
import { createSynth } from "./synth.js";
import { $ } from "./ui.js";

export function scorePractice(root: HTMLElement, score: ScoreSelection, patch: NativePatch, signal: AbortSignal) {
  const part = scorePhrase(score.document, score.phrase);
  if (!part.notes.length) {
    root.textContent = "Add notes to practise this phrase.";
    return;
  }
  root.innerHTML = guideMarkup.replace("Tempo (BPM)", "Speed (%)");
  $("band").parentElement!.hidden = true;
  const pace = $<HTMLInputElement>("pace");
  pace.min = "25"; pace.max = "150"; pace.value = "100";
  const timing = scoreTime(score.document);
  const events = soundingNotes(part).map(note => ({
    note: note.pitch, tick: note.tick, duration: timing.at(note.tick + note.duration) - timing.at(note.tick),
  }));
  function liveVoice(audio: AudioContext) {
    const bus = audio.createGain();
    bus.gain.value = .25;
    bus.connect(audio.destination);
    const close = () => bus.disconnect();
    if (patch.instrument === "sampler") {
      const engine = createSampler(audio, bus, patch.settings);
      return { noteOn: (token: string, note: number) => engine.noteOn(token, note),
        noteOff: engine.noteOff, dispose() { engine.dispose(); close(); } };
    }
    if (patch.instrument === "riff") {
      const engine = createRiff(audio, bus, patch.settings);
      return { ...engine, dispose() { engine.dispose(); close(); } };
    }
    if (patch.instrument === "physical") {
      const engine = createPhysical(audio, bus);
      return { noteOn: (token: string, note: number) => engine.noteOn(token, note, patch.settings),
        noteOff: engine.noteOff, dispose() { engine.dispose(); close(); } };
    }
    if (patch.instrument === "fm") {
      const engine = createFM(audio, bus);
      return { noteOn: (token: string, note: number) => engine.noteOn(token, note, patch.settings),
        noteOff: engine.noteOff, dispose() { engine.dispose(); close(); } };
    }
    if (patch.instrument === "acid") {
      const engine = createAcid(audio, bus, patch.settings, audio.currentTime);
      return {
        noteOn(_token: string, note: number) { engine.scheduleNote(note, patch.settings, audio.currentTime, .18, .8, false, false); },
        noteOff() {}, dispose() { engine.dispose(audio.currentTime); close(); },
      };
    }
    if (patch.instrument !== "synth") throw Error("Choose a pitched instrument.");
    const engine = createSynth(audio, patch.settings, bus, false);
    return { ...engine, dispose() { engine.dispose(); close(); } };
  }
  return performanceGuide(events.map(e => e.note), 4, {
    events, signal, rack(speed, listen) {
      const rack = scoreRack(score, patch, 0, undefined, speed);
      rack.tracks[0].mute = !listen;
      return rack;
    },
  }, liveVoice);
}
