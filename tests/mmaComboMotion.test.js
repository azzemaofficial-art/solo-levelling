import test from 'node:test';
import assert from 'node:assert/strict';
import { framingCue, missingBodyParts, movementFocus, reviewComboMotion } from '../lib/mmaComboMotion.js';
import { EXPECT } from '../lib/mmaComboJudge.js';
import { MOVES, comboKeys } from '../src/data/mmaMoves.js';
import { COMBOS } from '../src/data/mmaCombos.js';
import { POSES } from '../src/mma/skeleton.js';
import { comboVideos } from '../src/data/mmaComboVideos.js';

test('ogni combo ha video e disegni per ogni passaggio nelle due guardie', () => {
  for (const combo of COMBOS) {
    for (const stance of ['orthodox','southpaw']) {
      const clips = comboVideos(combo, stance);
      assert.equal(new Set(clips.map(c=>c.id)).size, clips.length);
      for (const c of clips) {
        assert.match(c.id, /^[\w-]{11}$/);
        assert.ok(c.label && c.channel);
        if (c.end) assert.ok(c.start >= 0 && c.start < c.end);
      }
      const keys = comboKeys(combo.moves);
      combo.moves.forEach((id,index) => {
        assert.ok(clips.some(c=>c.moves.includes(id)), combo.id+' '+id);
        const poses = keys.filter(k=>k.tag===index).map(k=>POSES[k.pose]);
        assert.ok(!poses.includes(undefined) && new Set(poses).size >= 3, id);
      });
    }
  }
  assert.notEqual(...['orthodox','southpaw'].map(s=>comboVideos(COMBOS.find(c=>c.id==='1-2-5-2'),s)[0].id));
});

function frame(t) {
  const x = t/200;
  const points = [];
  const set = (i,x,y) => { points[i]={x,y,visibility:.99}; };
  set(0,.5,.1);
  for (const i of [0,1]) {
    const side = i===0 ? -1 : 1;
    set(11+i,.5+.13*side,.22+.04*x*i);
    set(13+i,.5+.2*side,.33);
    set(15+i,.5+.17*side,.22);
    set(23+i,.5+.1*side+.04*x,.5+.02*x*i);
    set(25+i,.5+.15*side,.68);
    set(27+i,.5+.2*side,.86);
    set(29+i,.5+.2*side,.9);
    set(31+i,.5+.28*side,.9-.04*x*i);
  }
  return {t,points};
}
const series = () => [0,50,100,150,200].map(frame);
const move = id => ({id,expected:EXPECT[id],status:EXPECT[id].kind==='guided'?'guided':'ok',gesture:{start:0,end:200}});
const values = (id,frames=series(),aspect=1,stance='orthodox') =>
  Object.fromEntries(reviewComboMotion([move(id)],frames,aspect,stance)[0].metrics.map(m=>[m.key,m.value]));

test('il coach ha un obiettivo per ogni movimento e non misura i gesti guidati o incerti', () => {
  for (const id of Object.keys(MOVES)) {
    assert.ok(EXPECT[id] && movementFocus(EXPECT[id]),id);
    const metrics = Object.values(values(id));
    if (['doubleLeg','sprawl'].includes(id)) assert.deepEqual(metrics,[]);
    else assert.ok(metrics.length && metrics.every(Number.isFinite),id);
  }
  for(const status of ['partial','missing']) {
    assert.deepEqual(reviewComboMotion([{...move('jab'),status}],series(),1,'orthodox')[0].metrics,[]);
  }
});

test('il report misura separatamente le inclinazioni 2D e lo spostamento del bacino', () => {
  const r = values('cross');
  assert.equal(r.shoulders,9);
  assert.equal(r.hips,6);
  assert.equal(r.pelvis,15);
  assert.equal(r.foot0,0);
  assert.equal(r.foot1,27);
  assert.ok(values('cross',series(),.6).shoulders > r.shoulders);
  assert.equal(values('cross',[frame(-50), ...series(), frame(270)]).foot1,r.foot1);
  assert.ok('elbow1' in r);
  assert.ok('elbow0' in values('cross',series(),1,'southpaw'));
  assert.ok('foot0' in values('bodyKick'));
  assert.ok('foot1' in values('bodyKick',series(),1,'southpaw'));
  assert.ok('head' in values('roll'));
});

test('talloni mancanti, dita fuori quadro e articolazioni sovrapposte non diventano zeri', () => {
  const frames=series();
  assert.deepEqual(missingBodyParts(frames[0].points),[]);
  for (const {points} of frames) {
    points[32].y=1.1;
    points[29].visibility=.2;
    points[23]=points[24];
  }
  assert.deepEqual(missingBodyParts(frames[0].points),['Talloni e punte']);
  const r=values('jab',frames);
  assert.equal(r.foot0,null);
  assert.equal(r.foot1,null);
  assert.equal(r.hips,null);
  assert.equal(r.shoulders,9);
  assert.ok(missingBodyParts([]).includes('Anche e bacino'));
});

test('il report scarta buchi, salti, ritagli e campioni troppo brevi senza penalizzare altri punti', () => {
  const hidden=series();
  hidden[2].points[11].visibility=.01;
  hidden[3].points[11].visibility=.01;
  for (const r of [values('jab',hidden),values('jab',series(),0),values('jab',[frame(0),frame(160),frame(200)]),values('jab',[frame(0),frame(30),frame(60)])]) {
    assert.ok(Object.values(r).every(v=>v===null));
  }
  const jump=series();
  jump[2].points[27].x=.9;
  assert.equal(values('jab',jump).ankle0,null);
  assert.equal(values('jab',jump).shoulders,9);
});

test('un punto perso per un solo istante non genera un richiamo, una scarpa coperta sì',()=>{
  const frames=series();
  frames[0].points[29].visibility=0;
  assert.equal(framingCue(frames,1),'');
  for(const f of frames) f.points[32]=f.points[30];
  assert.match(framingCue(frames,1),/scarpe/);
  for(const f of frames) f.points[11].x=-1;
  assert.match(framingCue(frames,1),/spalle/);
});

test('nessuna stima sul lato sbagliato o su un gesto interrotto',()=>{
  for (const extra of [{side:'lead'},{reason:'gap'},{unsure:true}]) {
    const m=move('cross');
    Object.assign(m.gesture,extra);
    assert.deepEqual(reviewComboMotion([m],series(),1,'orthodox')[0].metrics,[]);
  }
});
