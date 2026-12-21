import test from 'node:test';
import assert from 'node:assert/strict';
import { readSessionTimer, toggleTimer, secondsLeft, extraRest } from '../src/utils/sessionTimer.js';

test('il recupero può fermarsi e riprendere anche dopo una riapertura',()=>{
  const start={until:130000,total:120,rest:true};
  assert.equal(secondsLeft(start,10200),120);
  const paused=toggleTimer(start,30500);
  const saved={step:2,timer:extraRest(paused),id:'21-A'};
  assert.equal(secondsLeft(saved.timer,560000),130);
  const opened=readSessionTimer(saved,'21-A',10,560000);
  assert.deepEqual(opened,{step:2,timer:saved.timer});
  assert.equal(secondsLeft(toggleTimer(opened.timer,560000),590000),100);
  assert.equal(extraRest(start).until,160000);
});

test('la pausa rispetta la giornata, la variante, la fine e il timer cardio',()=>{
  const cardio={until:905000,total:900,rest:false};
  const saved={id:'21-A',timer:cardio,step:15};
  assert.equal(extraRest(cardio),cardio);
  assert.deepEqual(readSessionTimer(saved,'21-B',16,15000),{step:0,timer:null});
  assert.deepEqual(readSessionTimer(saved,'21-A',12,15000),{step:0,timer:null});
  assert.deepEqual(readSessionTimer(saved,'21-A',16,905001),{step:15,timer:null});
  assert.equal(secondsLeft(cardio,905500),0);
});
