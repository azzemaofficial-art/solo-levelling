// Controllo dell'inquadratura sul fotogramma osservato, mai su punti
// interpolati per il disegno. Le etichette sono anatomiche anche in selfie.
const groups = {
  head: [0],
  shoulders: [11,12],
  arms: [13,14,15,16],
  hips: [23,24],
  knees: [25,26],
  left: [27,29,31],
  right: [28,30,32],
};
export const PART_LABELS = {
  head: 'Testa', shoulders: 'Spalle', arms: 'Braccia', hips: 'Bacino',
  knees: 'Ginocchia', left: 'Piede sx', right: 'Piede dx',
};

export function pointStatus(p) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return 'missing';
  if (p.x<=.01 || p.x>=.99 || p.y<=.01 || p.y>=.99) return 'outside';
  if (!Number.isFinite(p.visibility) || p.visibility<.65) return 'hidden';
  return 'clear';
}

function bodyPart(points,name,aspect) {
  const ids = groups[name];
  const states = ids.map(i => pointStatus(points?.[i]));
  for (const state of ['missing','outside','hidden']) if (states.includes(state)) return state;
  if (ids.length<2 || name==='arms') return 'clear';
  const [a,b] = ids.slice(-2).map(i=>points[i]);
  if (Math.hypot((a.x-b.x)*aspect,a.y-b.y)<.012) return 'overlap';
  const foot = name==='left' || name==='right';
  if (foot && ids.some(i=>points[i].y>.96 || points[i].x<.035 || points[i].x>.965)) return 'edge';
  return 'clear';
}

export function framingHint(parts) {
  if (parts.head==='missing' && parts.hips==='missing') return 'Rientra nell’inquadratura.';
  if (parts.head==='outside') return 'Testa tagliata. Allontanati leggermente.';
  if ([parts.shoulders,parts.hips].includes('outside')) return 'Centra il busto e lascia spazio ai lati.';
  if (parts.shoulders!=='clear' || parts.hips!=='clear') return 'Mettiti un po’ di tre quarti per separare spalle e anche.';
  const left=parts.left!=='clear', right=parts.right!=='clear';
  if (left || right) {
    const subject=left && right ? 'Entrambi i piedi' : left ? 'Piede sinistro' : 'Piede destro';
    const problems=[parts.left,parts.right];
    if (problems.includes('outside') || problems.includes('edge'))
      return subject+' al bordo. Lascia più spazio sotto e ai lati.';
    if (problems.includes('overlap')) return 'Tallone e punta si sovrappongono. Cambia leggermente angolo.';
    return subject+(left && right ? ' poco visibili. ' : ' poco visibile. ')+'Sposta il telefono un po’ di lato.';
  }
  if (parts.arms!=='clear') return 'Tieni gomiti e polsi dentro il quadro.';
  if (parts.knees!=='clear') return 'Separa le ginocchia nell’immagine spostando il telefono di lato.';
  if (parts.head!=='clear') return 'Tieni il viso visibile.';
  return '';
}

export function inspectBody(points,aspect=1) {
  const parts={};
  for (const name of Object.keys(groups)) parts[name]=bodyPart(points,name,aspect);
  return {parts,hint:framingHint(parts)};
}

// Circa mezzo secondo di dati. I punti appena persi non diventano subito
// un avviso vocale. Se il corpo scompare del tutto la lettura si azzera.
export function createBodyCheck() {
  let recent=[], readySince=null;
  function reset() { recent=[]; readySince=null; }
  function update(points,t,aspect,ready=false) {
    const prev=recent.at(-1);
    if (prev && (t<=prev.t || t-prev.t>300 || prev.aspect!==aspect)) reset();
    const current=inspectBody(points,aspect);
    if (current.parts.head==='missing' && current.parts.hips==='missing') reset();
    recent.push({t,aspect,parts:current.parts});
    recent=recent.filter(row=>t-row.t<=500);
    const parts={};
    for (const name of Object.keys(groups)) {
      const bad=recent.filter(r=>r.parts[name]!=='clear');
      parts[name]=bad.length>=recent.length*.4 ? bad.at(-1).parts[name] : 'clear';
    }
    const hint=framingHint(parts);
    const stable=recent.length>=3 && t-recent[0].t>=250;
    // Un breve margine per correggere un appoggio prima dell'avvio
    // automatico. I controlli obbligatori della lezione restano separati.
    if (ready && readySince===null) readySince=t;
    const adjusting=Boolean(ready && hint && t-readySince<3200);
    return {parts,hint,stable,adjusting,instant:current.parts};
  }
  return {update,reset};
}

// Se manca il busto a lungo o il telefono cambia orientamento,
// non mettere due spezzoni diversi nella stessa ripetizione.
export function createRepCoverage(start) {
  let last=start, ratio=null, usable=0, total=0;
  const expired=now=>now-last>950;
  return {
    expired,
    push(t,aspect,valid) {
      if (expired(t) || (ratio!=null && Math.abs(aspect/ratio-1)>.05)) return false;
      total++;
      if (valid) { ratio??=aspect; last=t; usable++; }
      return true;
    },
    enough:()=>usable>=4 && usable>=total*.55,
  };
}

// Conteggi temporanei della seduta. Una parte può essere in quadro
// anche se il gesto non basta a stimarne la rotazione.
export const TRACKED_PARTS=['shoulders','hips','left','right'];

// Per le combo il tempo trascorso non sostituisce una lettura dei piedi.
// Il controllo istantaneo evita di partire sul primo fotogramma tagliato.
export function comboFraming(reading, limited=false) {
  const keys=limited ? ['shoulders','hips'] : TRACKED_PARTS;
  const clear=parts=>keys.every(k=>parts?.[k]==='clear');
  if (!reading?.stable) return {ok:false,hint:'Attendo un’immagine stabile…'};
  if (clear(reading.parts) && clear(reading.instant)) return {ok:true,hint:''};
  const parts=clear(reading.instant) ? reading.parts : reading.instant;
  return {ok:false,hint:framingHint(parts) || 'Rimetti in quadro il corpo intero.'};
}

export function createVisibilityLog() {
  let total=0;
  const seen={shoulders:0,hips:0,left:0,right:0};
  const turns={...seen};
  return {
    addFrame(parts) {
      total++;
      for (const key of TRACKED_PARTS) if (parts[key]==='clear') seen[key]++;
    },
    addTurns(reading) {
      for (const key of TRACKED_PARTS) if (Number.isFinite(reading?.[key]?.degrees)) turns[key]++;
    },
    report() {
      if (total<10) return null;
      return TRACKED_PARTS.map(key=>({
        key, visible:Math.round(seen[key]*100/total), turns:turns[key],
      }));
    },
  };
}
