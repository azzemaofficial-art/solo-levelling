// The preview stays live while the pose worker loads or is unavailable.
export function watchCameraPreview(video, stream, report) {
  const track = stream.getVideoTracks()[0];
  let active = true, lastTime = video.currentTime, lastProgress = performance.now(), state;
  let attempted = false;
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
    if (video.currentTime !== lastTime) {
      lastTime = video.currentTime; lastProgress = now; attempted = false; show('');
    } else if (now - lastProgress >= 1400 && !attempted && state !== 'blocked') {
      // WebKit can leave the element frozen while the track is still live.
      // Reattach only the preview, preserving the stream held by MediaRecorder.
      attempted = true;
      if (!video.paused && video.srcObject === stream) {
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
  return { play, close() {
    active = false; clearInterval(timer);
    track?.removeEventListener('mute',check);
    track?.removeEventListener('unmute',play);
    document.removeEventListener('visibilitychange',resume);
    globalThis.window?.removeEventListener('pageshow',resume);
    video.removeEventListener('timeupdate',check);
    if (video.srcObject === stream) video.srcObject = null;
  }};
}
