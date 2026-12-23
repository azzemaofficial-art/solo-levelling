import test from 'node:test';
import assert from 'node:assert/strict';
import { watchCameraPreview } from '../lib/cameraPreview.js';
import { describeCapture } from '../lib/armVisibility.js';

test('il video riprende sulla stessa traccia dopo un blocco e rimuove i listener alla chiusura',async t=>{
  const doc = new EventTarget();
  t.mock.method(globalThis,'setInterval',()=>1);
  t.mock.method(globalThis,'clearInterval',()=>{});
  const old=globalThis.document;globalThis.document=doc;
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document;});
  let attempts=0;
  const track=new EventTarget(), stream={getVideoTracks:()=>[track]};
  const video=Object.assign(new EventTarget(),{currentTime:0,play:async()=>{
    if (++attempts===1) throw Object.assign(new Error(),{name:'NotAllowedError'});
  }});
  const states=[], preview=watchCameraPreview(video,stream,s=>states.push(s));
  await Promise.resolve();
  assert.equal(states.at(-1),'blocked');
  await preview.play();video.currentTime=1;video.dispatchEvent(new Event('timeupdate'));
  assert.equal(states.at(-1),'');
  track.muted=true;track.dispatchEvent(new Event('mute'));assert.equal(states.at(-1),'muted');
  track.muted=false;track.dispatchEvent(new Event('unmute'));
  assert.equal(attempts,3);assert.equal(video.srcObject,stream);
  preview.close(); track.dispatchEvent(new Event('unmute'));
  assert.equal(attempts,3);assert.equal(video.srcObject,null);
});

test('la nota sulla ripresa distingue i punti incerti dai fotogrammi mancanti',()=>{
  const text=describeCapture([{t:0,points:[]},{t:202,points:[]}],1);
  assert.match(text,/In 2 fotogrammi/);assert.match(text,/202 ms/);
});

function cameraFixture(t) {
  const previous=globalThis.document;
  globalThis.document=new EventTarget();
  t.after(()=>{
    preview.close();
    if (previous) globalThis.document=previous;
    else delete globalThis.document;
  });
  let now=0,tick,plays=0,frames=0;
  t.mock.method(globalThis,'setInterval',fn=>{tick=fn;return 101;});
  t.mock.method(globalThis,'clearInterval',()=>{});
  t.mock.method(performance,'now',()=>now);
  const track=new EventTarget();
  const stream={getVideoTracks:()=>[track]};
  const video=Object.assign(new EventTarget(),{
    currentTime:0,paused:false,
    getVideoPlaybackQuality:()=>({totalVideoFrames:frames}),
    play:async()=>{plays++;},
  });
  const states=[];
  const preview=watchCameraPreview(video,stream,s=>states.push(s));
  function advance(ms,n=frames) {
    now+=ms; video.currentTime+=ms/1000; frames=n; tick();
    return states.at(-1);
  }
  return {advance,preview,video,plays:()=>plays};
}

test('orologio che avanza e immagini ferme, il vecchio fotogramma ripresentato non sblocca la camera',t=>{
  const {advance,preview,plays}=cameraFixture(t);
  advance(100,5);
  advance(1401);
  assert.equal(plays(),2);
  assert.equal(preview.canRead(),false);
  preview.presented();
  advance(700,1);
  assert.equal(preview.canRead(),false);
  assert.equal(advance(950),'stalled');
  assert.equal(advance(700,2),'');
  assert.equal(preview.canRead(),true);
});

test('la consegna di immagini può riprendere anche se il browser ha azzerato il contatore',t=>{
  const {advance,preview}=cameraFixture(t);
  advance(200,24);
  advance(1410);
  preview.presented();advance(400,0);
  assert.equal(preview.canRead(),false);
  preview.presented();
  assert.equal(preview.canRead(),true);
  assert.equal(advance(200,0),'');
  assert.equal(advance(600,15),'');
});

test('browser senza conteggio, ripresa dopo il ritorno in primo piano e timer rimosso',t=>{
  const {advance,preview,video,plays}=cameraFixture(t);
  video.getVideoPlaybackQuality=undefined;
  for(let i=0;i<5;i++) assert.equal(advance(720),'');
  assert.equal(plays(),1);
  document.hidden=true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(plays(),1);
  document.hidden=false;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(plays(),2);
  preview.close();
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(plays(),2);
});
