import { renderSpectrum, type SpectralConfig, type SpectralResult } from "./spectral.js";

export type SpectralRequest = { type: "render"; input: Float32Array; rate: number; config: SpectralConfig } | { type: "cancel" };
export type SpectralReply = { result?: SpectralResult; error?: string };

const worker = globalThis as unknown as {
  onmessage: (event: MessageEvent<SpectralRequest>) => void;
  postMessage: (reply: SpectralReply, buffers?: Transferable[]) => void;
};
let generation = 0;
worker.onmessage = async ({ data }) => {
  const id = ++generation;
  if (data.type === "cancel") return;
  try {
    const result = await renderSpectrum(data.input, data.rate, data.config, () => id === generation,
      () => new Promise(resolve => setTimeout(resolve, 0)));
    if (result) worker.postMessage({ result }, [result.data.buffer, result.dryMap.buffer, result.wetMap.buffer]);
    else worker.postMessage({});
  } catch (error) {
    worker.postMessage({ error: error instanceof Error ? error.message : "Spectral render failed." });
  }
};
