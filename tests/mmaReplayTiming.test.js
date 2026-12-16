import test from 'node:test';
import assert from 'node:assert/strict';
import { footProjection } from '../lib/mmaFeetReplay.js';
import { packFrame } from '../lib/mmaReplay.js';
import { createReplayTiming } from '../lib/mmaReplayTiming.js';
import { comboKeys } from '../src/data/mmaMoves.js';
import { sampleKeys } from '../src/mma/skeleton.js';

const frames=Array.from({length:51},(_,i)=>({t:17230+i*50}));
const keys=comboKeys(['jab','cross','hook']);
const moves=()=>[530,1150,1770].map(t=>({status:'ok',gesture:{peakT:17230+t}}));

test('lo stesso istante mostra il picco e la corrispondente posa disegnata',()=>{
  const replay=createReplayTiming(frames,moves(),keys);
  assert.equal(replay.duration,2500);
  assert.equal(replay.at(-250).index,0);
  assert.equal(replay.at(4000).index,50);
  assert.equal(replay.peaks.length,3);
  for(const {i,index} of replay.peaks) {
    const {demo,missing}=replay.at(frames[index].t-replay.first);
    assert.equal(missing,false);
    assert.equal(sampleKeys(keys,demo).poseKey,['jab','cross','hook'][i]);
  }
  let prev=-1;
  for(let t=0;t<2500;t+=5) {
    const {demo}=replay.at(t);
    assert.ok(prev<=demo);
    prev=demo;
  }
});

test('buchi, gesti ambigui e lati diversi non creano picchi fittizi',()=>{
  const a=moves();
  a[1].gesture.unsure=true;
  a[2].expected={side:'lead'};a[2].gesture.side='rear';
  const list=frames.filter(f=>f.t<17600 || f.t>17900);
  const replay=createReplayTiming(list,a,keys);
  assert.equal(replay.at(530).missing,true);
  assert.equal(replay.at(350).missing,false);
  assert.equal(replay.peaks.length,0);
  assert.equal(createReplayTiming([],a,keys),null);
  assert.equal(createReplayTiming(list.slice(0,1),a,keys).at(0).index,0);
});

test('due movimenti sovrapposti non invertono il tempo del disegno',()=>{
  const a=moves();
  a[1].gesture.peakT=a[0].gesture.peakT-100;
  const replay=createReplayTiming(frames,a,keys);
  assert.deepEqual(replay.peaks.map(p=>p.i),[0,2]);
});

test('piedi in archivio, l’angolo del ginocchio è coerente con specchio e formato',()=>{
  const points=[];
  for(const [id,x,y] of [[23,.35,.4],[25,.35,.6],[27,.55,.6],[29,.54,.66],[31,.62,.66]]) {
    points[id]={x,y,visibility:.99};
  }
  const f=packFrame({points,t:340},0);
  for (const aspect of [.5625,1,1.77]) {
    const [left,right]=footProjection(f,aspect,false);
    const [mirror]=footProjection(f,aspect,true);
    assert.equal(left.angle,90);
    assert.equal(mirror.angle,left.angle);
    assert.equal(left.points[0][0]+mirror.points[0][0],1000);
    assert.equal(left.axis,true);
    assert.equal(right.axis,false);
    assert.equal(right.angle,null);
  }
  const [legacy]=footProjection({...f,points:f.points.slice(0,13)},.75);
  assert.equal(legacy.angle,90);
  assert.equal(legacy.axis,false);
  assert.match(legacy.label,/non leggibile/);
  points[31].visibility=.4;
  assert.equal(footProjection(packFrame({points,t:340},0),1)[0].axis,false);
});
