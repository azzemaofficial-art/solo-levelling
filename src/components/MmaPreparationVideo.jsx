import React, { useEffect, useState } from 'react';
import { MOVES } from '../data/mmaMoves';
import { videosFor } from '../data/exerciseVideos';

const guides = [
  { id:'MZn7hI5sWzI', label:'Rotazione del busto da seduti', channel:'NHS University Hospitals Plymouth Physiotherapy' },
  { id:'yBjtlZnBkUs', label:'Mobilità delle anche', channel:'Julia Reppel' },
  { ...videosFor('World’s greatest stretch e affondo laterale')[0], label:'Mobilità di busto e anche' },
];

const timestamp=seconds=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
export default function MmaPreparationVideo({ lowerBody = false, videos = guides, title, initial }) {
  const [selected,setSelected] = useState(initial??(lowerBody ? 1 : 0));
  const [replay,setReplay]=useState(0);
  const [playing,setPlaying] = useState(false);
  useEffect(()=>{
    if (!playing) return;
    const stop=()=>setPlaying(false);
    const hide=()=>{if(document.hidden)stop();};
    window.addEventListener('solo-mma-stop-videos',stop);
    document.addEventListener('visibilitychange',hide);
    return ()=>{
      window.removeEventListener('solo-mma-stop-videos',stop);
      document.removeEventListener('visibilitychange',hide);
    };
  },[playing]);
  const guide = videos[selected] || videos[0];
  const chapter = (guide.start ? '&start=' + guide.start : '') + (guide.end ? '&end=' + guide.end : '');
  const cue=guide.focus||MOVES[guide.moves?.[0]]?.cue;
  const interval=guide.start||guide.end ? timestamp(guide.start||0)+(guide.end?' – '+timestamp(guide.end):'') : '';
  return <section className="mma-preparation-video">
    <h3>{title || (videos === guides ? 'Video di preparazione' : 'Video degli esercizi')}</h3>
    <label>{videos === guides ? 'Esercizio di mobilità' : 'Dimostrazione'} <select value={selected} onChange={e=>{setSelected(Number(e.target.value));setPlaying(false);}}>
      {videos.map((g,i)=><option key={g.id+'-'+i} value={i}>{g.label}</option>)}
    </select></label>
    {(cue || interval) && <div className="mma-study"><b>{guide.study?'Daghestan MMA · Variante':'Cosa osservare'}{interval && ' · '+interval}</b>
      <p>{cue||guide.label}</p></div>}
    {guide.note && <small>{guide.note} nel video</small>}
    {playing ? <iframe key={replay} title={guide.label} src={'https://www.youtube-nocookie.com/embed/'+guide.id+'?playsinline=1&rel=0&autoplay=1'+chapter}
      referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen/>
      : <button type="button" className="mma-pro-secondary" onClick={()=>{window.dispatchEvent(new Event('solo-mma-stop-videos'));setPlaying(true);}}>Guarda il video</button>}
    {playing && <>
      <div className="mma-video-tools">
        <button type="button" onClick={()=>setReplay(n=>n+1)}>{chapter?'Ripeti il capitolo':'Rivedi dall’inizio'}</button>
        <button type="button" onClick={()=>setPlaying(false)}>Chiudi video</button>
      </div>
      <small>Per rallentare, scegli 0,5× nelle impostazioni del video se disponibile.</small>
    </>}
    <small>{guide.channel} · <a href={'https://www.youtube.com/watch?v='+guide.id+(guide.start ? '&t='+guide.start+'s' : '')} target="_blank" rel="noopener noreferrer">Apri su YouTube</a></small>
  </section>;
}
