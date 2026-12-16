import React, { useEffect, useRef, useState } from 'react';

export default function MmaCameraPreview({ camera, mirrored, onReconnect, quiet=false }) {
  const { previewState, resumePreview } = camera;
  // Diagnosi temporanea (10/12/2026): su iPhone l'immagine si ferma e sul Mac non si riproduce.
  // La riga dice quale pezzo si è fermato (traccia, video o letture). Togliere a problema risolto.
  const cam = useRef(camera), [diag, setDiag] = useState('');
  cam.current = camera;
  useEffect(() => {
    if (quiet && !previewState) return;
    let last = 0;
    const timer = setInterval(() => {
      const c = cam.current, v = c.videoRef.current, track = v?.srcObject?.getVideoTracks?.()[0], n = c.getStats().results;
      setDiag(`${new Date().toLocaleTimeString('it-IT')} · cam ${c.status} · traccia ${track ? (track.muted ? 'sospesa' : track.readyState) : 'assente'} · video ${v ? `${v.paused ? 'pausa' : 'play'} ${v.currentTime.toFixed(0)}s rs${v.readyState}` : 'assente'} · letture ${Math.max(0, n - last)}/s`);
      last = n;
    }, 1000);
    return () => clearInterval(timer);
  }, [quiet,previewState]);
  return <>
    <video ref={camera.attachVideo} autoPlay muted playsInline style={{transform:mirrored ? 'scaleX(-1)' : undefined}}/>
    {diag && (!quiet || previewState) && <small aria-hidden="true" style={{position:'absolute',left:4,bottom:4,zIndex:3,padding:'2px 5px',font:'10px/1.3 monospace',background:'#000a',color:'#fff',pointerEvents:'none'}}>{diag}</small>}
    {previewState && <div className="mma-preview-recovery" role="status" onClick={event => event.stopPropagation()}>
      <strong>{previewState==='muted' ? 'La fotocamera è temporaneamente sospesa.' :
        previewState==='blocked' ? 'Tocca per avviare il video.' : 'L’immagine si è fermata.'}</strong>
      {previewState==='blocked'
        ? <button type="button" onClick={resumePreview}>Riprendi video</button>
        : <button type="button" onClick={onReconnect}>Ricollega fotocamera</button>}
    </div>}
  </>;
}
