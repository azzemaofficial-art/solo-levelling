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
