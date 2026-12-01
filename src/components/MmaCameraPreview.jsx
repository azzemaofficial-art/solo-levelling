import React from 'react';

export default function MmaCameraPreview({ camera, mirrored, onReconnect }) {
  const { previewState, resumePreview } = camera;
  return <>
    <video ref={camera.attachVideo} autoPlay muted playsInline style={{transform:mirrored ? 'scaleX(-1)' : undefined}}/>
    {previewState && <div className="mma-preview-recovery" role="status" onClick={event => event.stopPropagation()}>
      <strong>{previewState==='muted' ? 'La fotocamera è temporaneamente sospesa.' :
        previewState==='blocked' ? 'Tocca per avviare il video.' : 'L’immagine si è fermata.'}</strong>
      {previewState==='blocked'
        ? <button type="button" onClick={resumePreview}>Riprendi video</button>
        : <button type="button" onClick={onReconnect}>Ricollega fotocamera</button>}
    </div>}
  </>;
}
