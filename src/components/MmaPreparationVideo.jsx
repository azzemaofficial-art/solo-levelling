import React, { useState } from 'react';
import { videosFor } from '../data/exerciseVideos';

const guides = [
  { id:'MZn7hI5sWzI', label:'Rotazione del busto da seduti', channel:'NHS University Hospitals Plymouth Physiotherapy' },
  { id:'yBjtlZnBkUs', label:'Mobilità delle anche', channel:'Julia Reppel' },
  { ...videosFor('World’s greatest stretch e affondo laterale')[0], label:'Mobilità di busto e anche' },
];

export default function MmaPreparationVideo({ lowerBody = false, videos = guides, title }) {
  const [selected,setSelected] = useState(lowerBody ? 1 : 0);
  const [playing,setPlaying] = useState(false);
  const guide = videos[selected] || videos[0];
  const chapter = guide.start ? '&start=' + guide.start + (guide.end ? '&end=' + guide.end : '') : '';
  return <section className="mma-preparation-video">
    <h3>{title || (videos === guides ? 'Video di preparazione' : 'Video degli esercizi')}</h3>
    <label>{videos === guides ? 'Esercizio di mobilità' : 'Dimostrazione'} <select value={selected} onChange={e=>{setSelected(Number(e.target.value));setPlaying(false);}}>
      {videos.map((g,i)=><option key={g.label} value={i}>{g.label}</option>)}
    </select></label>
    {guide.study && <div className="mma-study"><b>Daghestan MMA · {Math.floor(guide.start/60)}:{String(guide.start%60).padStart(2,'0')} · Variante</b><p>{guide.focus}</p></div>}
    {guide.note && <small>{guide.note} nel video</small>}
    {playing ? <iframe key={guide.label} title={guide.label} src={'https://www.youtube-nocookie.com/embed/'+guide.id+'?playsinline=1&rel=0&autoplay=1'+chapter}
      referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen/>
      : <button type="button" className="mma-pro-secondary" onClick={()=>setPlaying(true)}>Guarda il video</button>}
    <small>{guide.channel} · <a href={'https://www.youtube.com/watch?v='+guide.id+(guide.start ? '&t='+guide.start+'s' : '')} target="_blank" rel="noopener noreferrer">Apri su YouTube</a></small>
  </section>;
}
