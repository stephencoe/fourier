// Invalidate late permission grants, recorder callbacks and pending decodes.
export function recorder(
  decode: (data: ArrayBuffer) => Promise<AudioBuffer>,
  ready: (x: Float32Array, rate: number) => void,
  state: (phase: string, message: string) => void,
) {
  let revision = 0,
    stream: MediaStream | undefined,
    rec: MediaRecorder | undefined,
    timer: number | undefined;
  function release() {
    clearTimeout(timer);
    if (rec?.state === "recording") rec.stop();
    stream?.getTracks().forEach((track) => track.stop());
    stream = undefined;
    rec = undefined;
  }
  function cancel(message = "Recording cancelled") {
    revision++;
    release();
    state("idle", message);
  }
  function finish() {
    if (!rec) return;
    release();
    state("processing", "Making drums…");
  }
  async function start() {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      cancel("Recording needs HTTPS and a supported browser. Try a demo.");
      return;
    }
    const id = ++revision;
    state("waiting", "Allow microphone access or cancel to use a demo.");
    try {
      const granted = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });
      if (id !== revision) {
        granted.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = granted;
      const capture = (rec = new MediaRecorder(granted));
      const chunks: Blob[] = [];
      let bytes = 0;
      capture.ondataavailable = (e) => {
        if (id !== revision) return;
        bytes += e.data.size;
        if (bytes > 4 * 1024 ** 2)
          cancel("Recording too large. Try a shorter sound.");
        else chunks.push(e.data);
      };
      capture.onerror = () => {
        if (id === revision) cancel("Microphone interrupted. Try again.");
      };
      capture.onstop = async () => {
        if (id !== revision) return;
        release();
        try {
          const audio = await decode(
            await new Blob(chunks, { type: capture.mimeType }).arrayBuffer(),
          );
          if (id !== revision) return;
          const x = audio.getChannelData(0).slice(0, audio.sampleRate * 6);
          if (!x.some((v) => Math.abs(v) > 0.001)) throw Error();
          ready(x, audio.sampleRate);
          state("idle", "Your kit is ready! Tap Play.");
        } catch {
          if (id === revision) cancel("No clear sound. Try recording again.");
        }
      };
      capture.start(250);
      timer = window.setTimeout(finish, 6000);
      state("recording", "Listening for up to 6 seconds…");
    } catch (e) {
      if (id === revision)
        cancel(
          e instanceof Error && e.name === "NotAllowedError"
            ? "Microphone blocked. Allow it in site settings or use a demo."
            : "Microphone unavailable. Try a demo.",
        );
    }
  }
  return { start, cancel, finish };
}
