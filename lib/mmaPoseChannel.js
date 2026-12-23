// One detector per live stream. An unresponsive inference must never take
// ownership of the camera track, the round recorder or a newer detector.
export function createPoseChannel({ create, onData, onReset, onFail, liteOnly, now = () => performance.now() }) {
  let worker = null, ready = false, closed = false, lastRetry = -Infinity;
  function detach() {
    if (!worker) return;
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    worker.terminate();
    worker = null;
  }
  function stop(message) {
    if (closed) return;
    closed = true;
    detach();
    if (message) onFail(message);
  }
  function open(lite) {
    if (closed) return;
    try {
      const current = worker = create();
      current.onmessage = ({ data }) => {
        if (closed || current !== worker) return;
        if (data.type === 'error') { retry(data.message); return; }
        if (data.type === 'ready') {
          if (ready) return;
          ready = true;
        }
        onData(data);
      };
      current.onerror = current.onmessageerror = event => {
        if (current !== worker || closed) return;
        event.preventDefault?.();
        retry('Il riconoscimento si è interrotto. Riprova con la camera.');
      };
      current.postMessage({ type:'init', liteOnly:lite });
    } catch { stop('Anteprima attiva. Impossibile avviare il riconoscimento.'); }
  }
  function retry(message) {
    if (closed) return;
    // A genuine startup error (e.g. unavailable model) needs a user action.
    // Avoid download loops when the device cannot sustain analysis.
    if (!ready || now() - lastRetry < 30000) { stop(message); return; }
    lastRetry = now();
    ready = false;
    detach();
    onReset();
    open(true);
  }
  return {
    start() { if (!worker) open(liteOnly); },
    stop, retry,
    active: () => ready && !closed ? worker : null,
  };
}

// A 75 ms floor on a 30 Hz stream skips two out of three frames. Use the
// measured cost instead. Never queue a second frame while the worker is busy.
export function analysisInterval(minimum, mobile, processingMs) {
  if (!mobile || minimum >= 65) return minimum;
  return Math.max(minimum, processingMs > 68 ? 90 : processingMs > 35 ? 60 : 33);
}

// Time spent with the page asleep (background, long main-thread stall) is not
// worker delay: the answer may already be queued. Restart the wait on wake-up.
export function waitingSince(since, lastLoop, now) {
  return now - lastLoop > 500 ? now : since;
}
