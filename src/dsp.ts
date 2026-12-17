export function oscillator(
  shape: string,
  hz: number,
  partials: number[],
  rate = 48000,
) {
  return Float32Array.from({ length: rate * 2 }, (_, i) => {
    const p = ((i * hz) / rate) % 1;
    switch (shape) {
      case "Square":
        return p < 0.5 ? 1 : -1;
      case "Saw":
        return 2 * p - 1;
      case "Triangle":
        return 1 - 4 * Math.abs(p - 0.5);
      case "Additive":
        return (
          partials.reduce(
            (sum, a, k) => sum + a * Math.sin(2 * Math.PI * p * (k + 1)),
            0,
          ) /
          Math.max(
            1,
            partials.reduce((a, b) => a + b, 0),
          )
        );
      default:
        return Math.sin(2 * Math.PI * p);
    }
  });
}

// In-place radix-2 transform. The inverse uses the opposite phase rotation
// and divides by N, so applying forward then inverse recovers the samples.
export function fft(re: Float64Array, im: Float64Array, inverse = false) {
  const n = re.length;
  if (im.length !== n || n < 4 || n & (n - 1)) throw Error("Use equal arrays with power-of-two length");
  for (let i = 0, j = 0; i < n; i++) {
    if (i < j) {
      const r = re[i], q = im[i];
      re[i] = re[j];
      im[i] = im[j];
      re[j] = r;
      im[j] = q;
    }
    let bit = n >> 1;
    while (bit && j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
  }
  for (let size = 2; size <= n; size *= 2) {
    for (let k = 0; k < size / 2; k++) {
      const angle = (inverse ? 2 : -2) * Math.PI * k / size;
      const c = Math.cos(angle), s = Math.sin(angle);
      for (let i = k; i < n; i += size) {
        const j = i + size / 2;
        const r = c * re[j] - s * im[j], q = s * re[j] + c * im[j];
        re[j] = re[i] - r;
        im[j] = im[i] - q;
        re[i] += r;
        im[i] += q;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) {
    re[i] /= n;
    im[i] /= n;
  }
}

export function spectrum(x: Float32Array, n = 4096) {
  if (n < 4 || n & (n - 1)) throw Error("Use a power of two");
  const re = Float64Array.from({ length: n }, (_, i) =>
    (x[i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)));
  const im = new Float64Array(n);
  fft(re, im);
  return Float32Array.from(
    re.subarray(0, n / 2),
    (r, i) => (Math.hypot(r, im[i]) * (i ? 4 : 2)) / n,
  );
}
