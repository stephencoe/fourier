import { readScore, scoreLimit, type MusicScore } from "./music-score.js";

const key = "fourier-musical-scores-v1";
const limit = 12;

export function localScores(): MusicScore[] {
  const saved = localStorage.getItem(key) ?? "[]";
  if (saved.length > 2 * scoreLimit) throw Error("The score library is too large to open.");
  const data = JSON.parse(saved);
  if (!Array.isArray(data) || data.length > limit) throw Error("Invalid local score library.");
  return data.map(readScore);
}

export function saveLocalScore(score: MusicScore) {
  const previous = localScores();
  const next = [readScore(score), ...previous.filter(item => item.title !== score.title)];
  if (next.length > limit) throw Error("The library holds 12 scores. Download this score as JSON or replace an existing title.");
  const data = JSON.stringify(next);
  if (data.length > 2 * scoreLimit) throw Error("The score library is full. Download your score as JSON.");
  localStorage.setItem(key, data);
}
