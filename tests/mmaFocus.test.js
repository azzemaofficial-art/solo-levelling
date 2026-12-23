import test from 'node:test';
import assert from 'node:assert/strict';
import { replayRhythm } from '../lib/mmaReplayTiming.js';
import { studyMove, studyPhase } from '../src/mma/focus.js';
import { COMBOS } from '../src/data/mmaCombos.js';
import { MOVES } from '../src/data/mmaMoves.js';
import { comboVideos } from '../src/data/mmaComboVideos.js';
import { rigPose } from '../src/mma/rig.js';
import { sampleKeys } from '../src/mma/skeleton.js';

test('Focus · quattro fermate, traiettoria tridimensionale e ritorno in guardia per ogni tecnica',()=>{
  for (const id of Object.keys(MOVES)) {
    const study=studyMove(id);
    const {keys,peak,start,stop,back,total,marks,joint,side}=study;
    assert.ok(peak>=1 && start<stop && stop<back && back<total,id);
    assert.ok(back-stop>=300);
    // «Gesto» si accende quando parte il braccio, non a colpo finito.
    assert.equal(studyPhase(study,study.launch,'orthodox').name,'Gesto',id);
    assert.ok(study.launch<stop-150,id);
    for(const stance of ['orthodox','southpaw']) marks.forEach((t,index)=>{
      const phase=studyPhase(study,t,stance);
      assert.equal(phase.index,index,id);
      assert.ok(phase.cue && !/[{}]/.test(phase.cue),id);
    });
    const guard=rigPose({});
    for (let i=0;i<=40;i++) {
      const pose=rigPose(sampleKeys(keys,start+(stop-start)*i/40));
      const target=pose.sides[side][joint] || pose[joint];
      assert.ok(target.toArray().every(Number.isFinite),id);
    }
    const end=rigPose(sampleKeys(keys,total-1));
    for (const [i,s] of end.sides.entries()) for (const part of ['foot','hand']) {
      assert.ok(s[part].distanceTo(guard.sides[i][part])<.001,id);
    }
  }
});
test('Focus · guardie speculari e guida specifica per ogni elemento della combo',()=>{
  const cross=studyMove('cross');
  assert.match(studyPhase(cross,cross.stop,'orthodox').cue,/destr/);
  assert.match(studyPhase(cross,cross.stop,'southpaw').cue,/sinistr/);
  for(const combo of COMBOS) for(const stance of ['orthodox','southpaw']){
    const videos=comboVideos(combo,stance);
    for(const id of combo.moves) assert.ok(videos.some(v=>v.moves.includes(id) && v.id.length===11),id);
  }
});

test('il ritmo si ascolta solo con picchi distinti e sequenza continua',()=>{
  const frames=Array.from({length:11},(_,i)=>({t:1000+100*i}));
  const timing={first:1000,peaks:[1,4,8].map((index,i)=>({i,index}))};
  const moves=['lead','rear','lead'].map(side=>({gesture:{side}}));
  const result=replayRhythm(timing,frames,moves);
  assert.deepEqual(result.map(r=>r.gap),[null,300,400]);
  assert.deepEqual(result.map(r=>r.ms),[100,400,800]);
  assert.deepEqual(replayRhythm(timing,frames,moves,1),[]);
  assert.deepEqual(replayRhythm({...timing,peaks:timing.peaks.slice(1)},frames,moves),[]);
  frames[5].t+=60;
  assert.deepEqual(replayRhythm(timing,frames,moves),[]);
});
