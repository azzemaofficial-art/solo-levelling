import React, { useEffect, useRef, useState } from 'react';

export default function MmaVoiceBookmark({ canMark, onMark }) {
  const recognition = useRef(null), audio = useRef(null), busy = useRef(false);
  const current = useRef(null);
  current.current = { canMark, onMark };
  const [listening,setListening] = useState(false), [status,setStatus] = useState('');
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  function stop() {
    const rec = recognition.current;
    recognition.current = null;
    if (rec) { rec.onend = rec.onerror = rec.onresult = null; try { rec.abort(); } catch { /* Il browser ha già chiuso il microfono. */ } }
    const ctx = audio.current;
    audio.current = null;
    ctx?.close().catch(()=>{});
  }
  useEffect(()=>{
    function hidden() {
      if (document.hidden && recognition.current) {
        stop(); setListening(false); setStatus('Microfono spento. Puoi riattivarlo quando riprendi.');
      }
    }
    document.addEventListener('visibilitychange',hidden);
    return ()=>{ stop(); document.removeEventListener('visibilitychange',hidden); };
  },[]);

  async function mark() {
    if (!current.current.canMark || busy.current) return;
    busy.current = true;
    try {
      const rep = await current.current.onMark();
      if (!rep) { setStatus('Nessun fotogramma recente da segnare.'); return; }
      setStatus('Ripetizione segnata per il riepilogo.');
      const ctx = audio.current;
      if (ctx?.state === 'running') {
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        gain.gain.value = .07; osc.frequency.value = 660;
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(); osc.stop(ctx.currentTime + .09);
      }
    } finally { busy.current = false; }
  }
  function toggle() {
    if (recognition.current) { stop(); setListening(false); setStatus(''); return; }
    const rec = new Recognition();
    recognition.current = rec; rec.lang = 'it-IT'; rec.continuous = true; rec.interimResults = false;
    function failed() {
      stop(); setListening(false); setStatus('Microfono indisponibile. Puoi segnare la ripetizione con il pulsante.');
    }
    rec.onresult = e => {
      for (let i=e.resultIndex; i<e.results.length; i++) {
        const result = e.results[i];
        if (result.isFinal && /^segna[.!?]?$/i.test(result[0].transcript.trim())) { mark(); break; }
      }
    };
    rec.onerror = e => { if (e.error !== 'no-speech' && recognition.current === rec) failed(); };
    rec.onend = () => {
      if (recognition.current !== rec) return;
      stop();
      setListening(false);
      setStatus('Ascolto terminato. Tocca «Attiva il comando» per riaccenderlo, oppure usa il pulsante durante il round.');
    };
    try {
      rec.start(); setListening(true); setStatus('');
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (Audio) { audio.current = new Audio(); audio.current.resume().catch(()=>{}); }
    } catch { failed(); }
  }
  return <section className="mma-pro-card">
    {Recognition ? <>
      <button className="mma-pro-secondary" aria-pressed={listening} onClick={toggle}>{listening ? 'Disattiva microfono' : 'Attiva il comando «segna»'}</button>
      <p>{listening ? 'Microfono attivo. Durante il round dì «segna» per conservare gli ultimi due secondi.' : 'Il browser può usare il proprio servizio vocale per riconoscere la parola.'}</p>
    </> : <p>Su questo browser puoi segnare una ripetizione con il pulsante durante il round.</p>}
    {canMark && <button className="mma-pro-secondary" onClick={mark}>Segna senza fermare il round</button>}
    {status && <p role="status">{status}</p>}
  </section>;
}
