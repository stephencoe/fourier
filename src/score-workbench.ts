import type { NativePatch } from "./native-patch.js";
import { addScoreToRack } from "./rack-ui.js";
import { scoreEditor, scoreAuditionPatches } from "./score-editor.js";
import type { ScoreSelection } from "./score-player.js";
import { $ } from "./ui.js";

let transfer: { score: ScoreSelection; patch?: NativePatch; update?: (score: ScoreSelection) => void } | undefined;

export function openScore(score: ScoreSelection, patch?: NativePatch, update?: (score: ScoreSelection) => void) {
  transfer = { score, patch, update };
  location.hash = "Score";
}

export function scoreWorkbench() {
  const request = transfer;
  transfer = undefined;
  const instruments = scoreAuditionPatches();
  if (request?.patch) instruments.unshift(request.patch);
  $("content").innerHTML = '<h1>Musical score</h1><div id="score-editor"></div>';
  scoreEditor($("score-editor"), {
    score: request?.score.document,
    phrase: request?.score.phrase,
    instruments,
    applyLabel: request?.update ? "Apply score to Rack" : "Add to Rack",
    apply(selection, instrument, effect) {
      if (request?.update) {
        request.update(selection);
        location.hash = "Rack";
      } else addScoreToRack(selection, instrument, effect);
    },
  });
}
