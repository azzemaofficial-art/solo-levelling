// Confronta la posa all'inizio del gesto con quella vicina al suo picco.
// Le coordinate world sono stime del modello, non una seconda telecamera.
// Nessuna promozione o penalità dipende da queste letture sperimentali.
import { pointStatus } from './mmaFraming.js';

const delta = (a,b) => (b-a+540)%360-180;
const median = xs => {
  const values = [...xs].sort((a,b)=>a-b);
  const mid = Math.floor(values.length/2);
  return values.length%2 ? values[mid] : (values[mid-1]+values[mid])/2;
};
const axes = {
  shoulders:[11,12], hips:[23,24], left:[29,31], right:[30,32],
};
const xyz = p => p && [p.x,p.y,p.z].every(Number.isFinite) &&
  (p.visibility==null || (Number.isFinite(p.visibility) && p.visibility>=.65));
const missing = reason => ({ degrees:null, reason });

// Una scarpa ben visibile può comunque mancare di un riferimento del
// busto o di profondità. Mostra il dato mancante più frequente nel gesto.
function visibilityIssue(ids,points,world) {
  for (const id of ids) {
    const state=pointStatus(points?.[id]);
    if (state!=='clear') {
      const part=id>=31?'punta':id>=29?'tallone':id>=27?'caviglia':'busto';
      return {reason:'visibilità',part,state};
    }
  }
  if (!ids.every(id=>xyz(world?.[id]))) return {reason:'visibilità',part:'profondità',state:'missing'};
  return null;
}

function failedReading(samples) {
  const counts=new Map();
  for (const s of samples) {
    if (!s.reason) continue;
    const key=[s.reason,s.part,s.state].join('/');
    const item=counts.get(key) || {reading:s,count:0};
    item.count++;
    counts.set(key,item);
  }
  const [most]=[...counts.values()].sort((a,b)=>b.count-a.count);
  return most ? {degrees:null,...most.reading} : missing('campioni');
}

function sample({points,world,t},aspect,[a,b]) {
  const foot = a>=29;
  const ids = foot ? [a,b,a-2,11,12,23,24] : [11,12,23,24];
  const issue=visibilityIssue(ids,points,world);
  if (issue) return issue;
  const span = (p,k) => (p[11][k]+p[12][k]-p[23][k]-p[24][k])/2;
  const size=Math.hypot(span(points,'x')*aspect,span(points,'y'));
  const torso=Math.hypot(span(world,'x'),span(world,'y'),span(world,'z'));
  if (size<.05 || torso<.2 || torso>.85) return {reason:'scala'};
  const x=world[b].x-world[a].x, z=world[b].z-world[a].z, y=world[b].y-world[a].y;
  const width=Math.hypot(x,z);
  const projected=(points[b].x-points[a].x)*aspect/size;
  if (width/torso < (foot ? .15 : .21) || width/torso > (foot ? .8 : 1.35)) return {reason:'scala'};
  if (Math.abs(projected)<.075) return {reason:'profilo'};
  if (Math.abs(y)>width*.65) return {reason:'inclinazione'};
  if (x*projected<=0) return {reason:'asse'};
  return {t, angle:Math.atan2(z,x)*180/Math.PI, width, projected, x:x/torso, size};
}

function measure(frames,aspect,pair,start,peak,window) {
  const samples=frames.map(f=>sample(f,aspect,pair));
  const ok=samples.filter(s=>!s.reason);
  const before=ok.filter(f=>f.t<=start+35).slice(-4);
  const around=ok.filter(f=>f.t>start+35 && Math.abs(f.t-peak)<=window);
  if (!ok.length || ok.length < samples.length*.75) return failedReading(samples);
  // Anche con una cadenza bassa ci vogliono tre punti per fase e un
  // fotogramma reale entro 55 ms dal picco. Nessun punto ricostruito.
  if (before.length<3 || around.length<3 || Math.abs(before.at(-1).t-start)>100 ||
      !around.some(f=>Math.abs(f.t-peak)<=55) || median(around.map(f=>f.t))-median(before.map(f=>f.t))<100) return missing('campioni');
  const startAngle=before[0].angle;
  const reference=median(before.map(s=>delta(startAngle,s.angle)));
  const tips=around.map(s=>delta(startAngle,s.angle));
  const tip=median(tips), turn=tip-reference;
  const width=median(ok.map(s=>s.width)), size=median(ok.map(s=>s.size));
  for (let i=0;i<ok.length;i++) {
    const s=ok[i], prev=ok[i-1];
    if (Math.abs(s.width/width-1)>.25 || Math.abs(s.size/size-1)>.22) return missing('scala');
    if (!prev) continue;
    if (s.t<=prev.t || s.t-prev.t>150) return missing('salto');
    if (Math.abs(delta(prev.angle,s.angle))>45 || Math.sign(s.projected)!==Math.sign(prev.projected)) return missing('asse');
  }
  const ratio = key => median(around.map(s=>s[key]))/median(before.map(s=>s[key]));
  // Avvicinamento e allontanamento hanno lo stesso limite relativo.
  const scale=ratio('size'), span=ratio('width');
  if (Math.max(scale,1/scale)>1.20 || Math.max(span,1/span)>1.25) return missing('scala');
  if (before.some(f=>Math.abs(delta(startAngle,f.angle)-reference)>10)
      || median(tips.map(a=>Math.abs(a-tip)))>12 || Math.abs(turn)>115) return missing('instabile');
  const change = key => median(around.map(s=>s[key]))-median(before.map(s=>s[key]));
  const observed=change('projected'), inferred=change('x');
  // Una variazione di z da sola non è prova di rotazione. Serve riscontro
  // nello spostamento orizzontale relativo dei due punti, normalizzato al busto.
  // Se una delle due variazioni è meno della metà dell'altra, il
  // solo segno concorde non basta per confermare il gesto.
  const tolerance=Math.min(.14,.5*Math.max(Math.abs(inferred),Math.abs(observed)));
  // Con poche immagini una variazione piccola può essere solo tremolio.
  // Chiedi uno spostamento maggiore (5,5% del busto invece del 4%).
  const minimum=around.length<5 || before.length<4 ? .055 : .04;
  if (Math.abs(turn)<8 || Math.abs(observed)<minimum || observed*inferred<=0 ||
      Math.abs(inferred-observed)>tolerance) return missing('non confermata');
  return {degrees:Math.round(Math.abs(turn)/5)*5, direction:Math.sign(turn)};
}

export function reviewTurns(frames,gesture,aspect) {
  const {start,peakT,end,reason}=gesture||{};
  if (![start,peakT,end,aspect].every(Number.isFinite) || !(aspect>0) ||
      peakT<=start || peakT>end || reason==='gap' || gesture.unsure) return null;
  const nearby=frames.filter(f=>f.t>=start-300 && f.t<=Math.min(end,peakT+150));
  const dt=nearby.length>1 ? median(nearby.slice(1).map((f,i)=>f.t-nearby[i].t)) : 0;
  // A 10–12 fps la finestra fissa di ±100 ms spesso contiene solo due
  // campioni. Allargala in base ai tempi originali, fino a ±150 ms.
  const window=Math.min(150,Math.max(100,dt*1.55));
  const lead=Math.min(300,Math.max(230,dt*2.85));
  const segment=nearby.filter(f=>f.t>=start-lead && f.t<=peakT+window);
  const result={};
  for (const [name,pair] of Object.entries(axes)) result[name]=measure(segment,aspect,pair,start,peakT,window);
  return result;
}

export function turnIssueLabel({part,state}) {
  if (!part) return '';
  if (part==='profondità') return 'Profondità incerta';
  const label=part[0].toUpperCase()+part.slice(1);
  if (state==='outside') return label+' fuori quadro';
  if (state==='missing') return label+' senza dati';
  return label+' poco visibile';
}

export function footTurnHint({left,right}) {
  const feet=[left,right].filter(f=>f && ['tallone','punta','caviglia'].includes(f.part));
  if (!feet.length) return '';
  if (feet.some(f=>f.state==='outside')) return 'Lascia spazio sotto le scarpe e ai lati.';
  if (feet.every(f=>f.state==='missing')) return 'Mancano punti dei piedi in questa registrazione.';
  return 'Sposta la camera un po’ di lato per distinguere tallone e punta.';
}

export function turnSummary(turns) {
  if (!turns) return '';
  const {shoulders,hips,left,right}=turns;
  if (hips.degrees && shoulders.degrees)
    return hips.direction===shoulders.direction ? 'Spalle e anche ruotano nello stesso verso.' : 'Spalle e anche cambiano orientamento in versi opposti.';
  if (hips.degrees) return 'Vedo la rotazione delle anche. Quella delle spalle resta incerta.';
  if (shoulders.degrees) return 'Vedo la rotazione delle spalle. Quella delle anche resta incerta.';
  if (left.degrees || right.degrees) return 'Variazione visibile nell’orientamento del piede. Rotazione del busto incerta.';
  if ([hips,shoulders].some(m=>m.part==='profondità')) return 'Profondità del busto incerta. Riprova con il telefono fermo.';
  if ([hips,shoulders].some(m=>m.reason==='visibilità')) return 'Inquadra entrambi i lati del busto, dalle spalle al bacino.';
  if ([hips,shoulders].some(m=>m.reason==='profilo')) return 'Di profilo i punti si sovrappongono. Prova con la camera a tre quarti.';
  if (footTurnHint(turns)) return footTurnHint(turns);
  if ([hips,shoulders].some(m=>m.reason==='scala')) return 'Tieni fermo il telefono e mantieni la distanza durante il gesto.';
  if ([hips,shoulders].some(m=>m.reason==='campioni' || m.reason==='salto')) return 'Riprova più lentamente. Ho pochi fotogrammi leggibili.';
  return 'Rotazione non confermata da questa inquadratura.';
}
