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
  if (!high.length) return null;
  const rear=best(high,f=>-f.back.ey-f.back.wy);
  if (end.back.ey-rear.back.ey<.16) return null;
  const support=f=>near(f,rear)>=45 && near(f,rear)<=180;
  // Con pochi campioni, il gomito davanti può essere ancora in rientro
  // al picco del diretto. Richiedi comunque due letture del braccio
  // dietro e, in quella anticipata, polso e gomito nettamente alti.
  if (!high.some(support) && !rows.some(f=>f.t>lastPair && f.t<rear.t && support(f) &&
      f.back?.ey<-.10 && f.back.wy<-.18 && f.back.wx-f.back.ex>.18 &&
      f.front.ey>.20 && f.front.wx>.20 && f.width>.32)) return null;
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
  return events(rows,lead,aspect,load,hook,rear,jab);
}

function events(rows,lead,aspect,load,hook,rear,jab,origin) {
  const split=jab?(jab.t+rear.t)/2:rear.t-190;
  const crossStart=rows.find(f=>f.t>=split);
  const strikes=[];
  if (jab) {
    const start=origin ?? rows.filter(f=>f.t<jab.t && jab.t-f.t<=400 && f.front.ey>jab.front.ey+.14).at(-1);
    if (start) strikes.push(event(rows.filter(f=>f.t>=start.t && f.t<=crossStart.t),'lead',jab,lead,aspect,'straight'));
  }
  // Il punto più largo può precedere il calo della guardia. Includi il
  // passaggio basso prima della risalita, senza spostare il picco del 2.
  const dip=best(rows.filter(f=>f.t>load.t && f.t<=rear.t+360 && f.t<hook.t-90 &&
    f.front.wy>.25 && f.front.ey>.30),f=>f.front.wy);
  const splitAt=dip?.t ?? load.t;
  const cross=event(rows.filter(f=>f.t>=crossStart.t && f.t<=splitAt),'rear',rear,lead,aspect,'straight');
  const cover=rows.filter(f=>f.t>=rear.t-60 && f.t<=Math.min(splitAt, rear.t+360));
  guardOnCross(cross,cover);
  const swing=event(rows.filter(f=>f.t>=splitAt),'lead',hook,lead,aspect,'hook');
  // Un polso nettamente esterno alla spalla prima dell'arco merita una
  // verifica visiva. È una proiezione, perciò l'avviso non sottrae punti.
  if (load.front.wx-load.width/2>.23 && load.front.wy>0) swing.checkLoadAt=load.t;
  strikes.push(cross,swing);
  return strikes;
}

// In una vista frontale il gomito può restare dalla sua parte del busto.
// Dopo due diretti già osservati cerca una spazzata alta, distinta dalla
// risalita verticale del polso. Tutte le distanze sono relative al busto.
function compactHook(rows,lead,aspect,pair) {
  const end=rows.at(-1), a=end.front;
  if (!pair || end.t-pair[1].peakT>1450 || a.ey<.20 || end.width<.42 || !end.back) return null;
  // Il quarto colpo può già partire mentre il gancio rientra. Fermati
  // prima che il braccio dietro raggiunga a sua volta la linea centrale.
  if (end.back.ey<=.15 && !(end.back.ey>0 && end.back.wx<-end.width/4)) return null;
  const first=rows.find(f=>f.t===pair[0].start);
  if (!first) return null;
  const rear=rows.find(f=>f.t===pair[1].peakT);
  const jab=rows.find(f=>f.t===pair[0].peakT);
  const after=rows.filter(f=>f.t>rear.t);
  if (after.some((f,i)=>!f.back || f.t-(after[i-1]??rear).t>150)) return null;
  const pass=after.filter(f=>f.t-rear.t>=220 && f.t-rear.t<=1050 && end.t-f.t<=520 &&
    f.front.wx<-.16 && f.front.wy<0 && f.front.ey<.16 && f.front.ex-f.front.wx>.24 &&
    Math.abs(f.front.ey-f.front.wy)<.22 && f.back.ey>.20 && f.width>.18);
  const hook=best(pass,f=>-f.front.wx);
  // Se il gomito ha già superato il centro, lascia concludere la
  // lettura classica. Le spalle possono finire di girare dopo il polso.
  if (!hook || hook.front.ex<-.05 || !pass.some(f=>near(f,hook)>=50 && near(f,hook)<=160) ||
      a.wx-hook.front.wx<.32 || a.ex-hook.front.ex<.20) return null;
  const turn=best(pass.filter(f=>near(f,hook)<=140),f=>-f.width);
  if (end.width-turn.width<.07) return null;
  // Il gomito è già alto quando il polso è ancora all'esterno. In seguito
  // entrambi avanzano verso il centro e le spalle ruotano nell'immagine.
  const wide=best(after.filter(f=>hook.t-f.t>=80 && hook.t-f.t<=400 &&
    f.front.ey<.15 && f.front.wy<.08 && f.front.wx>.14 && f.front.ex>.45 &&
    f.front.ex-f.front.wx>.13 && f.back.ey>.18),f=>f.front.ex+f.front.wx);
  if (!wide || wide.width-turn.width<.10 || wide.front.ex-hook.front.ex<.28 ||
      wide.front.wx-hook.front.wx<.47) return null;
  if (!after.some(f=>f.t>wide.t && f.t<hook.t && f.front.ey<.16 && f.front.wy<0 &&
      f.front.wx<wide.front.wx-.09 && f.front.wx>hook.front.wx+.08 &&
      f.front.ex>hook.front.ex+.10)) return null;
  // La discesa della mano è un difetto da segnalare, non un requisito.
  // Se parte già alta, verifica la guardia su due campioni distinti.
  const ready=after.filter(f=>f.t<wide.t && wide.t-f.t<=350 && f.front.ey>.34 &&
    f.front.ey-wide.front.ey>.22 && f.front.wx>.10);
  const high=ready.filter(f=>f.front.wy<0 && f.front.ex-f.front.wx>.10);
  const load=best(ready.filter(f=>f.front.wx>.18 && f.front.wy>.12 &&
    f.front.wy-hook.front.wy>.25),f=>f.front.wx) ??
    (high.length>1 && near(high[0],high.at(-1))>=50 ? high.at(-1) : null);
  if (!load) return null;
  const sequence=events(rows,lead,aspect,load,hook,rear,jab,first);
  sequence.at(-1).projection='compact';
  return sequence;
}

// Due viste nelle quali il rientro classico non delimita bene il gancio.
// Quando il busto gira di profilo i due gomiti possono sovrapporsi DOPO
// l'arco. Usiamo soltanto la traiettoria continua fino all'attraversamento.
// Non ricostruiamo il rientro e non usiamo il nome della combo richiesta.
function crossing(rows,lead,aspect) {
  const end=rows.at(-1), a=end.front;
  const profile=Math.abs(end.width)<.14 && a.ex<-.30 && a.wx<-.45 &&
    a.ey<.18 && a.wy<-.08 && Math.hypot(a.ex-a.wx,a.ey-a.wy)>.16;
  let hook=end, approach;
  if (profile) {
    // Serve almeno un altro punto alto in moto nella stessa direzione,
    // prima che le spalle si sovrappongano. Un salto di lato non basta.
    approach=rows.find(f=>near(f,end)>=45 && near(f,end)<=160 &&
      f.width>.16 && f.width<.5 && f.front.ex<.16 && f.front.wx<-.04 &&
      f.front.ex-a.ex>.15 && f.front.wx-a.wx>.10 && elevated(f.front));
    if (!approach) return null;
  } else {
    // Il pugno attraversa la linea delle spalle con gomito un po' più
    // basso. Richiedi più campioni, poi un ritorno di mano e gomito.
    if (end.width<.38 || a.ey<.34) return null;
    const pass=rows.filter(f=>near(end,f)<=700 && f.width>.2 && f.front.ey<.31 &&
      f.front.wy<=0 && f.front.ey-f.front.wy<.38 && f.front.ex<0 &&
      f.front.wx<-.35 && f.front.ex-f.front.wx>.22);
    if (pass.length<3 || near(pass[0],pass.at(-1))<120) return null;
    approach=pass[0];
    hook=best(pass,f=>-f.front.wx);
    if (a.wx-hook.front.wx<.23 || a.ex-hook.front.ex<.22 || end.width-hook.width<.1) return null;
  }
  const load=best(rows.filter(f=>f.t<approach.t && hook.t-f.t>=90 && hook.t-f.t<=520 &&
    f.width>.4 && f.front.ey>.24 && f.front.ex>.16 && f.front.wx>.12),
    f=>f.front.ex+f.front.wx);
  if (!load || load.front.ex-hook.front.ex<.55 || load.front.wx-hook.front.wx<.72 ||
      load.front.wy-hook.front.wy<.18 || load.width-hook.width<.15) return null;
  // Due braccia distinte prima della rotazione. Il polso dietro può
  // restare sopra il gomito nella proiezione obliqua.
  const highs=rows.filter(f=>f.t<=load.t && load.t-f.t<=700 && f.back && elevated(f.back) &&
    f.front.ey>.25 && f.back.wx>f.back.ex+.07 && f.width>.3);
  const rear=best(highs,f=>-f.back.ey-f.back.wy);
  if (!rear || !highs.some(f=>near(f,rear)>=45 && near(f,rear)<=165) ||
      hook.t-rear.t<180 || hook.t-rear.t>950) return null;
  const before=rows.filter(f=>f.t<rear.t && rear.t-f.t<=760);
  const jab=frontPeak(before,rear);
  if (!jab || !before.some(f=>near(f,jab)>=45 && near(f,jab)<=165 && f.back?.ey>.24 &&
      f.front.wx<.15 && elevated(f.front)) || jab.back.ey-rear.back.ey<.22 ||
      rear.front.ey-jab.front.ey<.25 || rear.front.wx-jab.front.wx<.15 ||
      jab.back.wy-rear.back.wy<.15) return null;
  const first=rows.filter(f=>f.t<jab.t && jab.t-f.t<=430 && f.front.ey-jab.front.ey>.18 &&
    f.front.wx-jab.front.wx>.08).at(-1);
  if (!first || rows.some((f,i)=>f.t>=first.t &&
      ((f.t<=hook.t && !f.back) || (f.t>first.t && near(f,rows[i-1])>165)))) return null;
  const sequence=events(rows,lead,aspect,load,hook,rear,jab,first);
  sequence.at(-1).projection=profile?'profile':'shoulder';
  return sequence;
}

// Di profilo lo stesso braccio può riapparire con l'etichetta opposta.
// Il motore del polso chiude più tardi un gesto già al picco nei primi
// campioni. Verifichiamo la coincidenza di polso e gomito nell'immagine.
export function sameProfilePass(frames,hook,g,aspect) {
  if (hook?.projection!=='profile' || g.kind!=='strike' || g.move ||
      !['return','long'].includes(g.reason) || g.peakT<=hook.end ||
      g.peakT-hook.end>420 || g.peakT-g.start>320 || g.end-g.peakT<400) return false;
  const first=frames.find(f=>f.t===hook.peakT);
  const last=frames.find(f=>f.t===g.peakT);
  if (!first || !last) return false;
  const ref=sample(first,aspect,hook.S,1), peak=sample(last,aspect,g.S,1);
  if (!ref || !peak || Math.abs(peak.width)>.24) return false;
  const a=ref.front, b=peak.front;
  if (Math.hypot(a.wx-b.wx,a.wy-b.wy)>.23 ||
      Math.hypot(a.ex-b.ex,a.ey-b.ey)>.26) return false;
  for (const f of frames) {
    if (f.t<=hook.end || f.t>=g.peakT) continue;
    const r=sample(f,aspect,hook.S,1);
    // Se le spalle si separano o entrambe le mani si allontanano dal
    // picco, potrebbe essere una nuova partenza.
    if (r && (Math.abs(r.width)>.32 || (r.back &&
        [r.front,r.back].every(arm=>Math.hypot(arm.wx-a.wx,arm.wy-a.wy)>.35)))) return false;
  }
  return true;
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
  let rows=[], last=-Infinity, lastPair=-Infinity, confirmed=null;
  return {
    reset(){rows=[];last=-Infinity;lastPair=-Infinity;confirmed=null;},
    pair(aspect) {
      if (rows.length<6 || rows.at(-1).t<=lastPair) return null;
      const pair=resolvePair(rows,lead,aspect,lastPair);
      if (pair) {lastPair=rows.at(-1).t;confirmed=pair;}
      return pair;
    },
    push(frame,aspect,order){
      const f=sample(frame,aspect,lead,order*(lead==='L'?1:-1));
      if (!f || f.t<=last) {rows=[];confirmed=null;return null;}
      if (rows.length && (f.t-rows.at(-1).t>225 || f.t<=rows.at(-1).t)) {rows=[];confirmed=null;}
      rows.push(f);
      while(rows.length>150 || f.t-rows[0].t>2700) rows.shift();
      if (rows.length<7) return null;
      const result=resolve(rows,lead,aspect) || crossing(rows,lead,aspect) || compactHook(rows,lead,aspect,confirmed);
      if (result) {rows=[];last=f.t;confirmed=null;}
      return result;
    },
  };
}
