// The preview stays live while the pose worker loads or is unavailable.
export function watchCameraPreview(video, stream, report) {
  const track = stream.getVideoTracks()[0];
  let active = true, lastTime = video.currentTime, lastProgress = performance.now(), state;
  let attempted = false;
  // Alcuni browser continuano ad avanzare currentTime quando il sensore
  // non consegna più immagini. Preferiamo il conteggio dei fotogrammi se
  // il browser lo fornisce per questo flusso. Il primo valore può essere 0.
  let decoded=0, seenFrames=false, presented=false, waitingForLive=false;
  // Ricollegando lo stesso flusso Chrome può ripresentare una volta
  // l'ultima immagine congelata. La conferma è il fotogramma successivo.
  let presentedSinceAttach=0;
  function canRead(count) {
    return !waitingForLive || count>1 || presentedSinceAttach>=2;
  }
  function progressed() {
    let count=0;
    try { count=video.getVideoPlaybackQuality?.().totalVideoFrames || 0; } catch { /* browser senza contatore */ }
    if (count>0) seenFrames=true;
    const moved=presented || (seenFrames ? count>decoded : video.currentTime!==lastTime);
    decoded=count; lastTime=video.currentTime; presented=false;
    if (!moved || !canRead(count)) return false;
    waitingForLive=false;
    return true;
  }
  function show(next) {
    if (active && state !== next) { state = next; report(next); }
  }
  async function play() {
    if (!active || document.hidden) return;
    if (track?.muted) { show('muted'); return; }
    lastProgress = performance.now();
    try { await video.play(); } catch (e) { if (e.name !== 'AbortError') show('blocked'); }
  }
  function check() {
    if (!active || document.hidden) return;
    const now = performance.now();
    if (track?.muted) { show('muted'); return; }
    if (progressed()) {
      lastProgress = now; attempted = false; show('');
    } else if (now - lastProgress >= 1400 && !attempted && state !== 'blocked') {
      // WebKit can leave the element frozen while the track is still live.
      // Reattach only the preview, preserving the stream held by MediaRecorder.
      attempted = true;
      if (!video.paused && video.srcObject === stream) {
        waitingForLive=seenFrames;
        presentedSinceAttach=decoded=0;
        presented=false;
        video.srcObject = null;
        video.srcObject = stream;
        lastTime = video.currentTime;
      }
      void play();
    } else if (now - lastProgress >= 1600 && attempted) show(video.paused ? 'blocked' : 'stalled');
  }
  video.muted = true; video.playsInline = true;
  if (video.srcObject !== stream) video.srcObject = stream;
  track?.addEventListener('mute',check);
  track?.addEventListener('unmute',play);
  const resume = () => {
    if (document.hidden) return;
    attempted = false;
    void play();
  };
  document.addEventListener('visibilitychange',resume);
  globalThis.window?.addEventListener('pageshow',resume);
  video.addEventListener('timeupdate',check);
  const timer = setInterval(check,700);
  show(''); play();
  return { play, canRead:()=>canRead(decoded), presented() { presented=true; presentedSinceAttach++; }, close() {
    active = false; clearInterval(timer);
    track?.removeEventListener('mute',check);
    track?.removeEventListener('unmute',play);
    document.removeEventListener('visibilitychange',resume);
    globalThis.window?.removeEventListener('pageshow',resume);
    video.removeEventListener('timeupdate',check);
    if (video.srcObject === stream) video.srcObject = null;
  }};
}

// Replaces a frozen or ended stream. The pose worker stays loaded.
// One attempt every 20 s: a broken camera must not be reopened in a loop.
export function createCameraRecovery({ open, replace, isCurrent, now = () => performance.now() }) {
  let last = -Infinity, pending = false;
  return async function recover() {
    if (pending) return true;
    if (!isCurrent() || globalThis.document?.hidden || now() - last < 20000) return false;
    last = now(); pending = true;
    try {
      const stream = await open();
      if (!isCurrent()) { stream.getTracks().forEach(t => t.stop()); return true; }
      replace(stream);
      return true;
    } catch { return false; }
    finally { pending = false; }
  };
}
