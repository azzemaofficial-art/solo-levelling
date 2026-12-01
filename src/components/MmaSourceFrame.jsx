import React, { useEffect, useState } from 'react';
import { getFrames, getOwnSession, getRep } from '../../lib/mmaReplay.js';
import { ROTATION_MOVEMENTS } from '../../lib/mmaRotationReview.js';
import { FrameView } from './MmaFrameReview';

export default function MmaSourceFrame({ reference }) {
  const [saved,setSaved]=useState(null);
  useEffect(()=>{
    let active=true;
    async function read() {
      if (!await getOwnSession(reference.session)) return null;
      const [rep,clip]=await Promise.all([getRep(reference.repId),getFrames(reference.repId)]);
      const frame=clip?.saved?.[reference.frame];
      if (!frame || frame.t!==reference.timeMs || rep?.session!==reference.session) return null;
      return {rep,frame};
    }
    read().then(value=>{if(active)setSaved({reference,value});}).catch(()=>{if(active)setSaved({reference,value:null});});
    return ()=>{active=false;};
  },[reference]);
  return <section className="mma-reference mma-source-frame" aria-label="Fotogramma di riferimento">
    <h3>{ROTATION_MOVEMENTS[reference.movement]} · fotogramma {reference.frame+1}</h3>
    <p>{reference.timeMs} ms dall’inizio del replay segnalato. La linea continua unisce le spalle, quella tratteggiata le anche.</p>
    {saved?.reference===reference && saved.value ? <><FrameView torso frame={saved.value.frame} rep={saved.value.rep} side="R"/>
      {!saved.value.frame.photo && <p>Di questo fotogramma è disponibile lo scheletro.</p>}</> :
      <p role="status">{saved?.reference===reference ? 'Il fotogramma originale non è disponibile su questo dispositivo.' : 'Apro il fotogramma originale…'}</p>}
  </section>;
}
