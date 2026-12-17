import { pointStatus } from './mmaFraming.js';

const median=values=>{
  const list=[...values].sort((a,b)=>a-b);
  return (list[Math.floor(list.length/2)]+list[Math.ceil(list.length/2)-1])/2;
};
const distance=([x,y],[a,b])=>Math.hypot(x-a,y-b);
const relative=([x,y],[a,b])=>[x-a,y-b];
const center=rows=>[0,1].map(i=>median(rows.map(r=>r[i])));

// Descrive soltanto lo spostamento visibile sullo schermo. Le stime di
// profondità e rotazione hanno controlli indipendenti in mmaBodyTurn.
export function observedChain(move,frames,aspect,stance) {
  const {gesture:g,expected:e,status,id}=move;
  if (!e || !g || status!=='ok' || g.unsure || ['gap','again'].includes(g.reason) ||
    ![g.start,g.peakT,g.end,aspect].every(Number.isFinite) || aspect<=0 ||
    g.peakT-g.start<100 || g.end<g.peakT || (e.side && g.side!==e.side) || e.kind==='guided') return null;
  const lead=stance==='southpaw'?1:0;
  const active=e.side==='rear'?1-lead:lead;
  const leg=['kick','teep','knee','check'].includes(e.kind);
  const pivot=leg?1-active:active;
  const punch=['straight','hook','uppercut','elbow'].includes(e.kind);
  const rows=frames.filter(f=>f.t>=g.start-90 && f.t<=g.end).map(f=>{
    const point=i=>{
      const p=f.points?.[i];
      return pointStatus(p)==='clear' ? [p.x*aspect,p.y] : null;
    };
    const core=[11,12,23,24].map(point);
    if (!core.every(Boolean)) return {t:f.t};
    const shoulders=center(core.slice(0,2)),pelvis=center(core.slice(2));
    const size=distance(shoulders,pelvis);
    const heel=point(29+pivot),toe=point(31+pivot),w=point(15+active);
    const foot=heel && toe && point(27+pivot) && distance(heel,toe)>=size*.12;
    return {t:f.t,size,pelvis,heel:foot?heel:null,toe:foot?toe:null,
      wrist:w && point(13+active) && relative(w,point(11+active))};
  });
  const result={foot:null,hand:null,drop:null,side:pivot?'destro':'sinistro',arm:active?'destro':'sinistro'};
  const before=rows.filter(s=>s.t<=g.start+45).slice(-3);
  const at=rows.filter(s=>s.t>g.start+45 && Math.abs(s.t-g.peakT)<=75);
  const end=rows.filter(s=>s.t>=g.peakT+80 && s.t>=g.end-110);
  if(before.length<2 || at.length<2 || !at.some(s=>Math.abs(s.t-g.peakT)<=45))return null;
  const size=median(before.map(s=>s.size));
  if(!(size>=.05))return null;
  const readable=(key,until)=>{
    const segment=rows.filter(s=>s.t<=until);
    return segment.every((s,i)=>{
      const prev=segment[i-1];
      if (!s[key] || !s.size || Math.abs(s.size/size-1)>.2) return false;
      if (!prev) return true;
      return s.t>prev.t && s.t-prev.t<=120 && distance(s[key],prev[key])<size*(key==='wrist' ? .95 : .36);
    });
  };
  const measure=(key,part)=>center(part.map(s=>s[key]));
  const peak=at.at(-1).t;
  if (readable('pelvis',peak)) {
    const dy=(measure('pelvis',at)[1]-measure('pelvis',before)[1])/size;
    result.drop=Math.round(dy*100);
  }
  if ((leg || punch) && readable('heel',peak) && readable('toe',peak)) {
    const d=k=>distance(measure(k,before),measure(k,at))/size;
    const heel=d('heel'), toe=d('toe');
    const stable=[before,at].every(group=>['heel','toe'].every(key=>
      group.every(s=>distance(s[key],measure(key,group))<size*.06)));
    if (stable && heel>=.09 && toe<=.045 && heel>2.5*toe) result.foot='heel';
    else if (stable && heel>=.13 && toe>=.13) result.foot='travel';
    else result.foot='uncertain';
  }
  if (punch && end.length>=2 && readable('wrist',end.at(-1).t) && g.reason==='return') {
    const start=measure('wrist',before), reach=distance(start,measure('wrist',at))/size;
    const last=end.map(s=>distance(start,s.wrist)/size);
    if (reach>.3 && last.every(d=>d<.16)) result.hand='back';
    else if (reach>.38 && last.every(d=>d>.31 && d>reach*.55)) result.hand='check';
  }
  if (!punch && !leg && result.drop==null) return null;
  return {...result,id,punch,leg};
}

export function chainNotes(r) {
  if (!r) return [];
  const notes=[];
  if (r.punch || r.leg) {
    const cue=r.foot==='heel'?'il tallone si sposta più della punta.' :
      r.foot==='travel'?'punta e tallone si spostano. Controlla se stai facendo un passo.' :
      r.foot==='uncertain'?'perno non distinguibile in questa vista.':'servono più immagini nitide di punta e tallone.';
    notes.push('Piede '+r.side+', '+cue);
  }
  if (Math.abs(r.drop)>=9) notes.push('Il bacino '+(r.drop>0?'scende':'sale')+' nell’immagine.');
  if (r.hand==='back') notes.push('Il polso '+r.arm+' torna vicino alla posizione di partenza rispetto alla spalla.');
  if (r.hand==='check') notes.push('Rivedi il richiamo del polso '+r.arm+'. Rimane lontano dalla posizione iniziale, controlla il passaggio al gesto successivo.');
  return notes;
}

// MediaPipe indica destra e sinistra anatomiche anche nella vista selfie.
export function issueJoint(issue,expected,stance) {
  const lead=stance==='southpaw'?1:0;
  const side=expected.side==='rear'?1-lead:lead;
  if (issue.key==='guard' || issue.key==='kickGuard') return 15+(1-side);
  if (issue.key==='elbow' || issue.key==='extend') return 13+side;
  if (issue.key==='rotate') return 11+side;
  if (issue.key==='lean' || issue.key==='level') return 23+side;
  if (expected.kind==='elbow') return 13+side;
  if (['kick','teep','knee','check'].includes(expected.kind)) return 27+side;
  return 15+side;
}
