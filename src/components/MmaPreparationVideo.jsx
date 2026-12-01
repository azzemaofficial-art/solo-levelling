import React, { useState } from 'react';
import { videosFor } from '../data/exerciseVideos';

const guides = [
  { id:'MZn7hI5sWzI', label:'Rotazione del busto da seduti', channel:'NHS University Hospitals Plymouth Physiotherapy' },
  { id:'yBjtlZnBkUs', label:'Mobilità delle anche', channel:'Julia Reppel' },
  { ...videosFor('World’s greatest stretch e affondo laterale')[0], label:'Mobilità di busto e anche' },
];

export default function MmaPreparationVideo({ lowerBody = false }) {
  const [selected,setSelected] = useState(lowerBody ? 1 : 0);
  const [playing,setPlaying] = useState(false);
  const guide = guides[selected];
  return <section className="mma-preparation-video">
    <h3>Video di preparazione</h3>
    <label>Esercizio di mobilità <select value={selected} onChange={e=>{setSelected(Number(e.target.value));setPlaying(false);}}>
      {guides.map((g,i)=><option key={g.id} value={i}>{g.label}</option>)}
    </select></label>
    {playing ? <iframe key={guide.id} title={guide.label} src={'https://www.youtube-nocookie.com/embed/'+guide.id+'?playsinline=1&rel=0&autoplay=1'}
      referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen/>
      : <button type="button" className="mma-pro-secondary" onClick={()=>setPlaying(true)}>Guarda il video</button>}
    <small>{guide.channel} · <a href={'https://www.youtube.com/watch?v='+guide.id} target="_blank" rel="noopener noreferrer">Apri su YouTube</a></small>
  </section>;
}
