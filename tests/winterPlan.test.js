import test from 'node:test';
import assert from 'node:assert/strict';
import { weekMonday, weekDates, planWeekIndex, trainingWeekIndex } from '../src/utils/planWeeks.js';
import { weekPlan } from '../lib/mmaFighterPath.js';
import { fridayPlan } from '../lib/mmaFriday.js';
import { trainingDays } from '../src/data/cutPlan.js';
import { cutTrainingForWeek, personalSessionForDate } from '../src/data/cutTrainingWeek.js';
import { videosFor } from '../src/data/exerciseVideos.js';
import { sessionCards, weekPanels, weekScore } from '../src/utils/comic.js';
import { liftFor, recordLift } from '../src/utils/liftMemory.js';
import { manualKey, checkedBlocks, fridayChecklist } from '../lib/mmaChecklist.js';
import { updateCutSnapshot } from '../src/utils/cutSync.js';

const build=(n,light=-1,personal=true)=>{
  const dates=weekDates(n-1);
  const mma=weekPlan({},+weekMonday(n-1),undefined,'standard',personal);
  const days=cutTrainingForWeek(trainingDays,mma,light,personal,fridayPlan(dates[4]));
  return {dates,days,mma};
};

test('sei settimane complete. Quattro sedute distinte, due lezioni, domenica libera e nessuna superserie',()=>{
  for (let week=13;week<=18;week++) {
    const {dates,days,mma}=build(week);
    assert.deepEqual(days.map(d=>d.type),['strength','strength','mma','strength','mma','strength','recovery']);
    assert.equal(weekScore(weekPanels([],days,week-1)).planned,6);
    assert.equal(mma.week,week); assert.ok(!mma.ended);
    for(const block of mma.blocks) {
      if(block.weekKey) assert.equal(block.weekKey,dates[0]);
      const phase=block.mat || block.conditioning || block.shadow;
      if(phase) assert.equal(phase.week,week);
    }
    for (const i of [0,1,2,3,4,5]) {
      const session=days[i], telegram=personalSessionForDate(dates[i]);
      assert.equal(session.short,telegram.short);
      assert.equal(session.duration,telegram.duration);
      if (i!==4) assert.equal(telegram.weekIndex,week-1);
      if (session.weeklyMma) continue;
      assert.doesNotMatch(JSON.stringify(session),/superserie|calcio/i);
      const cards=sessionCards(session.exercises);
      assert.equal(cards.at(-1).seconds,session.cardio*60);
      assert.equal(cards.length,session.sets+3);
      assert.ok(session.exercises.every(([name])=>videosFor(name).length>0));
      for (let c=0;c<cards.length;c++) {
        const card=cards[c];
        if(card.set>1) assert.equal(cards[c-1].name,card.name);
        if(card.set<card.sets) assert.equal(card.rest,card.info.rest);
        if(week===16) assert.ok(card.sets<=2);
      }
      const light=build(week,i).days[i];
      assert.ok(light.sets<session.sets && light.cardio<=session.cardio);
      assert.ok(!build(week,-1,false).days[0].winter);
    }
  }
});

test('la finestra vale solo dal 21 dicembre al 31 gennaio e le date non si sovrappongono a cibo e storico',()=>{
  assert.equal(weekDates(12)[0],'2026-12-21');
  assert.equal(weekDates(17)[6],'2027-01-31');
  assert.equal(planWeekIndex(new Date(2027,0,31)),15);
  assert.equal(trainingWeekIndex(new Date(2027,0,31)),17);
  assert.equal(trainingWeekIndex(new Date(2027,1,1)),18);
  assert.equal(personalSessionForDate('2026-12-14'),null);
  assert.equal(personalSessionForDate('2027-02-01'),null);
  const name='Stacco rumeno manubri',tue={day:1,week:13,currentWeek:13},sat={...tue,day:5};
  const before={liftWeeks:{12:{[name]:'10 kg'}}};
  assert.equal(liftFor(before,tue,name).kg,'10');
  const first=recordLift(before,tue,name,'12 kg');
  assert.equal(liftFor(first,sat,name).kg,'12');
  const second=recordLift(first,sat,name,'14 kg');
  assert.equal(liftFor(second,tue,name).kg,'12');
  assert.equal(liftFor(second,{...tue,week:14},name).kg,'14');
});

test('spunta manuale isolata per giorno e profilo, annullabile e senza falsare la prova misurata',()=>{
  const keys=(owner,day)=>b=>manualKey(owner,day,'wednesday',b.id);
  const k=keys('a','2026-12-21'), blocks=[{id:'one'},{id:'two'}], checks={[k(blocks[0])]:'skipped'};
  const apply=(f=k,measured=[false,false])=>checkedBlocks(blocks,measured,checks,f);
  assert.equal(apply().next,1);
  assert.equal(apply(keys('a','2026-12-28')).next,0);
  assert.equal(apply(keys('b','2026-12-21')).next,0);
  assert.equal(apply(k,[true,false]).manual[0],false);
  const result=updateCutSnapshot({}, {mmaChecks:checks}, {mmaChecks:{other:'skipped'}});
  assert.equal(result.mmaChecks.other,'skipped');
  checks[k(blocks[0])]=false;
  assert.equal(apply().next,0);
});

test('venerdì elimina solo i round selezionati e i loro recuperi, senza rinumerare i replay',()=>{
  const p=fridayPlan('2026-12-25');
  const initial=fridayChecklist(p,{},'owner');
  assert.equal(initial.totalSec,p.totalSec);
  const checks=Object.fromEntries(initial.list.filter(x=>[1,3,4,8].includes(x.round)).map(x=>[x.key,'skipped']));
  const reduced=fridayChecklist(p,checks,'owner');
  assert.deepEqual(reduced.steps.filter(x=>x.phase==='work').map(x=>x.round),[2,5,6,7]);
  assert.equal(reduced.steps.filter(x=>x.phase==='rest').length,3);
  assert.equal(reduced.totalSec,p.totalSec-4*(p.sec+p.rest));
  assert.equal(fridayChecklist(p,checks,'other').pending,initial.pending);
  assert.equal(fridayChecklist(p,Object.fromEntries(initial.list.map(x=>[x.key,'timed'])),'owner').steps.length,0);
});
