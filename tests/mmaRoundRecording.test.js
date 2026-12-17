import test from 'node:test';
import assert from 'node:assert/strict';
import {roundCoverage,startCameraVideo} from '../lib/mmaRoundRecording.js';

const stream={ getVideoTracks:()=>[{readyState:'live'}], getAudioTracks:()=>[] };
class FakeRecorder {
  static isTypeSupported=t=>t==='video/mp4';
  constructor(input,{mimeType}) { this.mimeType=mimeType;assert.equal(input,stream); }
  send(data) { this.ondataavailable({data:new Blob([data],{type:this.mimeType})}); }
  start(interval) { this.state='recording';assert.ok(interval>0);this.send('inizio');this.send('');this.send('centro'); }
  stop(){this.state='inactive';queueMicrotask(()=>{this.send('fine');this.onstop()});}
}

test('round · assembla anche l’ultimo blocco asincrono, una sola volta',async()=>{
  const r=startCameraVideo(stream,()=>assert.fail(),FakeRecorder);
  const a=r.stop(),b=r.stop();
  assert.equal(a,b);
  const movie=await a;
  assert.equal(movie.type,'video/mp4');
  assert.equal(movie.incomplete,false);
  assert.equal(new TextDecoder().decode(movie.bytes),'iniziocentrofine');
});
test('round · camera mancante, audio e registratore indisponibile non catturano',()=>{
  assert.equal(startCameraVideo(null,null,FakeRecorder),null);
  assert.equal(startCameraVideo({...stream,getAudioTracks:()=>[{}]},null,FakeRecorder),null);
  assert.equal(startCameraVideo(stream,null,null),null);
  assert.equal(startCameraVideo(stream,null,class { constructor(){throw Error()} }),null);
});
test('round · prova un altro formato e segnala un video interrotto',async()=>{
  let warnings=0;
  class Fallback extends FakeRecorder {
    static isTypeSupported=()=>true;
    constructor(input,opts){if(opts.mimeType==='video/mp4')throw Error();super(input,opts)}
    stop(){this.onerror();super.stop()}
  }
  const r=startCameraVideo(stream,()=>warnings++,Fallback);
  const result=await r.stop();
  assert.equal(result.type,'video/webm');
  assert.equal(result.incomplete,true);
  assert.equal(warnings,1);
});
test('round · la copertura comprende inizio, fine e intervalli senza punti visibili',()=>{
  const frame=t=>({t,points:[[300,400,91]]});
  const all=Array.from({length:3001},(_,i)=>frame(i*100));
  assert.deepEqual(roundCoverage(all,300000),{clear:3001,gap:100});
  assert.deepEqual(roundCoverage([frame(200),{t:800,points:[[200,400,11]]},frame(2020)],2400),{clear:2,gap:1820});
  assert.deepEqual(roundCoverage([],6500),{clear:0,gap:6500});
});
