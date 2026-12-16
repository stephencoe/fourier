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

// Radix-2 FFT, bit-reversed input and successive butterfly stages.
export function spectrum(x: Float32Array, n = 4096) {
  if (n < 4 || n & (n - 1)) throw Error("Use a power of two");
  const re = new Float64Array(n),
    im = new Float64Array(n);
  for (let i = 0, j = 0; i < n; i++) {
    re[j] = (x[i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
    let bit = n >> 1;
    while (bit && j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
  }
  for (let size = 2; size <= n; size *= 2) {
    for (let k = 0; k < size / 2; k++) {
      const angle = (-2 * Math.PI * k) / size,
        c = Math.cos(angle),
        s = Math.sin(angle);
      for (let i = k; i < n; i += size) {
        const j = i + size / 2,
          r = c * re[j] - s * im[j],
          q = s * re[j] + c * im[j];
        re[j] = re[i] - r;
        im[j] = im[i] - q;
        re[i] += r;
        im[i] += q;
      }
    }
  }
  return Float32Array.from(
    re.subarray(0, n / 2),
    (r, i) => (Math.hypot(r, im[i]) * (i ? 4 : 2)) / n,
  );
}
