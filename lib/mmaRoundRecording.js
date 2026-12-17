// The recorder uses the camera's video track only. It never requests a second
// stream and never stops the shared track. All timestamps use performance.now.
export function startCameraVideo(stream, onFailure, Recorder = globalThis.MediaRecorder) {
  const track = stream?.getVideoTracks?.()[0];
  if (!track || track.readyState === 'ended' || stream.getAudioTracks?.().length || !Recorder) return null;
  let recorder, started, issue = false, finish, timeout;
  const chunks = [];
  const done = new Promise(resolve => { finish = resolve; });
  const fail = () => { if (!issue) onFailure?.(); issue = true; };
  const settle = async () => {
    clearTimeout(timeout);
    if (!chunks.length) { fail(); finish(null); return; }
    try {
      const type = (chunks[0].type || recorder.mimeType || '').split(';')[0];
      if (!['video/mp4','video/webm'].includes(type)) throw new Error();
      const bytes = await new Blob(chunks, { type }).arrayBuffer();
      finish({ type, bytes, incomplete:issue });
    } catch { fail(); finish(null); }
  };
  let stopping = false;
  for (const mimeType of ['video/mp4','video/webm;codecs=vp8','video/webm','']) {
    try {
      if (mimeType && Recorder.isTypeSupported && !Recorder.isTypeSupported(mimeType)) continue;
      recorder = new Recorder(stream,{videoBitsPerSecond:420000,...(mimeType ? {mimeType} : {})});
      recorder.ondataavailable = e => { if (e.data?.size) chunks.push(e.data); };
      recorder.onerror = fail;
      recorder.onstop = () => { if (!stopping) fail(); void settle(); };
      started = performance.now();
      recorder.start(4000);
      return {
        started,
        stop() {
          if (!stopping) {
            stopping = true;
            if (recorder.state !== 'inactive') {
              timeout = setTimeout(()=>{fail(); void settle();},10000);
              try { recorder.stop(); } catch { fail(); void settle(); }
            }
          }
          return done;
        },
      };
    } catch { /* Safari and Chromium support different containers. */ }
  }
  return null;
}

export function roundCoverage(saved, duration) {
  let clear = 0, last = 0, gap = 0;
  for (const frame of saved) {
    if (!frame.points?.some(p=>p && p[2]>=55)) continue;
    clear++;
    gap = Math.max(gap, frame.t-last);
    last = frame.t;
  }
  return {clear, gap:Math.max(gap, duration-last)};
}
