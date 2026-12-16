import test from 'node:test';
import assert from 'node:assert/strict';
import { createArmContinuity, inspectArms } from '../lib/armVisibility.js';
import { synthSequence, calibrateJudge } from './helpers/synthFighter.js';
import { createComboJudge, visibleGestures, rateGesture } from '../lib/mmaComboJudge.js';
import { createBodyCheck, createRepCoverage, createVisibilityLog, inspectBody, pointStatus } from '../lib/mmaFraming.js';
import { activeWorkMs, advanceMmaClock, createMmaObserver, initialMmaClock, summarizeMmaRound, summarizeMmaSession } from '../lib/mmaCoachEngine.js';

function still() {
  const p=Array.from({length:33},()=>({x:.5,y:.15,visibility:.99}));
  for (const [i,y] of [[11,.32],[13,.44],[15,.23],[23,.53],[25,.71],[27,.83],[29,.88],[31,.89]]) {
    for (const side of [0,1]) {
      p[i+side].y=y;
      p[i+side].x=.4+side*.2+(i===31?.06:0);
    }
  }
  return p;
}

test('la cornice separa i due piedi, distingue punto coperto, bordo e sovrapposizione',()=>{
  const p=still();
  assert.equal(inspectBody(p).hint,'');
  p[32].visibility=.6;
  const {parts,hint}=inspectBody(p,.75);
  assert.equal(parts.right,'hidden');
  assert.equal(parts.left,'clear');
  assert.match(hint,/destro/);
  p[32]=p[30];
  assert.equal(inspectBody(p).parts.right,'overlap');
  p[31].x=.98;
  assert.equal(inspectBody(p).parts.left,'edge');
  p[31].x=1.3;
  assert.equal(inspectBody(p).parts.left,'outside');
  assert.equal(pointStatus({x:.3,y:.1}),'hidden');
  assert.equal(pointStatus({x:.3,y:NaN}),'missing');
  assert.match(inspectBody([]).hint,/Rientra/);
});

test('la scala dello schermo viene rispettata e la priorità è vedere il busto',()=>{
  const p=still();
  p[29]={...p[31],x:p[31].x-.02};
  assert.equal(inspectBody(p,.5).parts.left,'overlap');
  assert.equal(inspectBody(p,1).parts.left,'clear');
  p[12]=p[11];
  assert.match(inspectBody(p,.5).hint,/spalle/);
  p[23].x=1.2;
  assert.match(inspectBody(p).hint,/busto/);
});

test('il controllo attenua un singolo fotogramma, poi azzera i dati persi o scaduti',()=>{
  const check=createBodyCheck(), p=still();
  for(let t=0;t<400;t+=80) check.update(p,t,1,true);
  p[29].visibility=0;
  assert.equal(check.update(p,400,1,true).hint,'');
  check.update(p,480,1,true);
  const a=check.update(p,560,1,true);
  assert.ok(a.stable && a.adjusting);
  assert.match(a.hint,/sinistro/);
  assert.equal(check.update(p,640,.75,true).stable,false);
  assert.equal(check.update([],720,.75).stable,false);
  assert.equal(check.update(p,900,.75,true).stable,false);
  assert.equal(check.update(p,1500,.75,true).stable,false);
  assert.equal(check.update(p,1300,.75,true).stable,false);
});

test('anche con i piedi coperti la fase di assestamento ha un limite',()=>{
  const check=createBodyCheck(), p=still();
  p[30].visibility=.2;
  let a;
  for(let t=0;t<3500;t+=100) a=check.update(p,t,1,true);
  assert.equal(a.adjusting,false);
  assert.match(a.hint,/destro/);
  check.reset();
  assert.equal(check.update(p,4000,1,true).adjusting,true);
});

test('i tempi del report escludono le frazioni di pausa, preparazione e recupero',()=>{
  const config={rounds:4,workMs:120000,restMs:60000};
  let c=initialMmaClock();
  for(const [delta,expected] of [[5080,80],[120010,120000],[60010,120100],[500000,480000]]) {
    c=advanceMmaClock(c,delta,config);
    assert.equal(activeWorkMs(c,config.workMs),expected);
  }
  const obs=createMmaObserver({external:true});
  obs.setCalibrated();
  const p=still();
  for(const [t,active] of [[0,false],[80,true],[160,true],[240,false],[320,true],[400,true]]) {
    obs.update(p,t,{active});
  }
  assert.equal(obs.snapshot().observedMs,160);
  obs.update([],480,{active:true});
  obs.update(p,560,{active:true});
  assert.equal(obs.snapshot().observedMs,160);
  const stats={observedMs:120030,feetVisibleMs:120030};
  const r=summarizeMmaRound(stats,{},{...config,mode:'camera'});
  assert.equal(r.observedMs,120000);
  const s=summarizeMmaSession(stats,{...config,mode:'camera',activeMs:120000});
  assert.equal(s.observedMs,120000);
  assert.equal(s.feetCoverage,100);
});

test('un buco nel video, una ripresa quasi vuota o un cambio formato sospendono la prova',()=>{
  let cov=createRepCoverage(100);
  assert.equal(cov.enough(),false);
  for (let t=100;t<=500;t+=100) assert.equal(cov.push(t,1,true),true);
  assert.equal(cov.enough(),true);
  assert.equal(cov.push(600,1,false),true);
  assert.equal(cov.expired(1000),false);
  assert.equal(cov.push(1500,1,true),false);
  cov=createRepCoverage(0);
  for(let i=0;i<20;i++) assert.equal(cov.push(i*100,.5625,i%3===0),true);
  assert.equal(cov.enough(),false);
  assert.equal(cov.push(2000,1.77,true),false);
});

test('il solo incrocio breve dei polsi non interrompe la lettura del gesto',()=>{
  const tracker=createArmContinuity();
  const clear=still(), overlap=still(), weak=still(), hidden=still();
  overlap[16]=overlap[15];
  weak[16]={...weak[15],visibility:.42};
  hidden[16].visibility=.1;
  const world=clear.map(p=>({...p,z:0}));
  world[15].z=-.25;
  const read=(p,t)=>tracker.update(p,inspectArms(p,1),t,world);
  assert.equal(read(clear,0),'clear');
  assert.equal(read(overlap,80),'skip');
  assert.equal(read(clear,160),'clear');
  assert.equal(read(overlap,240),'skip');
  assert.equal(read(overlap,320),'abort');
  assert.equal(read(clear,400),'clear');
  assert.equal(read(weak,480),'abort');
  assert.equal(read(clear,560),'clear');
  assert.equal(read(hidden,640),'abort');
  assert.equal(read(clear,720),'clear');
  assert.equal(read(overlap,800),'skip');
  assert.equal(read(clear,950),'restart');
  tracker.reset();
  assert.equal(read(overlap,1000),'abort');
  read(clear,1100);
  world[15].z=-.02;
  assert.equal(read(overlap,1180),'abort');
});

test('la 1–2 obliqua ha un solo ciclo per lato anche al variare della cadenza',()=>{
  const seq=synthSequence(['jab','cross']);
  for (const step of [50,67,80,100]) {
    for(let start=0; start<step; start+=7) {
      const judge=calibrateJudge(createComboJudge({stance:'orthodox'}));
      const tracker=createArmContinuity();
      for(let t=start;t<seq.at(-1).t;t+=step){
        const {points,world}=seq.find(f=>f.t>=t);
        const state=tracker.update(points,inspectArms(points,1),t,world);
        if (state==='abort' || state==='restart') judge.abort();
        if (state==='clear' || state==='restart') judge.push(world,t,points,1);
      }
      assert.deepEqual(visibleGestures([],judge.gestures()).map(g=>rateGesture(g)?.id),['jab','cross']);
      judge.reset();
      assert.equal(judge.frames().length,0);
      assert.equal(judge.gestures().length,0);
      assert.equal(judge.engine.isCalibrated(),true);
    }
  }
});

test('il riepilogo della visibilità distingue i campioni dai movimenti confermati',()=>{
  const log=createVisibilityLog(), check=createBodyCheck(), p=still();
  assert.equal(log.report(),null);
  for(let i=0;i<20;i++) {
    p[32].visibility=i<4?.1:.99;
    log.addFrame(check.update(p,i*80,1).instant);
  }
  log.addTurns({right:{degrees:null},left:{degrees:30},shoulders:{degrees:10}});
  log.addTurns({left:{degrees:20}});
  log.addTurns(null);
  assert.deepEqual(log.report(),[
    {key:'shoulders',visible:100,turns:1},{key:'hips',visible:100,turns:0},
    {key:'left',visible:100,turns:2},{key:'right',visible:80,turns:0},
  ]);
});
