import React, { useEffect, useRef, useState } from 'react';
import MmaCorrectionGuide from './MmaCorrectionGuide';
import MmaSkeletonLayer from './MmaSkeletonLayer';
import { footProjection } from '../../lib/mmaFeetReplay.js';
import { ARM_STATUS } from '../../lib/armVisibility.js';
import { CLIP_JOINTS } from '../../lib/mmaClips.js';
import { FRIDAY_ID, fridayFootReading } from '../../lib/mmaFriday.js';
import { armAt, feedbackPacket, flushReviews, getFrames, getOwnSession, pendingReview, getRep, replayPhotoBlob, saveFeedback, queueReview } from '../../lib/mmaReplay.js';

import { JOINT_NAMES, evidenceFor, firstEvidence, nearestFrame } from '../../lib/mmaReviewFocus.js';
import { ROTATION_CAUSES, ROTATION_CHOICES, ROTATION_JOINT, ROTATION_MOVEMENTS, movementAt, rotationAnnotations, rotationAt, rotationReferenceFrame } from '../../lib/mmaRotationReview.js';

function TorsoLines({ frame, rep, reference = false }) {
  return <g opacity={reference ? .45 : 1}>{[[11,12,'#ffd57a'],[23,24,'#d398ff']].map(([a,b,color])=>{
    const pair = [a,b].map(id=>frame.points[CLIP_JOINTS.indexOf(id)]);
    if (!pair.every(p=>p && p[2]>=65 && p[0]>0 && p[0]<1000 && p[1]>0 && p[1]<1000)) return null;
    const [[x,y],[u,v]] = pair.map(p=>[rep.mirrored?1000-p[0]:p[0],p[1]/rep.aspect]);
    return <g key={a} stroke={color} fill={reference?'none':color}><line x1={x} y1={y} x2={u} y2={v} strokeWidth={reference?4:7} strokeDasharray={a===23?'18 8':undefined}/><circle cx={x} cy={y} r={reference?12:8}/><circle cx={u} cy={v} r={reference?12:8}/></g>;
  })}</g>;
}

function FootLines({ frame, rep, reference=false }) {
  const feet=footProjection(frame,rep.aspect,rep.mirrored);
  return feet.map(({points,axis},side)=>{
    const edges=[[0,1],[1,2],[2,3],...(axis?[[3,4]]:[])];
    return <g key={side} stroke={side?'#b8a4ff':'#6de2d3'} strokeWidth="6" strokeLinecap="round" opacity={reference ? .5 : 1}>
      {edges.map(([a,b])=>{
        const p=points[a], q=points[b];
        if (!p || !q) return null;
        return <line key={a} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]}
          strokeWidth={b===4?10:6} strokeDasharray={reference?'12 11':undefined}/>;
      })}
      {points.map((p,i) => p && <circle key={i} cx={p[0]} cy={p[1]} r={i===4?11:8} fill={reference?'none':'white'}/>)}
    </g>;
  });
}

export function FrameView({ frame, side, rep, point, editing, onPick, highlight, torso = false, feet = false, referenceFrame, movie, videoRef, onVideoEnd, onVideoError, gap=false, clean=false }) {
  const [photo, setPhoto] = useState(null);
  useEffect(() => {
    const blob=!movie && replayPhotoBlob(frame?.photo);
    if (!blob) { setPhoto(null); return; }
    const url = URL.createObjectURL(blob);
    setPhoto({ source:frame.photo, url }); return () => URL.revokeObjectURL(url);
  }, [frame,movie]);
  const { points, states, angle } = armAt(frame, side, rep.aspect);
  const weak = states.includes('weak');
  const missing = JOINT_NAMES.filter((_, n) => !points[n]);
  const url = photo && photo.source === frame.photo ? photo.url : null;
  const coords = points.map(p => p && [rep.mirrored ? 1000-p[0] : p[0], p[1]/rep.aspect]);
  return <>
    <div className={movie?'mma-round-movie':undefined} style={movie?{aspectRatio:String(rep.aspect)}:undefined}>
    {movie && <video ref={videoRef} playsInline muted preload="auto" src={movie} aria-label="Video della fotocamera" onEnded={onVideoEnd} onError={onVideoError} style={{transform:rep.mirrored?'scaleX(-1)':undefined}}/>}
    <svg style={gap?{visibility:'hidden'}:undefined} className="mma-frame-image" viewBox={'0 0 1000 '+1000/rep.aspect} role="img" aria-label={feet ? 'Anche, ginocchia e caviglie nel fotogramma' : torso ? 'Linee delle spalle e delle anche nel fotogramma' : 'Spalla, gomito e polso osservati nel fotogramma'} onClick={e=>{
        if(!editing)return;
        const svg=e.currentTarget, matrix=svg.getScreenCTM();
        if(!matrix)return;
        const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
        const x=Math.round(rep.mirrored?1000-p.x:p.x), y=Math.round(p.y*rep.aspect);
        if(x>=0 && x<=1000 && y>=0 && y<=1000)onPick([x,y]);
      }}>
      {url && <image href={url} width="1000" height={1000/rep.aspect} transform={rep.mirrored ? 'translate(1000 0) scale(-1 1)' : undefined} />}
      {!clean && <>
      {!editing && <MmaSkeletonLayer packed={frame.points} width={1000} height={1000/rep.aspect}
        mirrored={rep.mirrored} opacity={url || movie ? .66 : 1}/>}
      {feet && referenceFrame && <FootLines frame={referenceFrame} rep={rep} reference/>}
      {feet && <FootLines frame={frame} rep={rep}/>}
      {!torso && !feet && <>{[0,1].map(i => coords[i] && coords[i+1] && <line key={i} x1={coords[i][0]} y1={coords[i][1]} x2={coords[i+1][0]} y2={coords[i+1][1]} stroke="#eafbff" strokeWidth="5" />)}
      {coords.map((p,i) => p && <circle key={i} cx={p[0]} cy={p[1]} r="13" stroke="#102330" strokeWidth="4" fill={['#7aebd2','#ffc76e','#d5a2ff'][i]}/>)}
      {coords.map((p,n) => p && highlight === JOINT_NAMES[n] && <circle key={'focus'+n} cx={p[0]} cy={p[1]} r="23" fill="none" stroke="#fff" strokeWidth="5"/>)}
      {point && <circle cx={rep.mirrored?1000-point[0]:point[0]} cy={point[1]/rep.aspect} r="19" fill="none" stroke="white" strokeDasharray="9 5" strokeWidth="6"/>}
      </>}{torso && referenceFrame && <TorsoLines frame={referenceFrame} rep={rep} reference/>}
      {torso && <TorsoLines frame={frame} rep={rep}/>}
      </>}
    </svg></div>
    {gap && <p>Tratto del video senza una lettura affidabile dello scheletro.</p>}
    {(torso || feet) && !frame.photo && !movie && <p>Di questo fotogramma è disponibile lo scheletro.</p>}
    {feet && rep.exerciseId===FRIDAY_ID && <p>{fridayFootReading(frame).text}</p>}
    {feet && <div className="mma-leg-reading">{footProjection(frame,rep.aspect,rep.mirrored).map(({angle,label},side)=>
      <div key={side}><b>{side?'Destro':'Sinistro'}</b><span>Ginocchio 2D · {angle==null?'—':angle+'°'}</span><span>{label}</span></div>)}</div>}
    {!torso && !feet && <><p>{JOINT_NAMES.map((name,i) => <span className={'mma-joint j'+i} key={name}>{name}{' · '+ARM_STATUS[states[i]]} </span>)}</p>
    <p>Angolo del gomito sullo schermo <b>{angle == null ? 'non leggibile' : angle+'°'}</b>{!frame.photo && !movie && ' · solo scheletro'}</p>
    {states.includes('overlap') ? <p>I punti destro e sinistro si sovrappongono nell’immagine. L’angolo del gomito resta sospeso.</p> : missing.length > 0 ? <p>Per misurare l’angolo manca un punto leggibile: {missing.join(', ').toLowerCase()}.</p> : weak && <p>Un punto è incerto in questo fotogramma. Scorri per cercare una lettura più chiara.</p>}</>}
  </>;
}

export default function MmaFrameReview({ rep, stance, onClose, initialRotation = false, initialFeedback }) {
  const feet = rep.exerciseId === FRIDAY_ID;
  const [guideStance]=useState(()=>{
    if (stance) return stance;
    try { return localStorage.getItem('shadow_monarch_mma_stance') || 'orthodox'; }
    catch { return 'orthodox'; }
  });
  const videoRef=useRef(null);
  const [movie,setMovie]=useState(null), [gap,setGap]=useState(false);
  const [frames,setFrames] = useState(null), [i,setI] = useState(rep.feedback?.frame ?? 0);
  const [side,setSide] = useState(rep.feedback?.side || rep.marks[0]?.side || 'R');
  const [playing,play] = useState(false), [message,msg] = useState(''), [busy,setBusy] = useState(false);
  const [note,setNote] = useState(rep.feedback?.note || ''), [joint,setJoint] = useState(rep.feedback?.joint || 'Gomito');
  const [row,setRow] = useState(rep), [editing,setEditing]=useState(false), [picked,setPicked]=useState(null);
  const [focus,setFocus] = useState(null), [verdict,setVerdict] = useState('');
  const [torso,showTorso] = useState(initialRotation);
  const [legs,showLegs]=useState(false);
  const [reference,setReference]=useState(null);
  const [positioned,setPositioned] = useState(false);
  const [overlay,setOverlay] = useState(false);
  const [clean,setClean]=useState(false);
  const [rotationDraft,setRotationDraft] = useState(null), [session,setSession] = useState(null);
  function focusOn(target) {
    if (!target) return;
    setClean(false); setFocus(target); setI(target.index); play(false);
    if (target.side) setSide(target.side);
    if (target.joint) setJoint(target.joint);
  }
  function restore(f) {
    if(!f)return;
    setI(f.frame);setSide(f.side);setJoint(f.joint);setNote(f.note);setPicked(f.point?{i:f.frame,side:f.side,joint:f.joint,point:f.point}:null);play(false);setEditing(false);
  }
  const point=picked?.i===i && picked.side===side && picked.joint===joint ? picked.point : null;
  useEffect(() => {
    let active=true,url;
    Promise.all([getFrames(rep.id),getRep(rep.id),getOwnSession(rep.session)]).then(([data,latest,ownerSession])=>{ if (active) {
      const loaded = data?.saved || [], current = latest || rep;
      const blob=replayPhotoBlob(data?.movie);
      if (blob) { url=URL.createObjectURL(blob); setMovie(url); }
      else if (current.videoType) msg('Video in attesa di sincronizzazione. Puoi consultare lo scheletro.');
      setSession(ownerSession); setRotationDraft(null);
      setFrames(loaded); setRow(current); setVerdict(current.verdict || '');
      focusOn(firstEvidence(current, loaded));
      if (current.feedback && loaded[current.feedback.frame]) { restore(current.feedback); if (feet && current.feedback.joint==='Appoggi') showTorso(false); }
      if (initialRotation && loaded.length && (!feet || current.feedback?.joint !== 'Appoggi')) {
        const pinned=initialFeedback && loaded[initialFeedback.frame]?.t===initialFeedback.timeMs;
        setI(pinned ? initialFeedback.frame : current.recording ? 0 : rotationReferenceFrame(current,loaded));
      }
    } }).catch(()=>{if(active) msg('Impossibile leggere i fotogrammi salvati.');});
    return ()=>{active=false;if(url) URL.revokeObjectURL(url);};
  },[rep.id,initialRotation,initialFeedback?.frame,initialFeedback?.timeMs]);
  useEffect(() => {
    if (!playing || movie || !frames?.length) return;
    if (i >= frames.length-1) { play(false); return; }
    const timer=setTimeout(()=>setI(i+1),Math.max(20,(frames[i+1].t-frames[i].t)*2));
    return ()=>clearTimeout(timer);
  },[playing,i,frames,movie]);
  const offset=row.videoOffset || 0;
  useEffect(()=>{
    const el=videoRef.current;
    if (!movie || !el || playing || !frames?.[i]) return;
    el.pause();
    setGap(false);
    const seek=()=>{el.currentTime=Math.max(0,(frames[i].t-offset)/1000);};
    if (el.readyState) seek();
    else el.addEventListener('loadedmetadata',seek);
    return ()=>el.removeEventListener('loadedmetadata',seek);
  },[movie,frames,playing,i,offset]);
  useEffect(()=>{
    const el=videoRef.current;
    if (!movie || !el || !playing || !frames?.length) return;
    let animation;
    const sync=()=>{
      const time=el.currentTime*1000+offset;
      const n=nearestFrame(frames,time);
      setI(n);setGap(Math.abs(frames[n].t-time)>180 || !frames[n].points.some(p=>p && p[2]>=55));
      animation=requestAnimationFrame(sync);
    };
    el.playbackRate=.5;
    el.play().catch(()=>{play(false);msg('Impossibile avviare il video. Puoi scorrere i fotogrammi.');});
    sync();
    return ()=>{cancelAnimationFrame(animation);el.pause();};
  },[movie,frames,playing,offset]);
  function jump(n) { play(false); setI(n); setPositioned(true); }
  useEffect(() => {
    if (!feet) return;
    const annotation = row.notes?.find(f => f.frame === i && f.joint === 'Appoggi');
    setVerdict(annotation?.verdict || ''); setNote(annotation?.note || '');
  }, [feet, i, row]);
  async function annotate(send) {
    play(false); setBusy(true);
    const feedback={frame:i,timeMs:frames[i].t,side:feet?'both':side,joint:feet?'Appoggi':joint,verdict,note:note.trim(),point,updatedAt:Date.now()};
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
  const ratings=rotationAnnotations(row);
  const selectedRating=ratings.find(f=>f.frame===i);
  const shownRating=selectedRating || ratings[0];
  const draft=rotationDraft?.frame===i ? rotationDraft : selectedRating;
  const cause=draft?.cause || '', rotationNote=draft?.note || '';
  const sampleGap = i>0 && frame ? frame.t-frames[i-1].t : null;
  const reading = torso && frame ? rotationAt(frames,i,rep.aspect) : null;
  const inferredMotion=movementAt({...row, exerciseId:row.exerciseId || session?.exerciseId, sessionMode:row.sessionMode || session?.mode},frame?.t);
  const movement=feet ? 'mat' : draft?.movement || inferredMotion;
  function editRotation(change) { setRotationDraft({frame:i,movement,cause,note:rotationNote,...change}); }
  async function rateRotation(choice) {
    play(false); setBusy(true);
    try {
      const feedback = { joint:ROTATION_JOINT, rotation:choice, movement, frame:i, timeMs:frame.t, reading:reading.state, cause, note:rotationNote.trim(),
        ...(reading.state === 'clear' && {fromMs:reading.fromMs, shoulders:reading.shoulders, hips:reading.hips}), updatedAt:Date.now() };
      setRow(await saveFeedback(rep.id,feedback));
      setRotationDraft(d=>d?.frame===feedback.frame ? null : d);
      msg('Lettura salvata. Il coach la usa per la settimana successiva su questo dispositivo.');
    } catch { msg('Impossibile salvare la lettura. Riprova.'); } finally { setBusy(false); }
  }
  async function sendRotation() {
    setBusy(true);
    try {
      const packet=feedbackPacket(row,frames,shownRating);
      await queueReview(packet);
      try { await flushReviews(); } catch { /* Il registro ritenta dalla coda. */ }
      msg(await pendingReview(packet.id) ? 'Feedback sulla rotazione in coda.' : 'Feedback sulla rotazione ricevuto dal registro del coach.');
    } catch(e) { msg(e.message || 'Invio non riuscito.'); } finally {setBusy(false);}
  }
  return <section className="mma-reference mma-frame-review" aria-label="Revisione della ripetizione">
    <header><h3>{rep.title}</h3><button type="button" onClick={onClose}>Chiudi replay</button></header>
    {row.recording && <p>Durata {Math.round(row.duration/1000)} s · {row.recording.clear} letture del corpo{row.recording.gap>600 && ' · Scheletro discontinuo'}{row.recording.incomplete && ' · Video parziale'}</p>}
    {rep.registeredExcerpt && <p>Fotogramma originale {rep.frameOffset+i+1}. Il registro ha conservato i fotogrammi da {rep.frameOffset+1} a {rep.frameOffset+rep.count} della ripetizione.</p>}
    {frame ? <>
      {focus && i === focus.index && (!focus.side || side === focus.side) && <p className="mma-review-focus"><b>{focus.label}</b> · {focus.issue.text}</p>}
      <div className="mma-reference-options" role="group" aria-label="Vista del replay">
        <button aria-pressed={!torso && !legs} onClick={()=>{setClean(false);showLegs(false); showTorso(false);}}>{feet ? 'Appoggi' : 'Braccio'}</button>
        {!feet && <button aria-pressed={legs} onClick={()=>{setClean(false);showLegs(true);showTorso(false);setEditing(false);play(false);}}>Gambe e piedi</button>}
        <button aria-pressed={torso} onClick={()=>{setClean(false);showLegs(false);showTorso(true);setEditing(false);play(false);if (!torso && !positioned) setI(rotationReferenceFrame(row,frames));}}>Rotazione del busto</button>
      </div>
      {(movie || frame.photo) && !editing && <button className="mma-pose-replay" type="button" aria-pressed={!clean}
        onClick={()=>setClean(v=>!v)}>{clean?'Mostra lo scheletro':'Nascondi lo scheletro'}</button>}
      <FrameView clean={clean && !editing && Boolean(movie || frame.photo)} movie={movie} videoRef={videoRef} gap={gap} onVideoEnd={()=>play(false)} onVideoError={()=>{play(false);setMovie(null);setGap(false);msg('Video non leggibile in questo browser. Resta disponibile lo scheletro.');}} feet={(feet || legs) && !torso} torso={torso} referenceFrame={overlay && reading?.state==='clear' ? frames[reading.start] : !torso && reference!==null && reference!==i ? frames[reference] : null} highlight={focus?.index===i && side===focus?.side ? focus.joint : null} frame={frame} side={side} rep={rep} point={point} editing={editing && !torso && !legs} onPick={p=>{setPicked({i,side,joint,point:p});setEditing(false);msg('Posizione indicata. Salva la correzione.');}}/>
      <label>Fotogramma {i+1} di {frames.length} · {frame.t} ms
        <input aria-label="Fotogramma" type="range" min="0" max={frames.length-1} value={i} onChange={e=>jump(Number(e.target.value))}/>
      </label>
      <div className="mma-reference-options"><button disabled={!i} onClick={()=>jump(i-1)}>← Indietro</button>
        <button onClick={()=>{setPositioned(true);if(!playing && i===frames.length-1){setI(0);if(videoRef.current)videoRef.current.currentTime=0;}play(!playing);}}>{playing?'Ferma':'Riproduci ½×'}</button>
        <button disabled={i===frames.length-1} onClick={()=>jump(i+1)}>Avanti →</button></div>
      {!torso && (feet || legs) && <>
        <div className="mma-reference-options"><button aria-pressed={reference!=null} onClick={()=>{setClean(false);play(false);setReference(reference==null?i:null);}}>
          {reference==null?'Fissa questo fotogramma':'Rimuovi confronto · '+(reference+1)}
        </button></div>
        <p>{reference==null?'Fissa una posizione e scorri per confrontarla.':'Le linee tratteggiate mostrano il fotogramma '+(reference+1)+'. '} Gli angoli 2D dipendono dall’inquadratura. Il cerchio più grande indica la punta.</p>
      </>}
      {!torso && !feet && !legs && <div className="mma-reference-options">{[['L','Sinistro'],['R','Destro']].map(([s,label])=><button key={s} aria-pressed={s===side} onClick={()=>setSide(s)}>Braccio {label.toLowerCase()}</button>)}</div>}
      {sampleGap!=null && <p>Intervallo dal fotogramma precedente · {sampleGap} ms{sampleGap>150 ? ' · Campionamento discontinuo in questo tratto.' : ''}</p>}
      {reading && <section className="mma-rotation-panel" aria-label="Lettura della rotazione">
        <h4>Cosa vede il coach sul busto</h4>
        <p>La linea continua unisce le spalle. La linea tratteggiata unisce le anche.</p>
        {reading.state === 'clear' ? <><p>Dal fotogramma {reading.start+1} al {i+1} ({reading.fromMs}–{reading.toMs} ms), la larghezza sullo schermo cambia di <b>{reading.shoulders>0?'+':''}{reading.shoulders}% del busto</b> alle spalle e <b>{reading.hips>0?'+':''}{reading.hips}%</b> alle anche. La camera osserva la proiezione da questa posizione.</p>
          <button aria-pressed={overlay} onClick={()=>{setClean(false);setOverlay(!overlay);}}>Sovrapponi l’inizio del tratto</button>{overlay && <p>Le linee più tenui mostrano il fotogramma {reading.start+1}.</p>}</>
          : <p><b>Confronto sospeso.</b> {reading.text}</p>}
        {!feet && <label>Movimento al fotogramma <select value={movement} onChange={e=>editRotation({movement:e.target.value})}>{Object.entries(ROTATION_MOVEMENTS).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>}
        <details><summary>Aggiungi un dettaglio al feedback</summary>
          <label>Cosa è successo nella ripresa? <select value={cause} onChange={e=>editRotation({cause:e.target.value})}><option value="">Scegli, se lo sai</option>{Object.entries(ROTATION_CAUSES).map(([key,title])=><option key={key} value={key}>{title}</option>)}</select></label>
          <label>Nota per il coach <textarea maxLength={500} value={rotationNote} onChange={e=>editRotation({note:e.target.value})}/></label>
        </details>
        <fieldset className="mma-verdict"><legend>Come leggi questo tratto?</legend>{Object.entries(ROTATION_CHOICES).map(([id,label])=><button key={id} disabled={busy} aria-pressed={selectedRating?.rotation===id} onClick={()=>rateRotation(id)}>{label}</button>)}</fieldset>
        {shownRating && <p>Il tuo riscontro al fotogramma {shownRating.frame+1} · {ROTATION_CHOICES[shownRating.rotation]}. <button onClick={()=>jump(shownRating.frame)}>Rivedi il punto</button><button disabled={busy} onClick={sendRotation}>Invia lettura al coach</button></p>}
        {ratings.length>1 && <div className="mma-reference-options" aria-label="Altri fotogrammi annotati">{ratings.filter(f=>f!==shownRating).map(f=><button key={f.frame} onClick={()=>jump(f.frame)}>Fotogramma {f.frame+1} · {ROTATION_CHOICES[f.rotation]}</button>)}</div>}
      </section>}
      {!torso && !legs && <>{feet ? <p>Le linee collegano anca, ginocchio e caviglia sui due lati. La misura descrive la distanza dei punti nell’immagine. Il carico sui piedi si verifica in palestra.</p> : <><h4>Perché il coach è intervenuto</h4>
      {rep.explanation && <p>{rep.explanation}</p>}
      {rep.marks.map((m,n)=><div key={n}><b>{m.label}</b>{m.peak!=null && m.peak>=0 && m.peak<=frames.at(-1).t && <button onClick={()=>{jump(nearestFrame(frames,m.peak)); if(m.side)setSide(m.side);}}>Vai al picco</button>}
        {m.start!=null && m.end!=null && <p>Finestra del gesto · {Math.max(0,m.start)}–{Math.min(frames.at(-1).t,m.end)} ms</p>}
        {(m.elbow!=null || m.shoulders!=null || m.guard!=null) && <p>{[m.elbow!=null && 'Gomito al picco '+m.elbow+'°',m.shoulders!=null && 'Variazione spalle ≈ '+m.shoulders+'°',m.guard!=null && 'Mano libera alta nel '+Math.round(m.guard*100)+'% dei campioni leggibili'].filter(Boolean).join(' · ')}</p>}
        {m.issues.length ? m.issues.map((issue,k)=>{
          const evidence=evidenceFor(m,issue,frames);
          return <React.Fragment key={k}>
            <p>{issue.text} {issue.measure} {evidence && <button onClick={()=>{setPositioned(true);focusOn(evidence);}}>Mostra il momento</button>}</p>
            <MmaCorrectionGuide stance={guideStance} issue={{key:issue.key}} label={m.label} onInspect={()=>play(false)}/>
          </React.Fragment>;
        }) : <p>Nessuna correzione registrata per questo gesto.</p>}</div>)}
      </>}<h4>Correggi la lettura di questo fotogramma</h4>
      {row.notes?.filter(f=>!f.rotation).map(f=><button key={[f.frame,f.side,f.joint].join('-')} onClick={()=>{showTorso(false);setPositioned(true);restore(f);}}>Nota al fotogramma {f.frame+1} · {f.joint} · {f.note || 'Posizione corretta'}</button>)}
      <fieldset className="mma-verdict"><legend>La lettura di questa ripetizione ti torna?</legend>
        <button aria-pressed={verdict==='confirmed'} onClick={()=>setVerdict('confirmed')}>Confermo</button>
        <button aria-pressed={verdict==='disputed'} onClick={()=>setVerdict('disputed')}>Contesto la lettura</button>
      </fieldset>
      {!feet && <label>Punto da verificare <select value={joint} onChange={e=>setJoint(e.target.value)}>{['Spalla','Gomito','Polso','Movimento non riconosciuto','Altra lettura'].map(x=><option key={x}>{x}</option>)}</select></label>}
      {!feet && ['Spalla','Gomito','Polso'].includes(joint) && <button aria-pressed={editing} onClick={()=>{play(false);setClean(false);setEditing(!editing);}}>{editing?'Tocca la posizione corretta sul fotogramma':'Indica la posizione corretta'}</button>}
      <label>Che cosa è successo? <textarea maxLength={500} value={note} onChange={e=>setNote(e.target.value)} /></label>
      <div className="mma-reference-options"><button disabled={busy || (!note.trim() && !point && !verdict)} onClick={()=>annotate(false)}>Salva nota</button>
        <button disabled={busy || (!note.trim() && !point && !verdict)} onClick={()=>annotate(true)}>Invia feedback al coach</button></div>
      </>}{!legs && <p>L’invio comprende il tuo riscontro e i punti dello scheletro vicini al fotogramma. Se hai attivato il Cloud personale, anche i fotogrammi hanno una copia privata.</p>}
    </> : <p>{frames ? 'Nessun fotogramma disponibile.' : 'Apro i fotogrammi…'}</p>}
    <p role="status">{message}</p>
  </section>;
}
