import test from 'node:test';
import assert from 'node:assert/strict';
import { COMBOS } from '../src/data/mmaCombos.js';
import { MOVES, comboKeys } from '../src/data/mmaMoves.js';
import { mmaCoaching } from '../src/data/mmaCoaching.js';
import { POSES, sampleKeys, timelineDuration } from '../src/mma/skeleton.js';
import { moveChain, poseGuide } from '../src/mma/poseGuide.js';
import { rigPose } from '../src/mma/rig.js';
import { lessons, labels, lessonPose } from '../src/mma/lessons.js';
import { EXPECT } from '../lib/mmaComboJudge.js';
import { observedChain, issueJoint, chainNotes } from '../lib/mmaChainReview.js';
import { comboVideos } from '../src/data/mmaComboVideos.js';

const at=poseKey=>rigPose({pose:POSES[poseKey],poseKey});
const guards=['orthodox','southpaw'];
const list=[...COMBOS.map(c=>comboKeys(c.moves)),...Object.keys(MOVES).map(id=>comboKeys([id])),...Object.values(lessons)];
test('Tutte le pose hanno tre istruzioni e un riferimento per ciascuna guardia',()=>{
  const keys=new Set();
  for(const rows of list)for(const [i,row] of rows.entries()){
    keys.add(row.pose);
    for(const stance of guards){
      const guide=poseGuide({poseKey:row.pose,fromKey:rows[i-1]?.pose},stance);
      for(const field of ['feet','hips','upper','hand','name'])assert.ok(guide[field]?.length && !/[{}]/.test(guide[field]),row.pose);
    }
  }
  assert.deepEqual([...keys].sort(),Object.keys(POSES).sort());
  assert.match(poseGuide({poseKey:'cross'}).feet,/destro/);
  assert.match(poseGuide({poseKey:'cross'},'southpaw').feet,/sinistro/);
  assert.equal(poseGuide({poseKey:'lowLead',fromKey:'bodyHook'}).name,'Rientro');
  assert.equal(poseGuide({poseKey:'lowLead',fromKey:'base'}).name,'Abbassati');
});
test('Ogni tecnica ha un ordine di partenza specchiato per le due guardie',()=>{
  for(const id of Object.keys(MOVES)) for(const stance of guards){
    const steps=moveChain(id,stance);
    assert.ok(steps.length>=3 && steps.every(t=>t.length && !/[{}]/.test(t)),id);
  }
  assert.match(moveChain('hook')[1],/sinistro/);
  assert.match(moveChain('hook','southpaw')[1],/destro/);
  assert.match(poseGuide({poseKey:'jab'}).hand,/palmo in giù/);
});
test('Lezioni, posa manuale e dimostrazione corrispondono alle tre fasi',()=>{
  for(const {demo,steps} of Object.values(mmaCoaching)){
    assert.equal(labels[demo].length,steps.length);
    for(const tag of [0,1,2])assert.equal(lessons[demo][lessonPose(lessons[demo],tag)].tag,tag);
  }
  assert.equal(lessons.defense[lessonPose(lessons.defense,0)].pose,'parry');
  assert.equal(lessons.clinch[lessonPose(lessons.clinch,1)].pose,'clinch');
  assert.equal(lessons.combo[lessonPose(lessons.combo,1)].pose,'cross');
  assert.ok(comboKeys(['cross','hook']).every(k=>k.tag!==0 || k.pose!=='base'));
});
test('Continuità di appoggi, anche, spalle e polsi a ogni raccordo del tutorial e delle combo',()=>{
  for(const keys of list){
    let t=0;
    for(const [i,k] of keys.entries()){
      const pose=at(k.pose);
      const frame=sampleKeys(keys,t+k.move-.0001);
      assert.equal(frame.keyIndex,i);
      const end=rigPose(frame), next=rigPose(sampleKeys(keys,t+k.move+k.hold));
      for(const j of [0,1])for(const field of ['foot','knee','hip','shoulder','elbow','hand']){
        for(const candidate of [end,next])assert.ok(pose.sides[j][field].distanceTo(candidate.sides[j][field])<.001,k.pose+' '+field);
      }
      t+=k.move+k.hold;
    }
  }
});
test('Spinta, perno e rotazione di ogni colpo su entrambi i lati',()=>{
  const neutral=at('base');
  for(const id of ['cross','hook','bodyCross','bodyHook','uppercut','rearUppercut','rearHook','leadElbow','rearElbow','lowKick','bodyKick','headKick','switchKick','rearKnee']){
    const keys=comboKeys([id]),i=keys.findIndex(k=>k.curve==='out');
    const t=timelineDuration(keys.slice(0,i)), hit=at(keys[i].pose);
    const start=rigPose(sampleKeys(keys,t)),hip=+(EXPECT[id].side==='rear');
    const pivot=['kick','knee'].includes(EXPECT[id].kind)?1-hip:hip;
    const guide=poseGuide({poseKey:keys[i].pose});
    assert.equal(guide.hip,hip,id);
    assert.equal(guide.foot,pivot,id);
    assert.ok((hit.waist-start.waist)*(hip?-1:1)>10,id);
    for(let n=0;n<=20;n++){
      const s=rigPose(sampleKeys(keys,t+keys[i].move*n/20)).sides[pivot];
      const b=start.sides[pivot].ball;
      assert.ok(Math.hypot(s.ball.x-b.x,s.ball.z-b.z)<.001,id);
      assert.ok(s.foot.y>=6 && !s.lift,id);
    }
    if(pivot===hip){
      assert.ok((hit.sides[hip].heel.z-neutral.sides[hip].heel.z)*(hip?-1:1)>3,id);
      assert.ok(hit.sides[hip].foot.y>neutral.sides[hip].foot.y+1,id);
    }else assert.ok(hit.sides[hip].lift>.98,id);
  }
});
test('Altezza dei diretti, gomito raccolto prima del gancio, gomitate e appoggio nello sprawl',()=>{
  for(const [pose,i] of [['jab',0],['cross',1]]){
    const s=at(pose).sides[i];
    assert.ok(s.hand.y>s.shoulder.y+8 && s.hand.x>s.elbow.x);
    assert.ok(s.hand.distanceTo(s.shoulder)<68);
  }
  assert.ok(at('bodyCross').sides[1].hand.y<at('cross').sides[1].hand.y-25);
  assert.ok(at('hookLoad').sides[0].elbow.y<at('hookLoad').sides[0].shoulder.y);
  for(const i of [0,1]){
    const s=at(i?'rearElbow':'leadElbow').sides[i];
    assert.ok(s.elbow.x>s.hand.x && s.elbow.y>s.shoulder.y);
    assert.ok(at('floorBrace').sides[i].hand.distanceTo(at('sprawl').sides[i].hand)<.2);
  }
});
test('Il materiale del Daghestan resta distinto dai video della sequenza completa',()=>{
  for(const id of ['1-2-dl','1-2-3','1-bk','roll-3']){
    const videos=comboVideos(COMBOS.find(c=>c.id===id),'orthodox');
    assert.ok(videos.some(v=>v.study));
    for(const v of videos.filter(v=>v.study))assert.ok(v.type==='example' && v.focus && v.end>v.start);
  }
});

const cross={id:'cross',status:'ok',expected:EXPECT.cross,gesture:{side:'rear',start:100,peakT:320,end:520,reason:'return'}};
function trace(){
  return Array.from({length:14},(_,n)=>{
    const t=n*40,points=[];
    const set=(i,x,y)=>{points[i]={x,y,visibility:1};};
    const amount=Math.max(0,Math.min(1,(t-140)/100,(440-t)/80));
    for(const j of [0,1]){
      const x=.38+.24*j;
      set(11+j,x,.29);set(23+j,x,.54);set(27+j,x,.77);
      set(13+j,x+.03,.38); set(15+j,x+.04+.2*amount*j,.25);
      set(29+j,x-.05-.04*j*amount,.86);set(31+j,x+.03,.86);
    }
    return {t,points};
  });
}
test('Coach con camera · distingue tallone, passo intero, ritorno della mano e guardia specchiata',()=>{
  const frames=trace();
  const r=observedChain(cross,frames,1,'orthodox');
  assert.equal(r.foot,'heel');
  assert.equal(r.hand,'back');
  assert.equal(r.side,'destro');
  assert.equal(observedChain(cross,frames,1,'southpaw').foot,'uncertain');
  for(const f of frames){
    f.points[32].x+=f.points[30].x-.57;
    if(f.t>=400)f.points[16].x=.86;
  }
  const changed=observedChain(cross,frames,1,'orthodox');
  assert.equal(changed.foot,'travel');
  assert.equal(changed.hand,'check');
  assert.match(chainNotes(changed).join(' '),/passo/);
});
test('Coach · esclude punti coperti, buchi, lati errati e movimenti incerti',()=>{
  const frames=trace();
  frames[8].points[30].visibility=.4;
  assert.equal(observedChain(cross,frames,1,'orthodox').foot,null);
  for(const change of [{unsure:true},{reason:'gap'},{side:'lead'}])
    assert.equal(observedChain({...cross,gesture:{...cross.gesture,...change}},frames,1),null);
  assert.equal(observedChain(cross,frames.filter(f=>f.t<180||f.t>340),1),null);
  const joint=(key,stance='orthodox')=>issueJoint({key},cross.expected,stance);
  assert.equal(joint('guard'),15);
  assert.equal(joint('rotate'),12);
  assert.equal(joint('elbow'),14);
  assert.equal(joint('elbow','southpaw'),13);
  assert.equal(joint('lean'),24);
});

test('Ogni correzione del coach ha una spiegazione e una fase del Focus',async()=>{
  const { explainIssue, explainedKeys, correctionsFor } = await import('../src/mma/corrections.js');
  for (const key of ['guard','load','extend','return','rotate','elbow','kickGuard','lean','level','side','kind']) {
    const e=explainIssue({key},'hook');
    assert.ok(e.says && e.what && e.how && e.where.includes('Focus'),key);
    assert.ok(e.phase>=0 && e.phase<=3 && e.row>=0 && e.row<=3,key);
  }
  assert.equal(explainIssue({key:'sconosciuta'}),null);
  assert.equal(explainedKeys.length,11);
  for (const id of Object.keys(MOVES)) for (const fix of correctionsFor(id)) assert.ok(explainedKeys.includes(fix.key),id);
  assert.equal(correctionsFor('hook')[0].key,'load');
});
