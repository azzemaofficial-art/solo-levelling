import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceGuidedClock, comparableBaseline, conditioningPlan, initialGuidedClock, weeklyRecommendation } from '../lib/weeklyConditioning.js';
import { weekPlan } from '../lib/mmaFighterPath.js';
import { cutTrainingForWeek, previousLift, unicaStrengthForDate } from '../src/data/cutTrainingWeek.js';
import { trainingDays } from '../src/data/cutPlan.js';
import { videosFor } from '../src/data/exerciseVideos.js';
import { EMANUELE_CHAT_ID, ALESSANDRO_CHAT_ID } from '../src/utils/fuelPlan.js';
import { morningText, trainingText } from '../lib/cutReminders.js';
import { weekMonday } from '../src/utils/planWeeks.js';
import { weeklyReview } from '../scripts/punch-training/revisione-settimanale.mjs';

test('progressione, scarico e ripetizione del riferimento a parità di protocollo', () => {
  const normal = week => conditioningPlan(week);
  assert.equal(normal(9), null);
  assert.equal(normal(17), null);
  assert.deepEqual([10,11,12,13,14,15,16].map(w => normal(w).totalSec), [360,285,360,405,405,450,360]);
  assert.notEqual(normal(13).movement, normal(14).movement);
  assert.deepEqual(normal(10).steps, normal(16).steps);
  for (let w = 10; w <= 16; w++) {
    const p = normal(w);
    assert.equal(p.steps.filter(s => s.phase === 'rest').length, p.rounds - 1);
    assert.equal(p.steps.at(-1).phase, 'work');
    assert.ok(conditioningPlan(w, 'light').totalSec < p.totalSec);
  }
});

test('il timer conta il lavoro reale, attraversa i confini e distingue le fasi saltate', () => {
  const p = conditioningPlan(10);
  const start = initialGuidedClock();
  const all = advanceGuidedClock(p.steps, start, p.totalSec * 1000 + 500);
  assert.equal(all.ended, true);
  assert.deepEqual([all.completed, all.activeMs, all.prepMs], [3,135000,165000]);
  const working = advanceGuidedClock(p.steps, start, 167500);
  assert.deepEqual([working.index, working.activeMs], [3,2500]);
  const skipped = advanceGuidedClock(p.steps, working, 0, true);
  assert.deepEqual([skipped.index, skipped.completed, skipped.activeMs], [4,0,2500]);
  const partial = advanceGuidedClock(p.steps, skipped, 1000000);
  assert.deepEqual([partial.completed,partial.activeMs], [2,92500]);
});

test('il coach usa solo lavori effettivi della settimana precedente e rispetta uno sforzo pari a zero', () => {
  const monday = weekMonday(10);
  const row = { exerciseId:'weekly-conditioning', at:+weekMonday(9)+5000, activeMs:45000, rounds:3, completed:3, finished:true, effort:8 };
  assert.equal(weeklyRecommendation([row], monday).dose, 'light');
  assert.equal(weeklyRecommendation([{...row, effort:null, completed:1, finished:false}], monday).dose, 'light');
  assert.equal(weeklyRecommendation([{...row, activeMs:0}, {...row, at:+monday}, {...row, at:+weekMonday(8)}], monday).dose, 'standard');
  assert.match(weeklyRecommendation([{...row, effort:0}], monday).reason, /0\/10/);
});

test('una prova archiviata resta completata nella sua settimana e il confronto richiede la stessa dose', () => {
  const monday = weekMonday(9), base = weekPlan({}, +monday);
  const p = base.conditioning;
  const row = { ...p, exerciseId:'weekly-conditioning', weekKey:base.blocks[0].weekKey, finished:true, completed:p.rounds, effort:4, at:+monday };
  assert.equal(weekPlan({ weeklySessions:[row] }, +monday + 2 * 86400000).done[0], true);
  assert.equal(weekPlan({ weeklySessions:[{...row, completed:1}] }, +monday).done[0], false);
  assert.equal(weekPlan({ weeklySessions:[row] }, +weekMonday(10)).done[0], false);
  assert.equal(comparableBaseline([row], conditioningPlan(16), weekMonday(15)).effort, 4);
  assert.equal(comparableBaseline([row], conditioningPlan(16,'light'), weekMonday(15)), null);
});

test('calendario, scarico e storico dei carichi corrispondono alla scheda selezionata', () => {
  const days = (week, lightDay = -1) => cutTrainingForWeek(trainingDays, weekPlan({}, +weekMonday(week - 1)), lightDay);
  assert.equal(days(9), trainingDays);
  const original = days(10);
  const deload = days(11);
  const split = day => day.exercises.find(([name]) => name === 'Affondo bulgaro')[1];
  assert.match(split(original[5]), /^4 ×/);
  assert.match(split(deload[5]), /^2 ×/);
  assert.match(split(days(12)[5]), /^3 ×/);
  assert.notEqual(deload[5].duration, original[5].duration);
  assert.ok(days(10,1)[1].exercises.length < original[1].exercises.length);
  assert.equal(original[2].duration,'31 min');
  assert.equal(original[2].exercises[0][1],'6 min');
  assert.deepEqual(previousLift({10:{rematore:'12 kg × 10'},14:{rematore:'14 kg × 10'}},16,'rematore'), {week:10,value:'12 kg × 10'});
  assert.equal(previousLift({14:{rematore:'14 kg × 10'}},12,'rematore'), null);
});

test('il riepilogo settimanale distingue i secondi di lavoro reale dalla dose prevista', () => {
  const session = { type:'session', id:'prova', at:new Date(2026,11,2,12).getTime(), exerciseId:'weekly-conditioning',
    programWeek:10, dose:'standard', rounds:3, workSec:45, restSec:30, activeMs:52125, completed:1, effort:8 };
  const report = weeklyReview([session], '2026-11-30').sessions[0];
  assert.deepEqual(report.conditioning, {week:10, dose:'standard', rounds:3, workSec:45, restSec:30, actualWorkSec:52});
  assert.equal(report.completed,1);
});

test('Unica personale dal martedì della settimana 10, con scarico, storico e dimostrazioni per esercizio',()=>{
  const plan=(week,light=-1,personal=true)=>cutTrainingForWeek(trainingDays,weekPlan({},+weekMonday(week-1)),light,personal);
  assert.equal(unicaStrengthForDate('2026-11-24'),null);
  const firstTuesday = unicaStrengthForDate('2026-12-01');
  assert.equal(firstTuesday.weekIndex,9);
  assert.equal(firstTuesday.duration,'≈ 42 min');
  assert.deepEqual(firstTuesday.exercises,plan(10)[1].exercises);
  assert.ok(trainingText('2026-12-01',{},EMANUELE_CHAT_ID).includes('Chest press alla Unica'));
  assert.equal(unicaStrengthForDate('2026-12-05').weekIndex,9);
  for (const week of [13,14,15]) for (const index of [1,5]) assert.equal(plan(week)[index].duration,'≈ 60 min');
  for (const week of [10,11,12,16]) {
    const days=plan(week),other=plan(week,-1,false);
    for (const index of [0,2,3,4,6]) assert.deepEqual(days[index],other[index]);
    for (const index of [1,5]) {
      const full=days[index],light=plan(week,index)[index];
      assert.equal(full.unica,true);assert.ok(!other[index].unica);
      assert.match(full.duration,week<12 ? /^≈ 4[0-5] min$/ : /^≈ (5\d|60) min$/);
      assert.match(light.duration,week<12 ? /^≈ 3\d min$/ : /^≈ [34]\d min$/);
      assert.ok(full.exercises.length>light.exercises.length);
      assert.ok(full.exercises.every(([name])=>videosFor(name).length>0));
      for (const [name,dose,info] of full.exercises) {
        if (name.includes('alla Unica')) {assert.equal(info.trackLoad,true);assert.ok(videosFor(name)[0].start>0);}
        if (week===11 && info.trackLoad) assert.match(dose,/^2 ×/);
      }
    }
  }
  const loads={10:{chest:'15 kg × 10'},12:{chest:'20 kg × 10'},15:{chest:'25 kg × 8'}};
  assert.deepEqual(previousLift(loads,16,'chest',plan(16)[1].baselineWeek),{week:10,value:'15 kg × 10'});
});

test('i promemoria già attivi mostrano la stessa seduta Unica soltanto al profilo interessato',()=>{
  const day=unicaStrengthForDate('2026-12-08'), state={};
  assert.equal(day.baselineWeek,10);
  assert.ok(morningText(state,'2026-12-08',EMANUELE_CHAT_ID).includes(day.duration));
  for (const [name,dose] of day.exercises)
    assert.ok(trainingText('2026-12-08',state,EMANUELE_CHAT_ID).includes(name+' — '+dose));
  assert.doesNotMatch(trainingText('2026-12-08',{plan:'massa'},ALESSANDRO_CHAT_ID),/Unica/);
  assert.doesNotMatch(trainingText('2026-12-08',{}),/Unica/);
});
