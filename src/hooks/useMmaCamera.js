import { useCallback, useEffect, useRef, useState } from 'react';
import { drawSkeleton } from '../../lib/mmaSkeletonDrawing.js';
import { createCameraRecovery, watchCameraPreview } from '../../lib/cameraPreview.js';
import { createPoseChannel, analysisInterval, waitingSince } from '../../lib/mmaPoseChannel.js';
import { startupWait } from '../../lib/mmaPoseStartup.js';
import { createFrameSync, createPoseView, SYNC, toImagePoint as mapToImage } from '../../lib/poseView.js';
const LITE_ONLY = 'shadow_monarch_pose_lite_only'; // questo telefono non regge il modello full
// lato lungo dell'immagine passata al modello: MediaPipe la riduce comunque a 256 px intorno al
// corpo, quindi 640 non perde dettaglio e costa meno della piena risoluzione da copiare e caricare
const ANALYSIS_SIDE = 640;
// se copiare un fotogramma costa più di così (ms, in media) il telefono fatica: si torna al video in diretta
const HEAVY_COPY_MS = 8;
// camera frontale specchiata via CSS (transform: scaleX(-1)) dai componenti
const mirroredOf = (el) => { try { const tr = getComputedStyle(el).transform; return Boolean(tr && tr !== 'none' && new DOMMatrixReadOnly(tr).a < 0); } catch { return false; } };
const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));

// minInterval: ms minimi tra due fotogrammi analizzati (80 = ~12 fps per le lezioni;
// le combo chiedono 33 = fino a ~30 fps, perché un jab dura 150–200 ms).
// canSwap(): true quando si può passare al modello preciso (niente round/ripetizione in corso).
// overlay(ctx, W, H, points, now, info): disegno extra sopra lo scheletro, a ogni ridisegno, nelle
// stesse coordinate (punti 0–1 × W/H). info = { mirrored, frameTime, synced }.
// onFrame(points, time, aspect, world, extra): extra = { roiThumb } se c'è una zona (setRoi).
//
// Video e scheletro sincronizzati (17/10/2026): sul canvas si dipinge il fotogramma che il modello
// ha già letto, col SUO scheletro (lib/poseView.js → createFrameSync), ~50–70 ms dopo la diretta.
// Il <video> resta sotto, in play: quando il modello è lento o cambia modello si torna a lui.
export default function useMmaCamera(onFrame, { minInterval = 80, canSwap, overlay, recordFrame } = {}) {
  const videoRef = useRef(null), canvasRef = useRef(null), onFrameRef = useRef(onFrame), canSwapRef = useRef(canSwap), overlayRef = useRef(overlay);
  onFrameRef.current = onFrame; canSwapRef.current = canSwap; overlayRef.current = overlay;
  const recording = useRef(recordFrame), photos = useRef(new Map());
  recording.current = recordFrame;
  const photoAt = useCallback(t => photos.current.get(t) || null, []);
  const runtime = useRef({ generation: 0 }), roiRef = useRef(null), statsRef = useRef({});
  const [status, setStatus] = useState('idle'), [error, setError] = useState(''), [profile, setProfile] = useState(null);
  const [fresh,setFresh] = useState(false);
  const [loadingHint, setLoadingHint] = useState('');
  const [previewState,setPreviewState] = useState('');
  const bindPreview = useCallback(() => {
    const r = runtime.current;
    r.preview?.close();
    r.preview = videoRef.current && r.stream ? watchCameraPreview(videoRef.current,r.stream,state=>{ setPreviewState(state); if (state==='stalled') void r.recover?.(); }) : null;
  }, []);
  const attachVideo = useCallback(node => {
    videoRef.current = node;
    bindPreview();
  }, [bindPreview]);
  const resumePreview = useCallback(() => runtime.current.preview?.play(), []);
  const release = useCallback(() => {
    const r = runtime.current; r.generation++; photos.current.clear();
    r.preview?.close(); r.preview = null;
    cancelAnimationFrame(r.raf); clearTimeout(r.timeout);
    try { if (r.vfc != null) r.vfcVideo?.cancelVideoFrameCallback?.(r.vfc); } catch { /* già fermo */ }
    r.channel?.stop(); r.stream?.getTracks().forEach(t => t.stop());
    // tele a misura zero: Safari libera subito la memoria (altrimenti la tiene fino al garbage collector)
    r.ring?.forEach((s) => { s.canvas.width = 0; s.canvas.height = 0; });
    r.channel = null; r.stream = null; r.recover = null; r.ring = null; r.vfc = null; r.vfcVideo = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);
  const stop = useCallback(() => { release(); setFresh(false); setPreviewState(''); setStatus('idle'); }, [release]);
  useEffect(() => release, [release]);
  const start = useCallback(async (facing = 'user') => {
    release(); setFresh(false); setPreviewState(''); setProfile(null); setError(''); setLoadingHint('Carico il riconoscimento del corpo…'); setStatus('permission');
    const r = runtime.current, generation = r.generation;
    const current = () => runtime.current.generation === generation;
    const fail = message => { if (!current()) return; release(); setPreviewState(''); setFresh(false); setError(message); setStatus('error'); };
    if (!navigator.mediaDevices?.getUserMedia) {
      fail('Questo browser non supporta il Coach con camera. Puoi usare la guida a round.'); return;
    }
    const mobile = window.matchMedia?.('(pointer: coarse)').matches || /iPhone|iPad|Android/i.test(navigator.userAgent);
    let interval = minInterval, cost = 0;
    try {
      const open = () => navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: mobile ? 640 : 960 }, height: { ideal: mobile ? 480 : 720 }, frameRate: { ideal: 30, max: 30 } } });
      const stream = await open();
      if (!current()) { stream.getTracks().forEach(t => t.stop()); return; }
      const use = next => {
        const old = r.stream;
        r.stream = next;
        old?.getTracks().forEach(t => t.stop());
        bindPreview();
        next.getVideoTracks()[0].addEventListener('ended', async () => {
          if (r.stream === next && !await r.recover?.()) fail('La fotocamera si è disconnessa. Riaprila per continuare.');
        });
      };
      // immagine congelata o traccia chiusa da iOS: si riapre la camera da sola, il modello resta carico
      r.recover = createCameraRecovery({ open, replace: use, isCurrent: current });
      use(stream);
      setStatus('loading');
      let analyzing = true;
      function analysisFailed(message) {
        if (!current() || !analyzing) return;
        analyzing = false;
        cancelAnimationFrame(r.raf); clearTimeout(r.timeout);
        r.channel?.stop(); r.channel = null;
        if (r.vfc != null) r.vfcVideo?.cancelVideoFrameCallback?.(r.vfc);
        const canvas = canvasRef.current;
        if (canvas) canvas.getContext('2d')?.clearRect(0,0,canvas.width,canvas.height);
        setFresh(false); setError(message); setStatus('error');
      }
      if (!window.Worker || !window.createImageBitmap) {
        analysisFailed('L’anteprima è attiva. Questo browser non supporta l’analisi.');
        return;
      }
      let initAt = performance.now(), running = false, imageErrors = 0;
      function waitForModel() {
        clearTimeout(r.timeout);
        r.timeout = setTimeout(() => analysisFailed('Il modello non si è caricato. Controlla la connessione o continua con la guida a round.'), startupWait(performance.now()-initAt));
      }
      waitForModel();
      let busy = false, busySince = 0, lastSentT = -Infinity, upgradeReady = false, swapping = false;
      const view = createPoseView({staleMs:SYNC.liveAfter,quickArms:mobile}), sync = createFrameSync();
      // nastro degli ultimi fotogrammi della camera (copie a piena risoluzione), per mostrarli in ritardo
      const ring = r.ring = [];
      let ringW = 0, ringH = 0, head = -1, latest = null, lastT = -Infinity;
      let lastVideoTime = -1, lastDecoded = 0;
      const sourceFps = stream.getVideoTracks()[0].getSettings?.().frameRate || 30;
      let syncOn = !mobile && interval < SYNC.maxGap, copyMs = 0, copies = 0;
      let small = null, smallCtx = null, lastVfcAt = 0, lastLoopAt = 0, polling = false, drawnT = null, overlayErr = false, mirrored = false, mirroredAt = -Infinity;
      const stats = statsRef.current = { results: 0, since: performance.now(), wait: 0, delay: 0, synced: false };
      stats.restarts = 0;
      const stall = 'Il riconoscimento non risponde. Riprova con la camera o passa alla guida.';
      function resetAnalysis() {
        stats.restarts++;
        busy = swapping = upgradeReady = false;
        latest = null; lastResultTime = lastSentT = -Infinity;
        imageErrors = 0; sync.reset(); view.reset();
        updateFresh(performance.now());
        setStatus('loading'); setLoadingHint('Riavvio la lettura del corpo…');
        initAt = performance.now();
        waitForModel();
      }

      // tempo vero del fotogramma: quando è apparso nel video (presentationTime), regolare ogni ~33 ms.
      // Non captureTime: conterebbe anche il ritardo interno della camera, che la diretta ha uguale,
      // e il sincronizzatore lo scambierebbe per attesa del modello
      const frameTime = (now, meta) => (Number.isFinite(meta?.presentationTime) && meta.presentationTime <= now + 1 ? meta.presentationTime : now);
      // copia piccola per il modello: OffscreenCanvas → ImageBitmap senza attese; sennò la via vecchia
      const makeBitmap = (src, w, h) => {
        const k = Math.min(1, ANALYSIS_SIDE / Math.max(w, h)), sw = Math.round(w * k), sh = Math.round(h * k);
        try {
          if (typeof OffscreenCanvas === 'function') {
            if (!small || small.width !== sw || small.height !== sh) { small = new OffscreenCanvas(sw, sh); smallCtx = small.getContext('2d'); }
            smallCtx.drawImage(src, 0, 0, sw, sh);
            return small.transferToImageBitmap();
          }
        } catch { small = null; }
        return createImageBitmap(src);
      };
      // manda al modello l'ultimo fotogramma, appena è libero (non aspetta il prossimo aggiornamento dello schermo)
      let preview, encoding = false, lastDraw = 0, lastResultTime = -Infinity, fresh = false;
      function updateFresh(now) {
        const next = now - lastResultTime <= SYNC.liveAfter;
        if (next !== fresh) { fresh = next; setFresh(next); }
      }
      const trySend = () => {
        if (!analyzing || !current() || busy || swapping || document.hidden || !latest || latest.sent) return;
        const now = performance.now();
        const worker = r.channel?.active();
        if (!worker || now - latest.t > SYNC.liveAfter) return;
        // modello preciso scaricato: cambio solo a fotogrammi fermi e in un momento tranquillo
        if (upgradeReady && canSwapRef.current?.()) { upgradeReady = false; swapping = true; busySince = now; worker.postMessage({ type: 'swap' }); return; }
        if (latest.t - lastSentT < interval - 4) return;
        const f = latest, src = f.src || videoRef.current;
        if (!src) return;
        f.sent = true; busy = true; busySince = now; lastSentT = f.t;
        const roi = roiRef.current;
        Promise.resolve().then(() => makeBitmap(src, ringW || src.videoWidth, ringH || src.videoHeight)).then((bitmap) => {
          if (!analyzing || !current() || worker !== r.channel?.active()) { bitmap.close(); return; }
          if (document.hidden || performance.now() - f.t > SYNC.liveAfter) {
            bitmap.close(); busy = false; return;
          }
          if (recording.current?.() && !encoding) {
            try {
              preview ||= document.createElement('canvas');
              const scale = Math.min(1, 360 / Math.max(bitmap.width, bitmap.height));
              const w = Math.max(1, Math.round(bitmap.width * scale)), h = Math.max(1, Math.round(bitmap.height * scale));
              if (preview.width !== w || preview.height !== h) { preview.width = w; preview.height = h; }
              preview.getContext('2d').drawImage(bitmap, 0, 0, w, h);
              encoding = true;
              // WebKit can suspend a pending encoder when the page loses focus.
              const photo = new Promise(resolve => {
                const timeout = setTimeout(()=>resolve(null), 1200);
                try { preview.toBlob(blob=>{clearTimeout(timeout); resolve(blob);}, 'image/jpeg', 0.64); }
                catch { clearTimeout(timeout); resolve(null); }
              }).finally(() => { encoding = false; });
              photos.current.set(f.t, photo);
              for (const t of photos.current.keys()) { if (t >= f.t - 18000) break; photos.current.delete(t); }
            } catch { /* Pose frames remain available if image encoding is unavailable. */ }
          }
          try {
            worker.postMessage({ type: 'frame', bitmap, time: f.t, aspect: f.aspect, roi }, [bitmap]);
            imageErrors = 0;
          } catch (e) { bitmap.close(); throw e; }
        }).catch(() => {
          if (!current() || worker !== r.channel?.active()) return;
          busy = false;
          // A single unreadable bitmap can occur during rotation or foregrounding.
          if (!document.hidden && ++imageErrors >= 4) analysisFailed('La fotocamera non fornisce immagini leggibili. Riprova.');
        });
      };
      // nuovo fotogramma della camera
      const capture = (t) => {
        const video = videoRef.current;
        if (document.hidden || !video || r.preview?.canRead()===false || video.paused || video.readyState < 2 || !(t > lastT)) return;
        if (!video.videoWidth || !video.videoHeight) return;
        const scale = mobile ? Math.min(1, ANALYSIS_SIDE / Math.max(video.videoWidth, video.videoHeight)) : 1;
        const w = Math.round(video.videoWidth * scale), h = Math.round(video.videoHeight * scale);
        lastT = t;
        if (w !== ringW || h !== ringH) { ring.forEach((s) => { s.canvas.width = 0; s.canvas.height = 0; }); ring.length = 0; head = -1; ringW = w; ringH = h; sync.reset(); }
        latest = { t, aspect: w / h, sent: false, src: null };
        if (syncOn) {
          head = (head + 1) % SYNC.keep;
          let slot = ring[head];
          if (!slot) { const c = document.createElement('canvas'); c.width = w; c.height = h; slot = ring[head] = { canvas: c, ctx: c.getContext('2d', { alpha: false }), t: -1 }; }
          const t0 = performance.now();
          try { slot.ctx.drawImage(video, 0, 0, w, h); slot.t = t; }
          catch { syncOn = false; sync.reset(); trySend(); return; }
          copyMs += ((performance.now() - t0) - copyMs) * 0.1; copies += 1;
          if (copies > 30 && copyMs > HEAVY_COPY_MS) { syncOn = false; sync.reset(); }
          latest.src = slot.canvas;
          sync.frame(t);
        }
        trySend();
      };
      // requestVideoFrameCallback: una chiamata per ogni fotogramma nuovo, coi suoi metadati
      const watchVideo = (video) => {
        try { if (r.vfc != null) r.vfcVideo?.cancelVideoFrameCallback?.(r.vfc); } catch { /* già fermo */ }
        const cb = (now, meta) => {
          if (!analyzing || !current() || r.vfcVideo !== video) return;
          r.vfc = video.requestVideoFrameCallback(cb); lastVfcAt = performance.now();
          r.preview?.presented();
          const wasPolling = polling;
          polling = false;
          lastVideoTime = video.currentTime;
          // Return to frame callbacks after a stalled preview. The last fallback
          // frame may be the very frame that woke requestVideoFrameCallback.
          if (wasPolling && now - lastT < 900 / sourceFps) return;
          // ritardo interno della camera (scatto → video), se il telefono lo dichiara: serve ai riflessi
          const lag = meta?.presentationTime - meta?.captureTime;
          if (Number.isFinite(lag) && lag > 0 && lag < 500) stats.camLag = stats.camLag == null ? lag : stats.camLag + (lag - stats.camLag) * 0.1;
          capture(frameTime(now, meta));
        };
        r.vfcVideo = video; r.vfc = video.requestVideoFrameCallback(cb); lastVfcAt = performance.now();
      };

      function handleData(data) {
        if (!analyzing || !current()) return;
        if (data.type === 'initProgress') {
          waitForModel();
          setLoadingHint(data.percent === 100 ? 'Avvio il riconoscimento…' :
            data.percent == null ? 'Scarico il modello…' : `Scarico il modello · ${data.percent}%`);
          return;
        }
        if (data.type === 'upgradeReady') upgradeReady = true;
        // il worker torna al lite perché il full è lento: niente fotogrammi finché non ha finito
        if (data.type === 'swapping') { swapping = true; busySince = performance.now(); }
        if (data.type === 'swapped') {
          swapping = false; setProfile({ model: data.model });
          if (data.tooSlow) { try { localStorage.setItem(LITE_ONLY, '1'); } catch { /* storage */ } }
        }
        if (data.type === 'ready') { clearTimeout(r.timeout); setProfile({ model: data.model }); setStatus('ready'); if (!running) { running = true; loop(); } }
        if (data.type === 'pose') {
          busy = false;
          const now = performance.now();
          if (Number.isFinite(data.ms)) {
            cost = cost ? .85 * cost + .15 * data.ms : data.ms;
            interval = analysisInterval(minInterval, mobile, cost);
          }
          stats.results += 1; stats.wait += ((now - data.time) - stats.wait) * 0.1;
          if (document.hidden || now - data.time > SYNC.liveAfter) { trySend(); return; }
          lastResultTime = data.time;
          updateFresh(now);
          const display = (data.display || data.points)?.map(p =>
            p && p.visibility >= .4 && p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1 ? p : null);
          view.push(display, data.time);
          sync.result(data.time, display, now);
          trySend(); // il modello riparte subito sull'ultimo fotogramma, poi si giudica questo
          onFrameRef.current(data.points, data.time, data.aspect, data.world, { roiThumb: data.roiThumb });
        }
      };
      function loop() {
        if (!analyzing || !current()) return;
        r.raf = requestAnimationFrame(loop);
        const video = videoRef.current, canvas = canvasRef.current, now = performance.now();
        // fotogrammi nuovi: requestVideoFrameCallback col tempo vero; se manca (o smette di arrivare
        // col video in play) si torna a guardare se il video è andato avanti, come prima
        updateFresh(now);
        if (document.hidden) return;
        if (now - lastLoopAt > 500) lastVfcAt = now; // tornati dallo sfondo: non è un blocco
        busySince = waitingSince(busySince, lastLoopAt, now);
        lastLoopAt = now;
        if (video && typeof video.requestVideoFrameCallback === 'function' && r.vfcVideo !== video) watchVideo(video);
        if (video && (!video.requestVideoFrameCallback || (!video.paused && now - lastVfcAt > 1000))) polling = true;
        if (polling && video && !video.paused && video.currentTime !== lastVideoTime && now - lastT >= 960 / sourceFps) {
          // currentTime can tick at display speed while only 20 frames/s arrive.
          const decoded = video.getVideoPlaybackQuality?.().totalVideoFrames || 0;
          if (!decoded || decoded !== lastDecoded) {
            lastDecoded = decoded;
            lastVideoTime = video.currentTime;
            capture(now);
          }
        }
        if ((busy && now - busySince > 2400) || (swapping && now - busySince > 8000)) {
          r.channel?.retry(stall);
          return;
        }
        trySend();
        // lo scheletro si ridisegna a ogni aggiornamento dello schermo, non solo quando il modello risponde
        if (!canvas || !ringW || (mobile && now - lastDraw < 33)) return;
        lastDraw = now;
        if (canvas.width !== ringW || canvas.height !== ringH) { canvas.width = ringW; canvas.height = ringH; drawnT = null; }
        const W = canvas.width, H = canvas.height, ctx = canvas.getContext('2d'), draw = overlayRef.current;
        if (!ctx) return;
        const shown = syncOn ? sync.pick(now) : null;
        const slot = shown && ring.find((s) => s.t === shown.t);
        let points;
        if (shown && slot) {
          // fotogramma letto + il suo scheletro: si ridipinge solo quando cambia (o se c'è un disegno extra)
          stats.synced = true;
          if (shown.t === drawnT && !draw) return;
          if (shown.t !== drawnT) stats.delay += ((latest ? latest.t - shown.t : 0) - stats.delay) * 0.1;
          drawnT = shown.t;
          ctx.drawImage(slot.canvas, 0, 0, W, H);
          points = shown.points;
        } else {
          // video in diretta sotto: canvas trasparente con lo scheletro previsto
          stats.synced = false; drawnT = null;
          ctx.clearRect(0, 0, W, H);
          points = view.frame(now);
        }
        drawSkeleton(ctx, points, W, H);
        if (draw) {
          if (now - mirroredAt > 1000) { mirrored = mirroredOf(canvas); mirroredAt = now; }
          ctx.save();
          try { draw(ctx, W, H, points || null, now, { mirrored, frameTime: shown && slot ? shown.t : null, synced: Boolean(shown && slot) }); }
          catch (e) { if (!overlayErr) { overlayErr = true; console.error('MMA overlay:', e); } }
          ctx.restore();
        }
      }
      let liteOnly = false; try { liteOnly = localStorage.getItem(LITE_ONLY) === '1'; } catch { /* storage */ }
      r.channel = createPoseChannel({
        create: () => new Worker(new URL('../workers/mmaPose.worker.js', import.meta.url)),
        liteOnly: mobile || liteOnly, onData: handleData, onReset: resetAnalysis, onFail: analysisFailed,
      });
      r.channel.start();
    } catch (e) {
      fail(e.name === 'NotAllowedError' ? 'Accesso alla fotocamera non consentito. Abilitalo nel browser oppure usa la guida senza camera.' : e.name === 'NotFoundError' ? 'Nessuna fotocamera disponibile. Puoi allenarti con la guida a round.' : 'Fotocamera occupata o non disponibile. Chiudi le altre app che la usano e riprova.');
    }
  }, [release, minInterval, bindPreview]);
  // tocco sullo schermo → punto 0–1 dell'immagine (come i punti dello scheletro), con object-fit e specchio
  const toImagePoint = useCallback((clientX, clientY) => {
    const video = videoRef.current, el = canvasRef.current || video;
    if (!el || !video?.videoWidth) return null;
    return mapToImage(clientX, clientY, el.getBoundingClientRect(), video.videoWidth, video.videoHeight, getComputedStyle(el).objectFit || 'fill', mirroredOf(el));
  }, []);
  // zona dell'immagine (0–1) da seguire: il worker manda a ogni fotogramma un 32×32 in grigi (extra.roiThumb)
  const setRoi = useCallback((box) => {
    if (!box) { roiRef.current = null; return; }
    const x = clamp01(box.x), y = clamp01(box.y), w = Math.min(1 - x, clamp01(box.w)), h = Math.min(1 - y, clamp01(box.h));
    roiRef.current = w > 0 && h > 0 ? { x, y, w, h } : null;
  }, []);
  // un fotogramma intero rimpicciolito (lato lungo maxSide), in RGBA: per analizzare la scena al tocco
  const grabFrame = useCallback((maxSide = 256) => {
    const video = videoRef.current, w = video?.videoWidth, h = video?.videoHeight;
    if (!w || !h || video.readyState < 2) return null;
    const k = Math.min(1, maxSide / Math.max(w, h)), cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    try {
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(video, 0, 0, cw, ch);
      return { width: cw, height: ch, data: ctx.getImageData(0, 0, cw, ch).data };
    } catch { return null; } finally { c.width = 0; c.height = 0; }
  }, []);
  // numeri per le prove sul telefono: risultati/s, attesa del risultato, ritardo dell'immagine
  const getStats = useCallback(() => {
    const s = statsRef.current, secs = (performance.now() - (s.since ?? 0)) / 1000;
    return { camFps: runtime.current.stream?.getVideoTracks?.()[0]?.getSettings?.().frameRate ?? null, resultsPerSec: secs > 0 ? s.results / secs : 0, waitMs: Math.round(s.wait || 0), imageDelayMs: Math.round(s.delay || 0), synced: Boolean(s.synced), results: s.results || 0, restarts:s.restarts || 0, camLagMs: s.camLag != null ? Math.round(s.camLag) : null };
  }, []);
  return { videoRef, attachVideo, resumePreview, previewState, canvasRef, start, stop, status, loadingHint, error, fresh, profile, toImagePoint, setRoi, grabFrame, getStats, photoAt };
}
