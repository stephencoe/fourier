export const preservePitchSeconds = 6;

export function preservePitchIssue(frames: number, rate: number, ratio: number, loop = false) {
  if (loop) return "Preserve duration is available for unlooped sounds.";
  if (frames / rate > preservePitchSeconds) return "Trim to 6 seconds or less to preserve duration.";
  if (!Number.isFinite(ratio) || ratio < .5 || ratio > 2) return "Preserve duration supports up to one octave from the recording’s pitch.";
}

function interpolate(data: Float32Array, position: number) {
  const frame = Math.floor(position);
  const left = data[frame] ?? 0;
  return left + ((data[frame + 1] ?? 0) - left) * (position - frame);
}

// Pitch each grain by resampling, then align its overlap with the previous
// grain. The output grain clock advances at the original speed.
export function preservePitch(data: Float32Array, rate: number, ratio: number) {
  const issue = preservePitchIssue(data.length, rate, ratio);
  if (issue) throw Error(issue);
  if (ratio === 1 || !data.length) return data;

  const output = new Float32Array(data.length);
  const hop = Math.max(1, Math.round(rate * .018));
  const search = Math.round(rate * .012);
  const stride = Math.max(1, Math.round(rate * .0005));
  const sampleStep = Math.max(1, Math.floor(hop / 32));
  for (let at = 0; at < output.length; at += hop) {
    const length = Math.min(hop * 2, output.length - at);
    const maxStart = Math.max(0, Math.floor(data.length - 1 - (length - 1) * ratio));
    const expected = Math.min(at, maxStart);
    let source = expected;
    if (at > 0) {
      const overlap = Math.min(hop, length);
      const first = Math.max(0, expected - search);
      const last = Math.min(maxStart, expected + search);
      let reference = 0;
      for (let i = 0; i < overlap; i += sampleStep) reference += output[at + i] ** 2;
      let best = 0;
      if (reference > 1e-8) {
        const evaluate = (candidate: number) => {
          let product = 0;
          let energy = 0;
          for (let i = 0; i < overlap; i += sampleStep) {
            const sample = interpolate(data, candidate + i * ratio);
            product += output[at + i] * sample;
            energy += sample * sample;
          }
          const score = product / Math.sqrt(reference * energy + 1e-12) -
            .025 * Math.abs(candidate - expected) / Math.max(1, search);
          if (score > best) { best = score; source = candidate; }
        };
        evaluate(expected);
        for (let candidate = first; candidate <= last; candidate += stride) evaluate(candidate);
        const coarse = source;
        for (let candidate = Math.max(first, coarse - stride); candidate <= Math.min(last, coarse + stride); candidate++)
          evaluate(candidate);
      }
    }
    for (let i = 0; i < length; i++) {
      const sample = interpolate(data, source + i * ratio);
      const blend = at === 0 ? 1 : Math.min(1, i / hop);
      output[at + i] += (sample - output[at + i]) * blend;
    }
  }
  return output;
}
