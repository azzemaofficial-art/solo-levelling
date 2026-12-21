import test from 'node:test';
import assert from 'node:assert/strict';
import { createHookTracker, loweredAfterHook } from '../lib/mmaHook.js';
import { judgeSequence, measured, teachSample } from '../lib/mmaComboJudge.js';
import { evidenceFor } from '../lib/mmaReviewFocus.js';
import { rigPose } from '../src/mma/rig.js';
import { comboKeys } from '../src/data/mmaMoves.js';
import { sampleKeys, timelineDuration } from '../src/mma/skeleton.js';

// Sequenza sintetica frontale. Coordinate in lunghezze del busto rispetto
// al centro delle spalle. Nessun dato di una ripresa personale.
function trace({lead='L',mirror=false,step=90,low=false,offset=0,scale=.24}={}) {
  const ready=[.43,.41,.19,-.12], back=[-.44,.41,-.19,-.12];
  const jab=[.17,.03,-.20,-.23], cross=[-.36,.02,-.06,-.18];
  const prepare=[.42,.43,.31,low ? .32 : -.11];
  const poses=[
    [.58,ready,back],[.58,ready,back],[.5,jab,back],[.49,jab,back],
    [.54,ready,back],[.58,prepare,cross],[.56,prepare,cross],
    [.48,[.33,.16,.17,-.1],back],
    [.35,[.01,.07,-.32,-.13],back],[.31,[-.06,.08,-.41,-.16],back],
    [.4,[.14,.19,-.19,-.1],back],[.52,ready,back],[.58,ready,back],
  ];
  const sign=(lead==='L'?1:-1)*(mirror?-1:1);
  const j=lead==='L'?11:12, k=23-j;
  return poses.map(([width,a,b],i)=>{
    const points=[];
    const put=(id,x,y)=>{points[id]={x:.5+offset+sign*x*scale,y:.38+y*scale,visibility:1};};
    put(j,width/2,0);put(k,-width/2,0);put(j+12,.18,1);put(k+12,-.18,1);
    put(j+2,a[0],a[1]);put(j+4,a[2],a[3]);put(k+2,b[0],b[1]);put(k+4,b[2],b[3]);
    return {t:i*step,points};
  });
}
function detect(rows,lead='L') {
  const tracker=createHookTracker(lead);
  const sign=Math.sign(rows[0].points[11].x-rows[0].points[12].x);
  return rows.flatMap(row=>tracker.push(row,1,sign)||[]);
}
test('diretto e gancio frontali, entrambe le guardie, immagini specchiate e scale diverse',()=>{
  for (const lead of ['L','R']) for (const mirror of [true,false]) for (const step of [65,90,110]) {
    const found=detect(trace({lead,mirror,step,offset:.12,scale:.16}),lead);
    assert.deepEqual(found.map(g=>g.kind),['straight','straight','hook']);
    assert.equal(found[2].S,lead);
    assert.ok(found.every((g,i)=>g.start<=g.peakT && g.peakT<=g.end && (!i || g.peakT>found[i-1].peakT)));
    assert.ok(found.every(g=>g.speed==null && !measured('return',{gesture:g}) && !teachSample('hook',g)));
    const result=judgeSequence(['jab','cross','hook'],found);
    assert.ok(result.moves.every(m=>m.status==='ok'&&!m.issues.length));
  }
});
test('la correzione di guardia si ferma sul polso libero, solo dopo più campioni',()=>{
  const rows=trace({low:true});
  const found=detect(rows);
  const [,cross]=judgeSequence(['jab','cross','hook'],found).moves;
  assert.equal(cross.issues[0].key,'guard');
  const focus=evidenceFor({...cross.gesture,side:'R'},cross.issues[0],rows);
  assert.equal(focus.side,'L');assert.equal(focus.joint,'Polso');
  assert.equal(rows[focus.index].t,cross.gesture.guardDip.at);
  rows[5].points[15].y=.34;
  assert.equal(detect(rows)[1].guardDip,undefined);
});
test('la sola 1–2, il solo calo della guardia e il polso senza arco del gomito non generano ganci',()=>{
  const rows=trace({low:true});
  assert.deepEqual(detect(rows.slice(0,7)),[]);
  assert.deepEqual(detect([...rows.slice(0,7),...rows.slice(11)]),[]);
  for (const i of [8,9]) rows[i].points[13].x=.62;
  assert.deepEqual(detect(rows),[]);
});
test('nessun gancio da un solo campione, un cambio di scala senza rotazione o un buco nella ripresa',()=>{
  for(const mode of ['unico','spalle','buco','coperto','rientro']) {
    const rows=trace();
    if(mode==='unico') rows[9].points[15].y=.44;
    if(mode==='spalle') for(const row of rows) for(const j of [11,12]) row.points[j].x=rows[0].points[j].x;
    if(mode==='buco') for(const row of rows.slice(8)) row.t+=320;
    if(mode==='coperto') rows[9].points[13].visibility=.12;
    if(mode==='rientro') rows.splice(10);
    assert.deepEqual(detect(rows),[],mode);
  }
});
test('un diretto seguito dal gancio senza jab non riceve un jab inventato',()=>{
  const rows=trace();
  for (const i of [2,3]) rows[i].points=rows[0].points;
  assert.deepEqual(detect(rows).map(g=>g.side),['rear','lead']);
});
test('un gesto generico interrotto non certifica un gancio alla testa',()=>{
  const g={kind:'strike',limb:'arm',side:'lead',S:'L',start:100,end:510,peakT:200,reason:'gap'};
  assert.equal(judgeSequence(['hook'],[g]).moves[0].status,'partial');
});
test('3D · il perno mantiene stabile l’avampiede e il gancio attraversa il centro',()=>{
  for(const [id,i] of [['hook',0],['rearHook',1],['cross',1]]) {
    const keys=comboKeys([id]);
    const tip=t=>{
      const s=rigPose(sampleKeys(keys,t)).sides[i], a=s.footAngle*Math.PI/180;
      return [s.foot.x+12*Math.cos(a),s.foot.z+12*Math.sin(a)];
    };
    const t=timelineDuration(keys.slice(0,2)), initial=tip(0);
    for(let j=t;j<t+keys[2].move+keys[2].hold;j+=10) {
      const current=tip(j);
      assert.ok(Math.hypot(current[0]-initial[0],current[1]-initial[1])<1.6,id);
    }
    const a=rigPose(sampleKeys(keys,t)),b=rigPose(sampleKeys(keys,t+keys[2].move));
    assert.ok(Math.abs(a.waist-b.waist)>20);
    assert.ok(a.sides[i].knee.distanceTo(b.sides[i].knee)>5);
    if(id!=='cross') assert.ok(a.sides[i].hand.z*b.sides[i].hand.z<0);
  }
});
test('il controllo sul caricamento non toglie punti e rimanda al polso corretto',()=>{
  const rows=trace({low:true});
  rows[6].points[15].x=.66;
  const found=detect(rows);
  const hook=judgeSequence(['jab','cross','hook'],found).moves[2];
  const check=hook.issues.find(i=>i.key==='load');
  assert.equal(check.pts,0);
  assert.equal(evidenceFor({...hook.gesture, side:'L'},check,rows).index,6);
  assert.equal(hook.score,100);
});
test('un polso basso dopo il gancio richiede anche il gomito basso e visibile',()=>{
  const rows=trace({low:true});
  const ev={peakVec:[.02,.35],reach:.36,S:'L',peakT:rows[6].t};
  assert.equal(loweredAfterHook(rows.slice(5,7),ev,1),true);
  assert.equal(loweredAfterHook(rows,ev,1),false);
  rows[6].points[13].visibility=0;
  assert.equal(loweredAfterHook(rows.slice(5,7),ev,1),false);
});
test('la mano corretta da sola non certifica il gancio e una pausa non unisce colpi',()=>{
  const g={kind:'strike',limb:'arm',side:'lead',S:'L',start:100,end:510,peakT:200,reason:'return'};
  assert.notEqual(judgeSequence(['hook'],[g]).moves[0].status,'ok');
  const tracker=createHookTracker('L');
  for (const [i,row] of trace().entries()){
    if(i===7)tracker.reset();
    assert.equal(tracker.push(row,1,1),null);
  }
});
test('guardia obliqua, avampiede stabile e tallone verso l’esterno sul colpo',()=>{
  const base=rigPose({}).sides;
  assert.ok(base[0].footAngle<0 && base[1].footAngle<base[0].footAngle);
  assert.ok(base[1].foot.y>base[0].foot.y);
  for (const [id,i] of [['cross',1],['hook',0]]) {
    const keys=comboKeys([id]), start=timelineDuration(keys.slice(0,2));
    const at=t=>rigPose(sampleKeys(keys,t)).sides[i];
    const peak=at(start+keys[2].move), rest=at(timelineDuration(keys));
    const heel=s=>s.foot.z-7*Math.sin(s.footAngle*Math.PI/180);
    assert.ok((heel(peak)-heel(base[i]))*base[i].side>5);
    assert.ok(peak.foot.y>base[i].foot.y+2);
    assert.ok(rest.foot.distanceTo(base[i].foot)<.001);
    assert.equal(rest.footAngle,base[i].footAngle);
  }
});

function pairs(rows,lead='L') {
  const tracker=createHookTracker(lead);
  const sign=Math.sign(rows[0].points[11].x-rows[0].points[12].x);
  return rows.flatMap(row=>{
    tracker.push(row,1,sign);
    return tracker.pair(1)||[];
  });
}
test('diretti frontali con polso che si ferma al centro, ordine e picchi separati',()=>{
  for (const lead of ['L','R']) for (const mirror of [true,false]) {
    const rows=trace({lead,mirror}).slice(0,8);
    const wrist=lead==='L'?15:16;
    for(const i of [2,3]) {
      rows[i].points[wrist].x=.5;
      rows[i].points[wrist].y=.31;
    }
    const result=pairs(rows,lead);
    assert.deepEqual(result.map(g=>g.side),['lead','rear']);
    assert.ok(result[0].peakT<result[1].peakT);
    assert.ok(result.every(g=>g.speed==null && !teachSample('jab',g)));
  }
});
test('guardia fissa, braccia simultanee, occlusioni e gesto troncato non producono una coppia',()=>{
  for (const mode of ['guardia','insieme','singolo','coperto','ritardo','taglio','senza rientro']) {
    const rows=trace().slice(0,8);
    if(mode==='guardia') for (const row of rows) row.points=rows[0].points;
    if(mode==='insieme') for(const i of [2,3]) for (const j of [14,16]) rows[i].points[j]=rows[5].points[j];
    if(mode==='singolo') rows[3].points=rows[0].points;
    if(mode==='coperto') rows[4].points[16].visibility=.1;
    if(mode==='ritardo') for (const row of rows.slice(4)) row.t+=400;
    if(mode==='taglio') rows.splice(0,2);
    if(mode==='senza rientro') rows.pop();
    assert.deepEqual(pairs(rows),[],mode);
  }
});
test('rientro lento del gancio richiede anche il ritorno di spalla e gomito',()=>{
  const rows=trace({step:100});
  rows.splice(10,0,...[10,11,12].map(i=>({t:i*100,points:rows[10].points})));
  rows.slice(13).forEach(r=>{r.t+=300;});
  assert.equal(detect(rows).at(-1)?.kind,'hook');
  for(const row of rows.slice(14)) row.points[13].x=rows[9].points[13].x;
  assert.deepEqual(detect(rows),[]);
});
