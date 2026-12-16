import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { archiveDay, comboReport, dayData } from '../scripts/punch-training/mercoledi.mjs';

const day='2026-12-16';
const clip={session:Date.parse('2026-12-15T23:15:00Z'),rep:2,combo:'1-2',series:'a',
  ts:'2026-12-17T10:00:00Z', expected:['jab','cross'], coach:{st:['ok','partial'],is:[[],['guard']]},
  motion:[{turns:{left:{degrees:15},right:{degrees:null,part:'tallone'}}}]};

test('mercoledì in Italia, invio tardivo, voto più recente e filtri',()=>{
  const data=dayData(day,[{...clip,ok:false,revision:clip.session+500,wrong:[1]},{...clip,revision:clip.session+200},
    {...clip,session:clip.session-1800000},{...clip,session:clip.session+86400000},{...clip,rep:3,src:'round'}],
    [{id:'a',mode:'combo',at:clip.session,type:'session',counts:{reps:1}},
      {id:'a',mode:'round',at:clip.session,type:'session',counts:{reps:5}}]);
  const report=comboReport(data);
  assert.equal(report.repetitions,1);
  assert.equal(report.recordedReps,1);
  assert.equal(report.series[0].registeredReps,1);
  assert.equal(report.series[0].movements.cross.disputed,1);
  assert.equal(report.series[0].turns.left.medianDegrees,15);
  assert.equal(report.series[0].turns.right.missing.tallone,1);
  assert.equal(report.series[0].turns.right.medianDegrees,null);
  assert.equal(report.series[0].unavailable,1);
});

test('anche con ora legale vale il giorno di Roma e non quello di ricezione',()=>{
  const summer={...clip,session:Date.parse('2026-06-02T22:15:00Z')};
  assert.equal(dayData('2026-06-03',[summer]).items.length,1);
  assert.equal(dayData('2026-06-02',[summer]).items.length,0);
});

test('copie verificate, senza sovrascrivere in caso di ritardo o registro vuoto',async()=>{
  const tmp=await mkdtemp(join(tmpdir(),'solo-combo-'));
  const dir=pathToFileURL(tmp+'/');
  try{
    assert.equal((await archiveDay(dayData(day,[]),dir)).archive,'empty');
    assert.equal((await archiveDay(dayData(day,[clip]),dir)).archive,'saved');
    assert.equal((await archiveDay(dayData(day,[clip]),dir)).archive,'unchanged');
    const later=await archiveDay(dayData(day,[{...clip,rep:3}]),dir);
    assert.equal(later.data.items.length,2);
    assert.equal((await archiveDay(dayData(day,[]),dir)).data.items.length,2);
    assert.equal((await readdir(dir)).length,2);
  }finally{await rm(tmp,{recursive:true});}
});
