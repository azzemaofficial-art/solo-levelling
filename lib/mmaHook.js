// Seconda lettura per la ripresa frontale. Un diretto seguito da un gancio
// può tenere il polso anteriore lontano dalla guardia per l'intera sequenza.
// Cerca i picchi dei gomiti e l'attraversamento del braccio. Non usa la
// sequenza richiesta, né la profondità stimata dalla camera.
import { punchMetrics } from './mmaMetrics.js';

function sample(frame, aspect, lead, direction) {
  const { points:p, t }=frame;
  const first=lead==='L'?11:12;
  const clear=i=>p?.[i]?.visibility>=.65 && p[i].x>0 && p[i].x<1 && p[i].y>0 && p[i].y<1;
  if (![11,12,23,24,first+2,first+4].every(clear)) return null;
  const cx=(p[11].x+p[12].x)/2, cy=(p[11].y+p[12].y)/2;
  const T=Math.hypot((cx-(p[23].x+p[24].x)/2)*aspect,cy-(p[23].y+p[24].y)/2);
  if (!(T>.04)) return null;
  const x=i=>(p[i].x-cx)*aspect*direction/T, y=i=>(p[i].y-cy)/T;
  const arm=i=>({ex:x(i+2),ey:y(i+2),wx:x(i+4),wy:y(i+4)});
  const rear=23-first;
  return {t,p,T,width:x(first)*2,front:arm(first),back:clear(rear+2)&&clear(rear+4)?arm(rear):null};
}

const best=(rows,score)=>rows.reduce((a,b)=>!a || score(b)>score(a)?b:a,null);
const elevated=a=>a.ey<.19 && a.wy<-.045;
const near=(a,b)=>Math.abs(a.t-b.t);
function event(rows,side,peak,lead,aspect,kind) {
  const front=side==='lead', S=front?lead:lead==='L'?'R':'L';
  const start=rows[0].t, end=rows.at(-1).t;
  const metrics=punchMetrics(rows,S,aspect,{T:peak.T,leadS:lead,peakT:peak.t});
  // Le finestre separate sono utili per ordine e replay. Non attestano un
  // ritorno completo, non alimentano record di velocità o esempi personali.
  return {limb:'arm',S,side,kind,start,end,peakT:peak.t,dur:end-start,reason:'arc',
    elbowAngle:metrics?.elbowAngle??null,profileVerified:false};
}

// Di fronte, un jab può fermarsi prima della linea mediana dell'immagine.
// In quel caso servono due letture alte consecutive e uno spostamento
// dalla posizione iniziale, con l'altro gomito ancora raccolto.
function frontPeak(before,rear) {
  const atPeak=f=>rear.t-f.t>=140 && elevated(f.front) &&
    f.back?.ey>.25 && f.front.ex-f.front.wx>.16;
  const supported=(f,i)=>atPeak(f) && f.front.wx<.12 &&
    [before[i-1],before[i+1]].some(g=>g && near(f,g)<=160 && atPeak(g) && g.front.wx<.18) &&
    before.some(g=>f.t>g.t && f.t-g.t<=420 && g.front.ey-f.front.ey>.22 &&
      g.front.wx-f.front.wx>.08 && g.front.wy-f.front.wy>.12);
  return best(before.filter((f,i)=>atPeak(f) && (f.front.wx<-.09 || supported(f,i))),
    f=>-f.front.ey-f.front.wy);
}

function guardOnCross(cross,cover) {
  const low=cover.filter(f=>f.front.wy>.18 && f.front.ey>.28);
  if (low.length>=2 && near(low[0],low.at(-1))>=60) {
    cross.guardDip={count:low.length,at:best(low,f=>f.front.wy).t};
  } else if (cover.length>=2 && near(cover[0],cover.at(-1))>=60 && cover.every(f=>f.front.wy<0)) {
    cross.guardRatio=1;
  }
}

// Seconda lettura dei diretti quando i polsi si sovrappongono alla guardia.
// Richiede due picchi separati, alternati e seguiti da rientro visibile.
function resolvePair(rows,lead,aspect,lastPair) {
  const end=rows.at(-1);
  if (!end.back || end.back.ey<.20 || end.width<.32) return null;
  const high=rows.filter(f=>f.t>lastPair && end.t-f.t<=480 && f.back && elevated(f.back) &&
    f.front.ey>.24 && f.back.wx-f.back.ex>.10 && f.width>.24);
  if (high.length<2) return null;
  const rear=best(high,f=>-f.back.ey-f.back.wy);
  if (end.back.ey-rear.back.ey<.16 || !high.some(f=>near(f,rear)>=45 && near(f,rear)<=180)) return null;
  const before=rows.filter(f=>f.t>lastPair && f.t<rear.t && rear.t-f.t<=760);
  const jab=frontPeak(before,rear);
  if (!jab || rear.t-jab.t<160 || rear.front.ey-jab.front.ey<.20 ||
    jab.back.ey-rear.back.ey<.20 || rear.front.wx-jab.front.wx<.12 ||
    (rear.back.wx-jab.back.wx<.10 && jab.back.wy-rear.back.wy<.14)) return null;
  if (!before.some(f=>f.back?.ey>.22 && elevated(f.front) && f.front.wx<.18 &&
    f.front.ex-f.front.wx>.12 && near(f,jab)>=45 && near(f,jab)<=180)) return null;
  const start=before.filter(f=>f.t<jab.t && jab.t-f.t<=420 && f.front.ey-jab.front.ey>.20 &&
    f.front.wx-jab.front.wx>.08 && f.front.wy-jab.front.wy>.08).at(-1);
  if (!start) return null;
  const window=rows.filter(f=>f.t>=start.t);
  if (window.some(f=>!f.back)) return null;
  const split=window.findIndex(f=>f.t>=(jab.t+rear.t)/2);
  const one=event(window.slice(0,split+1),'lead',jab,lead,aspect,'straight');
  const two=event(window.slice(split),'rear',rear,lead,aspect,'straight');
  guardOnCross(two,window.filter(f=>f.t>=rear.t-60 && f.t<=rear.t+240));
  return [one,two];
}

function resolve(rows,lead,aspect) {
  const end=rows.at(-1);
  // Due campioni leggibili sul passaggio davanti al corpo, poi un rientro
  // osservato. La sola mano che scende o cambia guardia non basta.
  if (end.front.ey<.26 || end.width<.32) return null;
  const arc=rows.filter(f=>near(f,end)<=920 && f.front.ey<.24 && f.front.wy<-.045 &&
    f.front.wx<-.26 && f.front.ex<.055 && f.front.ex-f.front.wx>.10 && f.width>.03);
  if (arc.length<2 || near(end,arc.at(-1))>620) return null;
  const hook=best(arc,f=>-f.front.wx-f.front.ex*.4);
  if (end.front.wx-hook.front.wx<.16) return null;
  // Se il rientro è lento, anche spalle e gomito devono essere tornati
  // verso la posizione iniziale. Non basta aver abbassato il polso.
  if (near(end,arc.at(-1))>330 &&
      (end.width-hook.width<.12 || end.front.ex-hook.front.ex<.18)) return null;
  // Caricamento e rotazione in proiezione: sia il gomito sia il polso
  // attraversano il busto. Nessuna conversione dell'ampiezza in gradi.
  const load=best(rows.filter(f=>hook.t-f.t>=80 && hook.t-f.t<=600 &&
    f.front.ey>.20 && f.front.wx>.12 && f.width>.4),f=>f.front.wx+f.front.ex-near(hook,f)*.0001);
  if (!load || load.front.ex-hook.front.ex<.32 || load.front.wx-hook.front.wx<.5 ||
      load.width-hook.width<.10) return null;
  const rear=best(rows.filter(f=>f.t<=load.t && load.t-f.t<=380 &&
    f.back && elevated(f.back) && f.front.ey>.24 && f.back.wx>f.back.ex+.10),
    f=>-f.back.ey-f.back.wy);
  // Escludi dal conteggio il jab che può aver preceduto il caricamento.
  const after=arc.filter(f=>f.t>load.t);
  if (!after.some(f=>elevated(f.front) && after.some(g=>near(f,g)>=50 && near(f,g)<=200))) return null;
  if (!rear || hook.t-rear.t<160 || hook.t-rear.t>850) return null;
  const before=rows.filter(f=>f.t<rear.t && rear.t-f.t<=600);
  if (!before.some(f=>f.back?.ey>rear.back.ey+.18 &&
      (f.back.wy>rear.back.wy+.09 || rear.back.wx-f.back.wx>.10))) return null;
  const jab=frontPeak(before,rear);
  const split=jab?(jab.t+rear.t)/2:rear.t-190;
  const crossStart=rows.find(f=>f.t>=split);
  const strikes=[];
  if (jab) {
    const start=rows.filter(f=>f.t<jab.t && jab.t-f.t<=400 && f.front.ey>jab.front.ey+.14).at(-1);
    if (start) strikes.push(event(rows.filter(f=>f.t>=start.t && f.t<=crossStart.t),'lead',jab,lead,aspect,'straight'));
  }
  const cross=event(rows.filter(f=>f.t>=crossStart.t && f.t<=load.t),'rear',rear,lead,aspect,'straight');
  const cover=rows.filter(f=>f.t>=rear.t-60 && f.t<=Math.min(load.t, rear.t+240));
  guardOnCross(cross,cover);
  const swing=event(rows.filter(f=>f.t>=load.t),'lead',hook,lead,aspect,'hook');
  // Un polso nettamente esterno alla spalla prima dell'arco merita una
  // verifica visiva. È una proiezione, perciò l'avviso non sottrae punti.
  if (load.front.wx-load.width/2>.23 && load.front.wy>0) swing.checkLoadAt=load.t;
  strikes.push(cross,swing);
  return strikes;
}

// Dopo un arco la posizione di riposo può essere più bassa della
// calibrazione. Verifica mano e gomito in più immagini attorno al picco.
export function loweredAfterHook(frames,ev,aspect) {
  if (ev.peakVec[1]<=.85*ev.reach || ev.metrics?.ext>.7) return false;
  const rows=frames.filter(f=>Math.abs(f.t-ev.peakT)<=115)
    .map(f=>sample(f,aspect,ev.S,1));
  return rows.length>=2 && rows.every(f=>f && f.front.ey>.30 && f.front.wy>.06);
}

export function createHookTracker(lead) {
  let rows=[], last=-Infinity, lastPair=-Infinity;
  return {
    reset(){rows=[];last=-Infinity;lastPair=-Infinity;},
    pair(aspect) {
      if (rows.length<6 || rows.at(-1).t<=lastPair) return null;
      const pair=resolvePair(rows,lead,aspect,lastPair);
      if (pair) lastPair=rows.at(-1).t;
      return pair;
    },
    push(frame,aspect,order){
      const f=sample(frame,aspect,lead,order*(lead==='L'?1:-1));
      if (!f || f.t<=last) {rows=[];return null;}
      if (rows.length && (f.t-rows.at(-1).t>225 || f.t<=rows.at(-1).t)) rows=[];
      rows.push(f);
      while(rows.length>150 || f.t-rows[0].t>2700) rows.shift();
      if (rows.length<7) return null;
      const result=resolve(rows,lead,aspect);
      if (result) {rows=[];last=f.t;}
      return result;
    },
  };
}
