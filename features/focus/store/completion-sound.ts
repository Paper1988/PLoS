export function createCompletionSound() {
  let context: AudioContext | undefined;

  function prepare() {
    try {
      context ??= new window.AudioContext();
      if (context.state === "suspended") void context.resume().catch(() => {});
    } catch { /* Audio can be unavailable on this device. */ }
  }

  function play() {
    if (context?.state !== "running") return;
    const tone = context.createOscillator();
    const volume = context.createGain();
    const now = context.currentTime;
    tone.frequency.value = 660;
    volume.gain.setValueAtTime(0.001, now);
    volume.gain.exponentialRampToValueAtTime(0.14, now + 0.025);
    volume.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    tone.connect(volume);
    volume.connect(context.destination);
    tone.onended = () => { tone.disconnect(); volume.disconnect(); };
    tone.start(now);
    tone.stop(now + 0.46);
  }

  function close() {
    if (context) void context.close().catch(() => {});
    context = undefined;
  }

  return { prepare, play, close };
}
