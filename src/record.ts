export type RecordingPhase = "idle" | "waiting" | "recording" | "processing";
const seconds = 6;
const formats = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];

function microphoneError(error: unknown) {
  switch ((error as DOMException | undefined)?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Microphone blocked. Allow it in site settings or use a library sound.";
    case "NotFoundError":
      return "No microphone found. Connect one or use a library sound.";
    case "NotReadableError":
    case "AbortError":
      return "Microphone unavailable. Close other apps using it and try again.";
    default:
      return "Could not open the microphone. Try another input or use a local file.";
  }
}

export function recorder(
  decode: (data: ArrayBuffer) => Promise<AudioBuffer>,
  ready: (x: Float32Array, rate: number) => void,
  state: (phase: RecordingPhase, message: string) => void,
) {
  let revision = 0;
  let phase: RecordingPhase = "idle";
  let stream: MediaStream | undefined;
  let capture: MediaRecorder | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function update(next: RecordingPhase, message: string) {
    phase = next;
    state(next, message);
  }
  function releaseTracks() {
    stream?.getTracks().forEach(track => track.stop());
    stream = undefined;
  }
  function cancel(message = "Recording cancelled. Previous sound retained.") {
    revision++;
    clearTimeout(timer);
    const active = capture;
    capture = undefined;
    if (active) {
      active.ondataavailable = active.onerror = active.onstop = null;
      try {
        if (active.state !== "inactive") active.stop();
      } catch {
        // Track release still ends capture if the encoder has already failed.
      } finally {
        releaseTracks();
        update("idle", message);
      }
    } else {
      releaseTracks();
      update("idle", message);
    }
  }
  function finish() {
    if (!capture || phase !== "recording") return;
    clearTimeout(timer);
    update("processing", "Preparing the recording locally…");
    try {
      if (capture.state !== "inactive") capture.stop();
      timer = setTimeout(() => cancel("Recording did not finish. Try again."), 2000);
    } catch {
      cancel("Could not stop the recorder. Try again.");
    } finally {
      releaseTracks();
    }
  }
  async function start() {
    if (phase !== "idle") return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      update("idle", "Recording needs a supported browser on HTTPS or localhost. You can import a file.");
      return;
    }
    const id = ++revision;
    update("waiting", "Allow microphone access in the browser prompt, or cancel.");
    let granted: MediaStream;
    try {
      granted = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      if (id === revision) cancel(microphoneError(error));
      return;
    }
    if (id !== revision) {
      granted.getTracks().forEach(track => track.stop());
      return;
    }
    stream = granted;
    const chunks: Blob[] = [];
    let bytes = 0;
    for (const mimeType of [...formats, undefined]) {
      if (mimeType && !MediaRecorder.isTypeSupported?.(mimeType)) continue;
      let candidate: MediaRecorder;
      try {
        candidate = new MediaRecorder(granted, mimeType ? { mimeType } : undefined);
        candidate.ondataavailable = event => {
          if (id !== revision || !event.data.size) return;
          bytes += event.data.size;
          if (bytes > 4 * 1024 ** 2) cancel("Recording too large. Try a shorter sound.");
          else chunks.push(event.data);
        };
        candidate.onerror = () => {
          if (id === revision) cancel("The recorder was interrupted. Try again.");
        };
        candidate.onstop = async () => {
          if (id !== revision) return;
          clearTimeout(timer);
          releaseTracks();
          capture = undefined;
          if (!bytes) {
            cancel("No audio was captured. Record for a little longer.");
            return;
          }
          update("processing", "Preparing the recording locally…");
          let audio: AudioBuffer;
          try {
            const blob = new Blob(chunks, { type: candidate.mimeType });
            chunks.length = 0;
            audio = await decode(await blob.arrayBuffer());
          } catch {
            if (id === revision) cancel("This browser could not decode the recording. Try importing a WAV file.");
            return;
          }
          if (id !== revision) return;
          const x = audio.getChannelData(0).slice(0, audio.sampleRate * seconds);
          if (!x.some(v => Math.abs(v) > 0.001)) {
            cancel("The recording is too quiet. Move closer to the microphone and try again.");
            return;
          }
          ready(x, audio.sampleRate);
          update("idle", "Recording ready. Try Original to preview it or tap a pad.");
        };
        candidate.start(250);
      } catch {
        continue;
      }
      capture = candidate;
      timer = setTimeout(finish, 1000 * seconds);
      update("recording", "Listening for up to 6 seconds…");
      return;
    }
    cancel("This browser could not start audio recording. Try importing a WAV file.");
  }
  return { start, cancel, finish };
}
