import test from 'node:test';
import assert from 'node:assert/strict';
import { skeletonDrawing } from '../lib/mmaSkeletonDrawing.js';
import { createPoseView } from '../lib/poseView.js';
import { CLIP_JOINTS } from '../lib/mmaClips.js';

const point=(x,y)=>({x,y,visibility:1});
function guard() {
  const p=[];
  p[0]=point(.5,.12);
  for(const [i,x,y] of [[7,.45,.12],[11,.38,.25],[13,.32,.38],[15,.42,.18],[17,.4,.15],
      [19,.43,.14],[21,.45,.16],[23,.43,.55],[25,.39,.71],[27,.35,.9],[29,.367,.94],[31,.27,.95]]) {
    p[i]=point(x,y);
    p[i+1]=point(1-x,y);
  }
  return p;
}
const draw=(p,mirror=false,live=false)=>skeletonDrawing(p,480,640,mirror,live);
const hands=picture=>picture.paths.filter(item=>item.fill===.24);
test('specchio selfie sulla stessa coordinata per mano, piedi, busto e testa',()=>{
  const p=guard(), normal=draw(p),mirror=draw(p,true);
  assert.equal(hands(normal).length,2);
  assert.ok(normal.paths.some(line=>line.vertices.length===13));
  assert.equal(normal.dots.length,mirror.dots.length);
  normal.dots.forEach(({point:q},i)=>{
    const target=mirror.dots[i].point;
    assert.ok(Math.abs(q.x+target.x-480)<1e-5);
    assert.equal(q.y,target.y);
  });
  assert.equal(hands(normal)[0].vertices[0].x,p[15].x*480);
  assert.equal(hands(normal)[0].vertices[0].y,p[15].y*640);
});

test('mani incrociate, punti coperti, fuori campo e clip storiche senza dita',()=>{
  const p=guard();
  p[16]=point(.425,.18);
  assert.equal(hands(draw(p)).length,0);
  const historic=guard().map((p,i)=>CLIP_JOINTS.includes(i)?p:null);
  assert.equal(hands(draw(historic)).length,0);
  assert.equal(draw(historic).paths.filter(v=>v.fill===.18 && v.vertices.length===3).length,2);
  const weak=guard();
  weak[15].observed=.5;
  assert.equal(hands(draw(weak,false,true)).length,1);
  assert.equal(draw(weak,false,true).paths.filter(l=>l.dash).length,1);
  weak[15].observed=.3;
  const absent=draw(weak,false,true);
  assert.equal(absent.paths.filter(l=>l.dash).length,0);
  assert.ok(!absent.dots.some(d=>d.point.x===weak[15].x*480 && d.point.y===weak[15].y*640));
  weak[16].x=NaN;
  assert.equal(hands(draw(weak)).length,0);
  for(const path of draw(weak).paths) for(const {x,y} of path.vertices) assert.ok(Number.isFinite(x+y));
});

test('proiezione breve delle mani rapide, senza modificare dati, gambe o punti lenti',()=>{
  const p=guard(),q=guard();
  q[15].x+=.09; q[25].x+=.09; q[14].x+=.001;
  const original=structuredClone(q);
  const sample=quickArms=>{
    const v=createPoseView({quickArms,follow:0});
    v.push(p,1);v.frame(1);v.push(q,41);
    return v.frame(86);
  };
  const old=sample(false), current=sample(true);
  assert.ok(current[15].x>=q[15].x && current[15].x<old[15].x);
  assert.equal(current[25].x,old[25].x);
  assert.equal(current[14].x,old[14].x);
  assert.deepEqual(q,original);
});
