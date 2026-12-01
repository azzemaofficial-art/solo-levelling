// The preview stays live while the pose worker loads or is unavailable.
export function watchCameraPreview(video, stream, report) {
  const track = stream.getVideoTracks()[0];
  let active = true, lastTime = video.currentTime, lastProgress = performance.now(), state;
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
    if (document.hidden) return;
    const now = performance.now();
    if (track?.muted) { show('muted'); return; }
    if (video.currentTime !== lastTime) {
      lastTime = video.currentTime; lastProgress = now; show('');
    } else if (now - lastProgress >= 3500) show(video.paused ? 'blocked' : 'stalled');
  }
  video.muted = true; video.playsInline = true;
  if (video.srcObject !== stream) video.srcObject = stream;
  track?.addEventListener('mute',check);
  track?.addEventListener('unmute',play);
  document.addEventListener('visibilitychange',play);
  video.addEventListener('timeupdate',check);
  const timer = setInterval(check,700);
  show(''); play();
  return { play, close() {
    active = false; clearInterval(timer);
    track?.removeEventListener('mute',check);
    track?.removeEventListener('unmute',play);
    document.removeEventListener('visibilitychange',play);
    video.removeEventListener('timeupdate',check);
    if (video.srcObject === stream) video.srcObject = null;
  }};
}
