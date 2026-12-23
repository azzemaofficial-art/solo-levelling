import test from 'node:test';
import assert from 'node:assert/strict';
import { footTurnHint, reviewTurns, turnIssueLabel, turnSummary } from '../lib/mmaBodyTurn.js';
import { rigPose } from '../src/mma/rig.js';
import { sampleKeys, timelineDuration } from '../src/mma/skeleton.js';
import { COMBOS } from '../src/data/mmaCombos.js';
import { comboKeys } from '../src/data/mmaMoves.js';

const gesture={start:200,peakT:500,end:700};
function motion({mirror=1,shift=0,hips=30,shoulders=40,foot=20}={}) {
  return Array.from({length:15},(_,i)=>{
    const t=i*50, k=Math.min(1,Math.max(0,(t-200)/200));
    const points=[], world=[];
    const set=(n,x,y,z)=>{
      world[n]={x:x*mirror,y,z,visibility:.99};
      points[n]={x:.5+mirror*x*.5+shift*k,y:.45+y*.5,visibility:.99};
    };
    function pair(a,b,x,y,width,angle){
      const theta=angle*Math.PI/180;
      for(const [id,s] of [[a,-1],[b,1]]) set(id,x+s*width*Math.cos(theta)/2,y,s*width*Math.sin(theta)/2);
    }
    pair(11,12,0,-.5,.4,25+shoulders*k);
    pair(23,24,0,0,.32,30+hips*k);
    pair(29,31,-.18,.87,.23,28+foot*k);
    pair(30,32,.18,.87,.23,28);
    set(27,-.18,.81,0);set(28,.18,.81,0);
    return {points,world,t};
  });
}
test('rotazioni indipendenti di spalle, anche e piede con camera specchiata e spostamento',()=>{
  for (const mirror of [1,-1]) {
    const r=reviewTurns(motion({mirror,shift:.1}),gesture,1);
    assert.equal(r.shoulders.degrees,40);
    assert.equal(r.hips.degrees,30);
    assert.equal(r.left.degrees,20);
    assert.equal(r.right.degrees,null);
    assert.match(turnSummary(r),/stesso verso/);
    const opposite=reviewTurns(motion({mirror,hips:-25}),gesture,1);
    assert.match(turnSummary(opposite),/opposti/);
  }
});
test('traslazione, stima di profondità isolata e punti mancanti non producono false rotazioni',()=>{
  const fixed=motion({shift:.1,hips:0,shoulders:0,foot:0});
  assert.ok(Object.values(reviewTurns(fixed,gesture,1)).every(x=>x.degrees===null));
  const moving=motion();
  moving.forEach((f,i)=>{
    f.points=fixed[i].points;
    f.points[31].visibility=0;
  });
  assert.ok(Object.values(reviewTurns(moving,gesture,1)).every(x=>x.degrees===null));
  assert.equal(reviewTurns(moving,{...gesture,reason:'gap'},1),null);
  assert.equal(reviewTurns(moving,{...gesture,peakT:null},1),null);
});
test('un piede fuori quadro non invalida il bacino, un buco nella sequenza invalida la lettura',()=>{
  const frames=motion();
  frames.forEach(f=>{f.points[31].x=1.02;});
  const partial=reviewTurns(frames,gesture,1);
  assert.equal(partial.left.degrees,null);
  assert.equal(turnIssueLabel(partial.left),'Punta fuori quadro');
  assert.match(footTurnHint(partial),/sotto le scarpe/);
  assert.equal(partial.hips.degrees,30);
  const sparse=reviewTurns(frames.filter(f=>f.t<250 || f.t>=450),gesture,1);
  assert.ok(Object.values(sparse).every(x=>x.degrees===null));
  const swapped=motion();
  [swapped[6].world[23],swapped[6].world[24]]=[swapped[6].world[24],swapped[6].world[23]];
  [swapped[6].points[23],swapped[6].points[24]]=[swapped[6].points[24],swapped[6].points[23]];
  assert.equal(reviewTurns(swapped,gesture,1).hips.degrees,null);
});
test('nel replay distingue tallone poco visibile, dati assenti e profondità incerta',()=>{
  const frames=motion();
  for (const f of frames) {
    f.points[30].visibility=f.t===100 ? .99 : .24;
    f.world[29].visibility=Infinity;
  }
  const result=reviewTurns(frames,gesture,1);
  assert.equal(turnIssueLabel(result.left),'Profondità incerta');
  assert.equal(turnIssueLabel(result.right),'Tallone poco visibile');
  assert.match(footTurnHint(result),/camera/);
  assert.equal(result.hips.degrees,30);
  for (const f of frames) {delete f.points[29];delete f.points[30];}
  const legacy=reviewTurns(frames,gesture,1);
  assert.match(footTurnHint(legacy),/registrazione/);
  assert.equal(turnIssueLabel(legacy.left),'Tallone senza dati');
});

test('un busto non visibile non viene attribuito al piede',()=>{
  const frames=motion();
  frames.forEach(f=>{f.points[11].visibility=.3;});
  const result=reviewTurns(frames,gesture,1);
  assert.equal(turnIssueLabel(result.right),'Busto poco visibile');
  assert.equal(footTurnHint(result),'');
  assert.match(turnSummary(result),/busto/);
});
test('rig 3D di ogni combo, segmenti rigidi e almeno un piede in appoggio',()=>{
  for (const combo of COMBOS) {
    const keys=comboKeys(combo.moves);
    for(let t=0;t<timelineDuration(keys);t+=23) {
      const pose=rigPose(sampleKeys(keys,t));
      // in appoggio: la punta del piede (12 davanti alla caviglia, inclinata) tocca terra; vale anche sulle punte nello sprawl
      assert.ok(Math.min(...pose.sides.map(s=>s.foot.y-12*Math.sin(Math.max(0,-s.pitch))))<8,combo.id);
      for(const s of pose.sides){
        for (const [a,b,size] of [['shoulder','elbow',32],['elbow','hand',36],['hip','knee',43],['knee','foot',43]]) {
          assert.ok(Math.abs(s[a].distanceTo(s[b])-size)<.001,combo.id+' '+a);
          assert.ok(s[b].y>0 && s[b].y<200 && Math.abs(s[b].x)<144,combo.id+' '+b);
        }
      }
    }
  }
});

test('fotogrammi a 10 fps e cambi di scala non confondono le rotazioni',()=>{
  const g={start:300,peakT:600,end:800};
  for(let offset=0;offset<=80;offset+=20) {
    const sparse=motion().filter((_,i)=>i%2===0).map(f=>({...f,t:f.t+100+offset}));
    if (offset>0) sparse.unshift({...sparse[0],t:offset});
    const result=reviewTurns(sparse,g,1);
    assert.ok(Math.abs(result.hips.degrees-30)<=5);
    assert.equal(result.right.degrees,null);
  }
  const zoom=motion();
  for(const f of zoom) {
    const k=1+Math.min(.33,Math.max(0,(f.t-200)*.0015));
    for (const p of f.points.filter(Boolean)) {
      p.x=.5+(p.x-.5)*k;
      p.y=.45+(p.y-.45)*k;
    }
  }
  assert.ok(Object.values(reviewTurns(zoom,gesture,1)).every(x=>x.degrees===null));
});

test('la rotazione non si può dedurre da una sola delle due proiezioni rumorose',()=>{
  const a=motion(), b=motion({shoulders:0,hips:0,foot:0});
  a.forEach((f,i)=>{
    f.points=b[i].points;
    if (f.t>=400) f.points[12].x-=.013;
  });
  assert.equal(reviewTurns(a,gesture,1).shoulders.degrees,null);
});

test('due diretti simmetrici, gomiti piegati nelle pose ad arco',()=>{
  for (const [id,i,min,max] of [['jab',0,165,175],['cross',1,165,175],['hook',0,82,98],['rearHook',1,82,98]]) {
    const keys=comboKeys([id]);
    const impact=keys.findIndex(k=>k.curve==='out');
    const t=timelineDuration(keys.slice(0,impact))+keys[impact].move+1;
    const {hand,elbow,shoulder}=rigPose(sampleKeys(keys,t)).sides[i];
    const angle=hand.clone().sub(elbow).angleTo(shoulder.clone().sub(elbow))*180/Math.PI;
    assert.ok(angle>min && angle<max,id+' '+angle);
  }
});

test('il solo segno concorde non conferma due spostamenti di ampiezza incompatibile',()=>{
  const moving=motion({foot:25});
  const fixed=motion({foot:0});
  moving.forEach((f,i)=>{
    for (const n of [29,31]) {
      const start=fixed[i].points[n].x;
      f.points[n].x=start+(f.points[n].x-start)*.47;
    }
  });
  const result=reviewTurns(moving,gesture,1);
  assert.equal(result.left.degrees,null);
  assert.equal(result.left.reason,'non confermata');
  assert.equal(result.hips.degrees,30);
});
