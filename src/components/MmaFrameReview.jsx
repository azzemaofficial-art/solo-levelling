import React, { useEffect, useState } from 'react';
import { ARM_STATUS } from '../../lib/armVisibility.js';
import { CLIP_JOINTS } from '../../lib/mmaClips.js';
import { armAt, feedbackPacket, flushReviews, getFrames, pendingReview, getRep, saveFeedback, queueReview } from '../../lib/mmaReplay.js';

import { JOINT_NAMES, evidenceFor, firstEvidence, nearestFrame } from '../../lib/mmaReviewFocus.js';

export function FrameView({ frame, side, rep, point, editing, onPick, highlight }) {
  const [photo, setPhoto] = useState(null);
  useEffect(() => {
    if (!frame?.photo) { setPhoto(null); return; }
    const url = URL.createObjectURL(frame.photo);
    setPhoto({ blob:frame.photo, url }); return () => URL.revokeObjectURL(url);
  }, [frame]);
  const { points, states, angle } = armAt(frame, side, rep.aspect);
  const weak = states.includes('weak');
  const missing = JOINT_NAMES.filter((_, n) => !points[n]);
  const url = photo && photo.blob === frame.photo ? photo.url : null;
  const coords = points.map(p => p && [rep.mirrored ? 1000-p[0] : p[0], p[1]/rep.aspect]);
  return <>
    <svg className="mma-frame-image" viewBox={'0 0 1000 '+1000/rep.aspect} role="img" aria-label="Spalla, gomito e polso osservati nel fotogramma" onClick={e=>{
        if(!editing)return;
        const svg=e.currentTarget, matrix=svg.getScreenCTM();
        if(!matrix)return;
        const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
        const x=Math.round(rep.mirrored?1000-p.x:p.x), y=Math.round(p.y*rep.aspect);
        if(x>=0 && x<=1000 && y>=0 && y<=1000)onPick([x,y]);
      }}>
      {url && <image href={url} width="1000" height={1000/rep.aspect} transform={rep.mirrored ? 'translate(1000 0) scale(-1 1)' : undefined} />}
      {!url && [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]].map(([a,b])=>{
        const [p,q]=[a,b].map(id=>frame.points[CLIP_JOINTS.indexOf(id)]);
        if(![p,q].every(v=>v && v[2]>=40 && v[0]>0 && v[0]<1000 && v[1]>0 && v[1]<1000))return null;
        return <line key={a+'-'+b} x1={rep.mirrored?1000-p[0]:p[0]} y1={p[1]/rep.aspect} x2={rep.mirrored?1000-q[0]:q[0]} y2={q[1]/rep.aspect} stroke="#566b80" strokeWidth="5"/>;
      })}
      {[0,1].map(i => coords[i] && coords[i+1] && <line key={i} x1={coords[i][0]} y1={coords[i][1]} x2={coords[i+1][0]} y2={coords[i+1][1]} stroke="#eafbff" strokeWidth="5" />)}
      {coords.map((p,i) => p && <circle key={i} cx={p[0]} cy={p[1]} r="13" stroke="#102330" strokeWidth="4" fill={['#7aebd2','#ffc76e','#d5a2ff'][i]}/>)}
      {coords.map((p,n) => p && highlight === JOINT_NAMES[n] && <circle key={'focus'+n} cx={p[0]} cy={p[1]} r="23" fill="none" stroke="#fff" strokeWidth="5"/>)}
      {point && <circle cx={rep.mirrored?1000-point[0]:point[0]} cy={point[1]/rep.aspect} r="19" fill="none" stroke="white" strokeDasharray="9 5" strokeWidth="6"/>}
    </svg>
    <p>{JOINT_NAMES.map((name,i) => <span className={'mma-joint j'+i} key={name}>{name}{' · '+ARM_STATUS[states[i]]} </span>)}</p>
    <p>Angolo del gomito sullo schermo <b>{angle == null ? 'non leggibile' : angle+'°'}</b>{!frame.photo && ' · solo scheletro'}</p>
    {states.includes('overlap') ? <p>I punti destro e sinistro si sovrappongono nell’immagine. L’angolo del gomito resta sospeso.</p> : missing.length > 0 ? <p>Per misurare l’angolo manca un punto leggibile: {missing.join(', ').toLowerCase()}.</p> : weak && <p>Un punto è incerto in questo fotogramma. Scorri per cercare una lettura più chiara.</p>}
  </>;
}

export default function MmaFrameReview({ rep, onClose }) {
  const [frames,setFrames] = useState(null), [i,setI] = useState(rep.feedback?.frame ?? 0);
  const [side,setSide] = useState(rep.feedback?.side || rep.marks[0]?.side || 'R');
  const [playing,play] = useState(false), [message,msg] = useState(''), [busy,setBusy] = useState(false);
  const [note,setNote] = useState(rep.feedback?.note || ''), [joint,setJoint] = useState(rep.feedback?.joint || 'Gomito');
  const [row,setRow] = useState(rep), [editing,setEditing]=useState(false), [picked,setPicked]=useState(null);
  const [focus,setFocus] = useState(null), [verdict,setVerdict] = useState('');
  function focusOn(target) {
    if (!target) return;
    setFocus(target); setI(target.index); play(false);
    if (target.side) setSide(target.side);
    if (target.joint) setJoint(target.joint);
  }
  function restore(f) {
    if(!f)return;
    setI(f.frame);setSide(f.side);setJoint(f.joint);setNote(f.note);setPicked(f.point?{i:f.frame,side:f.side,joint:f.joint,point:f.point}:null);play(false);setEditing(false);
  }
  const point=picked?.i===i && picked.side===side && picked.joint===joint ? picked.point : null;
  useEffect(() => {
    let active=true;
    Promise.all([getFrames(rep.id),getRep(rep.id)]).then(([data,latest])=>{ if (active) {
      const loaded = data?.saved || [], current = latest || rep;
      setFrames(loaded); setRow(current); setVerdict(current.verdict || '');
      focusOn(firstEvidence(current, loaded));
      if (current.feedback && loaded[current.feedback.frame]) restore(current.feedback);
    } }).catch(()=>{if(active) msg('Impossibile leggere i fotogrammi salvati.');});
    return ()=>{active=false;};
  },[rep.id]);
  useEffect(() => {
    if (!playing || !frames?.length) return;
    if (i >= frames.length-1) { play(false); return; }
    const timer=setTimeout(()=>setI(i+1),Math.max(20,(frames[i+1].t-frames[i].t)*2));
    return ()=>clearTimeout(timer);
  },[playing,i,frames]);
  function jump(n) { play(false); setI(n); }
  async function annotate(send) {
    play(false); setBusy(true);
    const feedback={frame:i,timeMs:frames[i].t,side,joint,verdict,note:note.trim(),point,updatedAt:Date.now()};
    try {
      const next=await saveFeedback(row.id,feedback); setRow(next); msg('Correzione salvata sul dispositivo.');
      if (send) {
        const packet=feedbackPacket(next,frames,feedback);
        await queueReview(packet);
        try { await flushReviews(); } catch { /* durable queue, retried at next visit */ }
        msg(await pendingReview(packet.id) ? 'Feedback in coda. Riproveremo alla prossima connessione.' : 'Feedback ricevuto dal registro del coach.');
      }
    } catch (e) { msg(e.message || 'Salvataggio non riuscito.'); } finally {setBusy(false);}
  }
  const frame=frames?.[i];
  const sampleGap = i>0 && frame ? frame.t-frames[i-1].t : null;
  return <section className="mma-reference mma-frame-review" aria-label="Revisione della ripetizione">
    <header><h3>{rep.title}</h3><button type="button" onClick={onClose}>Chiudi replay</button></header>
    {frame ? <>
      {focus && i === focus.index && (!focus.side || side === focus.side) && <p className="mma-review-focus"><b>{focus.label}</b> · {focus.issue.text}</p>}
      <FrameView highlight={focus?.index===i && side===focus?.side ? focus.joint : null} frame={frame} side={side} rep={rep} point={point} editing={editing} onPick={p=>{setPicked({i,side,joint,point:p});setEditing(false);msg('Posizione indicata. Salva la correzione.');}}/>
      <label>Fotogramma {i+1} di {frames.length} · {frame.t} ms
        <input aria-label="Fotogramma" type="range" min="0" max={frames.length-1} value={i} onChange={e=>jump(Number(e.target.value))}/>
      </label>
      <div className="mma-reference-options"><button disabled={!i} onClick={()=>jump(i-1)}>← Indietro</button>
        <button onClick={()=>{if(i===frames.length-1)setI(0);play(!playing);}}>{playing?'Ferma':'Riproduci ½×'}</button>
        <button disabled={i===frames.length-1} onClick={()=>jump(i+1)}>Avanti →</button></div>
      <div className="mma-reference-options">{[['L','Sinistro'],['R','Destro']].map(([s,label])=><button key={s} aria-pressed={s===side} onClick={()=>setSide(s)}>Braccio {label.toLowerCase()}</button>)}</div>
      {sampleGap!=null && <p>Intervallo dal fotogramma precedente · {sampleGap} ms{sampleGap>150 ? ' · Campionamento discontinuo in questo tratto.' : ''}</p>}
      <h4>Perché il coach è intervenuto</h4>
      {rep.explanation && <p>{rep.explanation}</p>}
      {rep.marks.map((m,n)=><div key={n}><b>{m.label}</b>{m.peak!=null && m.peak>=0 && m.peak<=frames.at(-1).t && <button onClick={()=>{jump(nearestFrame(frames,m.peak)); if(m.side)setSide(m.side);}}>Vai al picco</button>}
        {m.start!=null && m.end!=null && <p>Finestra del gesto · {Math.max(0,m.start)}–{Math.min(frames.at(-1).t,m.end)} ms</p>}
        {(m.elbow!=null || m.shoulders!=null || m.guard!=null) && <p>{[m.elbow!=null && 'Gomito al picco '+m.elbow+'°',m.shoulders!=null && 'Variazione spalle ≈ '+m.shoulders+'°',m.guard!=null && 'Mano libera alta nel '+Math.round(m.guard*100)+'% dei campioni leggibili'].filter(Boolean).join(' · ')}</p>}
        {m.issues.length ? m.issues.map((issue,k)=><p key={k}>{issue.text} {issue.measure} {evidenceFor(m,issue,frames) && <button onClick={()=>focusOn(evidenceFor(m,issue,frames))}>Mostra il momento</button>}</p>) : <p>Nessuna correzione registrata per questo gesto.</p>}</div>)}
      <h4>Correggi la lettura di questo fotogramma</h4>
      {row.notes?.map(f=><button key={[f.frame,f.side,f.joint].join('-')} onClick={()=>restore(f)}>Nota al fotogramma {f.frame+1} · {f.joint} · {f.note || 'Posizione corretta'}</button>)}
      <fieldset className="mma-verdict"><legend>La lettura di questa ripetizione ti torna?</legend>
        <button aria-pressed={verdict==='confirmed'} onClick={()=>setVerdict('confirmed')}>Confermo</button>
        <button aria-pressed={verdict==='disputed'} onClick={()=>setVerdict('disputed')}>Contesto la lettura</button>
      </fieldset>
      <label>Punto da verificare <select value={joint} onChange={e=>setJoint(e.target.value)}>{['Spalla','Gomito','Polso','Movimento non riconosciuto','Altra lettura'].map(x=><option key={x}>{x}</option>)}</select></label>
      {['Spalla','Gomito','Polso'].includes(joint) && <button aria-pressed={editing} onClick={()=>{play(false);setEditing(!editing);}}>{editing?'Tocca la posizione corretta sul fotogramma':'Indica la posizione corretta'}</button>}
      <label>Che cosa è successo? <textarea maxLength={500} value={note} onChange={e=>setNote(e.target.value)} /></label>
      <div className="mma-reference-options"><button disabled={busy || (!note.trim() && !point && !verdict)} onClick={()=>annotate(false)}>Salva nota</button>
        <button disabled={busy || (!note.trim() && !point && !verdict)} onClick={()=>annotate(true)}>Invia feedback al coach</button></div>
      <p>L’invio comprende la nota, il giudizio originale e i punti dello scheletro vicini al fotogramma. Le immagini restano su questo dispositivo.</p>
    </> : <p>{frames ? 'Nessun fotogramma disponibile.' : 'Apro i fotogrammi…'}</p>}
    <p role="status">{message}</p>
  </section>;
}
