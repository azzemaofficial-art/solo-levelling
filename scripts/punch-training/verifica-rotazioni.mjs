// Prova riproducibile con geometria nota e piccoli errori sui punti.
// Misura il comportamento della regola, non la precisione della fotocamera.
// Esecuzione: node scripts/punch-training/verifica-rotazioni.mjs
import { reviewTurns } from '../../lib/mmaBodyTurn.js';

const stress=process.argv.includes('--stress');
const axes=['shoulders','hips','left','right'];
const rates=[10,12,15,20,30,50];
const turnByPart=[35,25,20,30];
const rad=Math.PI/180;
const g={start:400,peakT:stress?600:650,end:930};
const clamp=x=>Math.max(0,Math.min(x,1));
const ease=x=>.5-.5*Math.cos(clamp(x)*Math.PI);

function simulate(fps,mode,seed) {
  let n=seed+(stress?786543:123456);
  const noise=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/2147483648)-1;
  const mirror=seed%2===0 ? -1 : 1;
  const sign=(seed>>1)%2===0 ? -1 : 1;
  const aspect=[.5625,.75,1,1.3,1.78][seed%5];
  const frames=[];
  const baseAngle=stress?5+seed%39:19+seed%22;
  const step=1000/fps;
  for(let t=(seed%13)/13*step;t<1000;t+=step*(1+.04*noise())) {
    const k=ease((t-g.start)/(stress?180:230))*(1-ease((t-g.peakT-40)/240));
    const points=[],world=[];
    const scale=.43*(mode==='zoom'?1+.32*k:1+.015*k);
    const shift=.033*k;
    for(const [index,[a,b,cx,y,len]] of [
      [11,12,0,-.49,.38],[23,24,0,0,.29],
      [29,31,-.15,.85,.20],[30,32,.15,.85,.20]
    ].entries()) {
      // Proiezione e stima 3D hanno rumori indipendenti. Una sola delle
      // due cambia nei controlli negativi 'solo 3D' e 'solo immagine'.
      const angle=baseAngle+index*2;
      const delta=k*turnByPart[index];
      const img=angle+(['fermo','solo 3D'].includes(mode)?0:delta);
      const model=angle+(['fermo','solo immagine'].includes(mode)?0:delta);
      const set=(id,r)=>{
        const x=cx+r*len*Math.cos(img*rad);
        const z=sign*r*len*Math.sin(img*rad);
        const s=scale/(1+z/3);
        points[id]={
          x:.5+mirror*((x+shift)*s+(stress ? .004 : .0014)*noise())/aspect,
          y:.49+y*s+(stress ? .004 : .0014)*noise(),visibility:.99,
        };
        world[id]={
          x:mirror*(cx+r*len*Math.cos(model*rad)+(stress ? .006 : .002)*noise()),
          y:y+(stress ? .006 : .002)*noise(),z:sign*r*len*Math.sin(model*rad)+(stress ? .018 : .004)*noise(),visibility:.99,
        };
        if (mode==='coperto al picco' && Math.abs(t-g.peakT)<60) points[id].visibility=.15;
      };
      set(a,-.5);
      set(b,.5);
      if (index>=2) set(a-2,-.25);
    }
    if (mode==='buco' && t>420 && t<610) continue;
    frames.push({t,points,world});
  }
  return {frames,aspect,direction:mirror*sign};
}

function run(mode,fps) {
  const err=[];
  let wrong=0;
  const trials=stress?241:52;
  for(let i=0;i<trials;i++) {
    const {frames,aspect,direction}=simulate(fps,mode,i);
    const r=reviewTurns(frames,g,aspect);
    for(const [index,key] of axes.entries()) {
      if(r[key].degrees==null) continue;
      err.push(Math.abs(r[key].degrees-turnByPart[index]));
      if (r[key].direction!==direction) wrong++;
    }
  }
  err.sort((a,b)=>a-b);
  return {cases:trials*axes.length,seen:err.length,wrong,p95:err[Math.floor(.95*err.length)]??null};
}

console.log('Rotazioni sintetiche. Letture su casi totali, errori di verso, 95° percentile errore assoluto in gradi.');
for (const mode of ['movimento','fermo','solo 3D','solo immagine','coperto al picco','buco','zoom']) {
  const results=rates.map(fps=>run(mode,fps));
  const sum=k=>results.reduce((a,b)=>a+b[k],0);
  const label=mode==='movimento' ? results.map((r,i)=>rates[i]+' fps '+r.seen+'/'+r.cases+' verso '+r.wrong+' p95 '+(r.p95??'—')).join('\n') : '';
  console.log(mode,sum('seen')+'/'+sum('cases'),label?'\n'+label:'');
}
