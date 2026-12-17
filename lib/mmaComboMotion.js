import { reviewTurns } from './mmaBodyTurn.js';
import { pointStatus } from './mmaFraming.js';

// Osservazioni nel piano dell'immagine, distinte dal voto del giudice.
// Anche con il telefono laterale non si deducono rotazioni in profondità.
const groups = {
  'Testa': [0], 'Spalle': [11,12], 'Gomiti e polsi': [13,14,15,16],
  'Anche e bacino': [23,24], 'Ginocchia': [25,26], 'Caviglie': [27,28],
  'Talloni e punte': [29,30,31,32],
};
const visible = p => pointStatus(p)==='clear';

export function missingBodyParts(points,aspect=1) {
  const hidden = Object.keys(groups).filter(name => groups[name].some(i => !visible(points?.[i])));
  if (!hidden.includes('Talloni e punte')) {
    const distance = (a,b) => Math.hypot((points[a].x-points[b].x)*aspect,points[a].y-points[b].y);
    if ([0,1].some(i=>distance(29+i,31+i)<.012)) hidden.push('Talloni e punte');
  }
  return hidden;
}

// Una sola indicazione concreta fra le ripetizioni, basata su punti
// persistenti, senza confondere una parte nascosta con un errore tecnico.
export function framingCue(samples,aspect) {
  if (samples.length<3) return 'Servono più fotogrammi. Riprova lentamente.';
  const lost = {};
  for (const {points} of samples) {
    for (const group of missingBodyParts(points,aspect)) lost[group]=(lost[group]||0)+1;
  }
  const often = name => lost[name] >= samples.length*.4;
  if (often('Anche e bacino') || often('Spalle')) return 'Sposta il telefono un po’ di lato per tenere visibili entrambe le spalle e le anche.';
  if (often('Caviglie') || often('Ginocchia') || often('Testa')) return 'Fai mezzo passo indietro per entrare tutto nell’inquadratura.';
  if (often('Talloni e punte')) return 'Lascia spazio sotto i piedi e mostra le scarpe di tre quarti.';
  if (often('Gomiti e polsi')) return 'Lascia spazio ai lati per vedere i gomiti e i polsi.';
  return '';
}

const length = ([x,y]) => Math.hypot(x,y);
const sub = (a,b) => [a[0]-b[0], a[1]-b[1]];
const mid = (a,b) => [(a[0]+b[0])/2, (a[1]+b[1])/2];
const degrees = r => r * 180/Math.PI;
const angle = ([x,y]) => degrees(Math.atan2(y,x));
const turn = (a,b) => ((b-a+540)%360)-180;
const leg = ['kick','teep','knee','check'];
const defense = ['slip','roll','level'];

export function movementFocus({ kind,side }) {
  if (kind === 'guided') return 'Solo dimostrazione, senza voto';
  const limb = side === 'rear' ? 'posteriore' : 'anteriore';
  if (leg.includes(kind)) return 'Ginocchio ' + limb + ', piede di appoggio e bacino';
  if (defense.includes(kind)) return 'Testa, busto e piegamento delle ginocchia';
  if (kind === 'clinch') return 'Entrambi i polsi, gomiti e appoggi';
  if (kind === 'elbow') return 'Gomito ' + limb + ', spalle e guardia';
  return 'Polso e gomito del braccio ' + limb + ', guardia, spalle, bacino e appoggi visibili';
}

// Ogni misura richiede i suoi punti, non quelli dell'intero scheletro.
function project(points, aspect) {
  if (!Number.isFinite(aspect) || aspect <= 0) return {};
  const p = i => visible(points?.[i]) ? [points[i].x*aspect, points[i].y] : null;
  if (![11,12,23,24].every(p)) return {};
  const hips = mid(p(23),p(24)), shoulders = mid(p(11),p(12));
  const size = length(sub(hips,shoulders));
  if (size < .04) return {};
  const line = (a,b) => a && b && length(sub(b,a)) >= .12*size ? angle(sub(b,a)) : null;
  const joint = (a,b,c) => {
    const first = line(b,a), second = line(b,c);
    return first == null || second == null ? null : Math.abs(turn(first,second));
  };
  const out = { size, shoulders:line(p(11),p(12)), hips:line(p(23),p(24)), pelvis:hips,
    head:p(0) && sub(p(0),hips) };
  for (const i of [0,1]) {
    out['elbow'+i] = joint(p(11+i),p(13+i),p(15+i));
    out['hand'+i] = p(15+i) && sub(p(15+i),p(11+i));
    out['knee'+i] = joint(p(23+i),p(25+i),p(27+i));
    out['foot'+i] = line(p(29+i),p(31+i));
    out['ankle'+i] = p(27+i);
  }
  return out;
}

// Non collegare misure separate da un buco, un cambio di scala o uno
// scambio dei due lati. La percentuale è relativa al busto, non un voto.
function excursion(samples,key) {
  const valid = samples.filter(s => s[key] != null);
  const first = valid[0], last = valid.at(-1);
  if (valid.length < 3 || valid.length < samples.length*.75 || last.t-first.t < 95) return null;
  const angular = !Array.isArray(first[key]);
  let min = 0, max = 0;
  for (let i=1; i<valid.length; i++) {
    const prev = valid[i-1], s = valid[i], dt = s.t-prev.t;
    if (dt <= 0 || dt > 150 || Math.abs(s.size/prev.size-1) > .3) return null;
    if (angular) {
      if (Math.abs(turn(prev[key],s[key])) > 75) return null;
      const delta = turn(first[key],s[key]);
      min = Math.min(min,delta);
      max = Math.max(max,delta);
    } else {
      if (length(sub(s[key],prev[key])) > first.size*1.2) return null;
      max = Math.max(max,100*length(sub(s[key],first[key]))/first.size);
    }
  }
  return Math.round(max-min);
}

export function reviewComboMotion(moves,frames,aspect,stance) {
  const lead = stance === 'southpaw' ? 1 : 0;
  const samples = frames.map(({ t,points }) => ({ t,...project(points,aspect) }));
  return moves.map(({id,gesture:g,expected,status}) => {
    if (!g || (expected?.side && g.side && g.side!==expected.side) || g.unsure || g.reason === 'gap' || status !== 'ok' || !expected) return {id,status,metrics:[]};
    const segment = samples.filter(s => s.t>=g.start && s.t<=g.end);
    const active = expected.side === 'rear' ? 1-lead : lead;
    const support = leg.includes(expected.kind) ? 1-active : 1-lead;
    const metrics = [];
    const add = (key,label,unit='°') => metrics.push({key,label,unit,value:excursion(segment,key)});
    if (defense.includes(expected.kind)) {
      add('head','Testa rispetto al bacino','%');
    } else if (leg.includes(expected.kind)) {
      add('ankle'+active,'Caviglia in movimento','%');
    } else {
      for (const i of expected.kind === 'clinch' ? [lead,1-lead] : [active]) {
        const side = i === lead ? ' avanti' : ' dietro';
        add('elbow'+i,'Gomito'+side);
        add('hand'+i,'Polso rispetto alla spalla'+side,'%');
      }
    }
    add('shoulders','Inclinazione spalle');
    add('hips','Inclinazione anche');
    add('pelvis','Spostamento bacino','%');
    add('knee'+lead,'Ginocchio avanti');
    add('knee'+(1-lead),'Ginocchio dietro');
    add('ankle'+support,leg.includes(expected.kind)?'Caviglia di appoggio':'Caviglia dietro','%');
    add('foot'+support,leg.includes(expected.kind)?'Inclinazione piede di appoggio':'Inclinazione piede dietro');
    if (!leg.includes(expected.kind)) {
      add('ankle'+lead,'Caviglia avanti','%');
      add('foot'+lead,'Inclinazione piede avanti');
    }
    return {id,status,metrics,turns:reviewTurns(frames,g,aspect)};
  });
}
