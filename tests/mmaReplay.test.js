import test from 'node:test';
import assert from 'node:assert/strict';
import {packFrame,armAt,feedbackPacket,reviewCounts,weekOf} from '../lib/mmaReplay.js';
import {weeklyReview} from '../scripts/punch-training/revisione-settimanale.mjs';

test('il replay usa il formato della ripresa e scarta un polso coperto',()=>{
  const points=Array(33).fill(null);
  for(const [id,x,y] of [[11,.5,.2],[13,.5,.5],[15,.7,.5]])points[id]={x,y,visibility:.98};
  const frame=packFrame({t:1025,points},1000);
  assert.equal(frame.t,25);
  assert.equal(armAt(frame,'L',16/9).angle,90);
  points[15].visibility=.1;
  assert.equal(armAt(packFrame({t:0,points},0),'L',16/9).angle,null);
});

test('la revisione settimanale prende l’ultima versione e il feedback contiene solo lo scheletro',()=>{
  const at=new Date(2026,11,2,17).getTime(), week=weekOf(at);
  assert.equal(week,'2026-11-30');
  assert.equal(weekOf(new Date(2026,11,6,23,59)),week);
  const rep={id:'r',session:'s',at,marks:[{issues:[{key:'guard'}]},{issues:[{key:'guard'}]}],count:100,feedback:{note:'polso coperto'}};
  const frames=Array.from({length:100},(_,t)=>({t,points:[null],photo:'private image'}));
  const f={frame:40,side:'L',joint:'Polso',note:'coperto',point:[350,455]};
  const packet=feedbackPacket(rep,frames,f);
  assert.equal(packet.frames.length,49);
  assert.equal(packet.from+24,40);
  assert.deepEqual(packet.frames[24],{t:40,points:[null]});
  assert.ok(!JSON.stringify(packet).includes('private image'));
  const counts=reviewCounts([rep]);
  assert.equal(counts.issues.guard,1);
  const session={id:'s',type:'session',at,counts,effort:6};
  const out=weeklyReview([{...packet,revision:2},{...packet,revision:1},session,{...session,effort:5,revision:3},{...session,at:at-7*86400000}],week);
  assert.equal(out.annotations.length,1);
  assert.equal(out.sessions.length,1);
  assert.equal(out.sessions[0].effort,5);
  assert.equal(out.repetitions,1);
});
