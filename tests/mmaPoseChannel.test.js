import test from 'node:test';
import assert from 'node:assert/strict';
import { analysisInterval, createPoseChannel, waitingSince } from '../lib/mmaPoseChannel.js';
import { createCameraRecovery, watchCameraPreview } from '../lib/cameraPreview.js';

function setup() {
  const calls = [], workers = [];
  let time = 0;
  const channel = createPoseChannel({
    now:()=>time, liteOnly:false,
    create:()=>{
      const worker = {
        terminate(){ this.ended=true; },
        postMessage({liteOnly}){ this.liteOnly=liteOnly; },
        send(type) { this.onmessage?.({data:{type,message:'fallito'}}); }
      };
      workers.push(worker); return worker;
    },
    onData:d=>calls.push(d.type), onReset:()=>calls.push('reset'), onFail:m=>calls.push(m),
  });
  channel.start();
  return {calls,workers,channel,tick:ms=>{time+=ms;}};
}

test('analisi bloccata, un solo riavvio lite e nessuna risposta del vecchio worker',()=>{
  const {channel,calls,workers}=setup();
  const first=workers[0];
  const late=first.onmessage;
  assert.equal(channel.active(),null);
  first.send('ready'); first.send('ready');
  assert.equal(channel.active(), first);
  channel.retry('timeout');
  assert.ok(first.ended); assert.equal(workers[1].liteOnly,true);
  assert.equal(channel.active(),null);
  late({data:{type:'pose'}});
  workers[1].send('ready'); workers[1].send('pose');
  assert.deepEqual(calls,['ready','reset','ready','pose']);
  channel.stop(); channel.retry('timeout');
  assert.equal(workers.length,2);
  assert.equal(channel.active(),null); assert.ok(workers[1].ended);
});

test('errore di avvio e ricaduta ravvicinata non creano cicli di download',()=>{
  const a=setup(); a.workers[0].send('error');
  assert.deepEqual(a.calls,['fallito']); assert.equal(a.workers.length,1);
  const b=setup(); b.workers[0].send('ready'); b.workers[0].send('error');
  b.workers[1].send('ready'); b.tick(9000); b.channel.retry('timeout');
  assert.equal(b.calls.at(-1),'timeout'); assert.equal(b.workers.length,2);
  const c=setup(); c.workers[0].send('ready'); c.channel.retry('timeout');
  c.workers[1].send('ready'); c.tick(31000); c.channel.retry('timeout');
  assert.equal(c.workers.length,3); assert.equal(c.calls.at(-1),'reset');
});

test('frequenza delle combo adeguata al tempo di analisi del telefono',()=>{
  assert.equal(analysisInterval(33,true,22),33);
  assert.equal(analysisInterval(33,true,40),60);
  assert.equal(analysisInterval(33,true,86),90);
  assert.equal(analysisInterval(95,true,28),95);
  assert.equal(analysisInterval(33,false,96),33);
});

test('anteprima congelata, un riaggancio automatico e poi azione manuale fino a nuovi fotogrammi',t=>{
  let now=0, check, plays=0;
  t.mock.method(performance,'now',()=>now);
  t.mock.method(globalThis,'setInterval',fn=>{check=fn;return 1;});
  t.mock.method(globalThis,'clearInterval',()=>{});
  const old=globalThis.document;globalThis.document=new EventTarget();
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document;});
  const track=new EventTarget(), stream={getVideoTracks:()=>[track]};
  const video=Object.assign(new EventTarget(),{currentTime:0,paused:false,play:async()=>{plays++;}});
  const states=[], preview=watchCameraPreview(video,stream,s=>states.push(s));
  now=1500; check(); assert.equal(plays,2); assert.equal(video.srcObject,stream);
  now=3200; check(); now=6500;check(); assert.equal(plays,2);assert.equal(states.at(-1),'stalled');
  video.currentTime=1; check(); assert.equal(states.at(-1),'');
  globalThis.document.hidden=true; now=10000;check(); assert.equal(plays,2);
  globalThis.document.hidden=false;globalThis.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(plays,3); preview.close(); now=15000; check();assert.equal(plays,3);
});

test('la pagina ferma non conta come ritardo del rilevatore, un rilevatore bloccato sì',()=>{
  assert.equal(waitingSince(1000,1040,4100),4100); // pagina ferma 3 s: l'attesa riparte
  assert.equal(waitingSince(1000,3480,3500),1000); // pagina attiva: i 2,5 s sono del rilevatore
});

test('camera congelata, una sola riapertura e nessuna traccia orfana',async()=>{
  let now=0, opened=0, live=true, finish;
  const made=[], replaced=[];
  const recover=createCameraRecovery({
    now:()=>now, isCurrent:()=>live, replace:s=>replaced.push(s),
    open:()=>{ opened++; return new Promise((resolve,reject)=>{finish={resolve,reject};}); },
  });
  const stream=()=>{ const track={stop(){this.stopped=true;}}, s={getTracks:()=>[track],track}; made.push(s); return s; };
  const first=recover();
  assert.equal(await recover(),true); assert.equal(opened,1);
  finish.resolve(stream()); assert.equal(await first,true); assert.deepEqual(replaced,[made[0]]);
  now=5000; assert.equal(await recover(),false); assert.equal(opened,1);
  now=21000; const denied=recover(); finish.reject(new Error('occupata')); assert.equal(await denied,false);
  now=42000; const late=recover(); live=false; finish.resolve(stream()); await late;
  assert.equal(replaced.length,1); assert.ok(made[1].track.stopped);
});
