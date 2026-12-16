import { nearestFrame } from './mmaReviewFocus.js';

// Una sola linea del tempo per il rallentatore e la dimostrazione.
// Aggancia la fine dell'estensione a un picco visibile del gesto
// corrispondente. Non crea mai posizioni intermedie dell'atleta.
export function createReplayTiming(frames, moves, keys) {
  if (!frames?.length) return null;
  const first=frames[0].t, last=frames.at(-1).t;
  const cuts=[];
  let total=0;
  for (const k of keys) {
    total+=k.move;
    if (k.curve==='out') cuts[k.tag]=total+k.hold/2;
    total+=k.hold;
  }
  const anchors=[{t:first,demo:0}];
  const peaks=[];
  for (const [i,{status,gesture:g,expected}] of moves.entries()) {
    if (status!=='ok' || !Number.isFinite(g?.peakT) || g.unsure || g.reason==='gap' ||
        (expected?.side && g.side && expected.side!==g.side)) continue;
    const index=nearestFrame(frames,g.peakT);
    const t=frames[index].t;
    if (Math.abs(t-g.peakT)>75 || t<=anchors.at(-1).t || t>=last || !cuts[i]) continue;
    peaks.push({i,index});
    anchors.push({t,demo:cuts[i]});
  }
  anchors.push({t:last,demo:total});
  function at(ms) {
    const t=Math.max(first,Math.min(last,ms+first));
    const i=anchors.findIndex((f,n)=>n>0 && f.t>=t);
    const a=anchors[i-1], b=anchors[i];
    const demo=a.demo+(b.demo-a.demo)*(t-a.t)/Math.max(1,b.t-a.t);
    const index=nearestFrame(frames,t);
    return {index,demo,missing:Math.abs(frames[index].t-t)>75};
  }
  return {at,first,duration:last-first,peaks};
}
