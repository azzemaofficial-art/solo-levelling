import test from 'node:test';
import assert from 'node:assert/strict';
import { FRIDAY_ID, FRIDAY_TITLE, fridayDateFor, fridayFootReading, fridayPlan, fridayTrainingDay, fridayVideoId, fridayWeekKey, latestFridayFeedback } from '../lib/mmaFriday.js';
import { advanceGuidedClock, initialGuidedClock } from '../lib/weeklyConditioning.js';
import { packFrame } from '../lib/mmaReplay.js';
import { personalSessionForDate } from '../src/data/cutTrainingWeek.js';
import { trainingText } from '../lib/cutReminders.js';
import { EMANUELE_CHAT_ID, ALESSANDRO_CHAT_ID } from '../src/utils/fuelPlan.js';
import { kindForSession, localDateKey } from '../src/utils/trainingLog.js';
import { weeklyReview } from '../scripts/punch-training/revisione-settimanale.mjs';

test('il venerdì ha una seduta completa di almeno 30 minuti per ciascuna settimana dei cinque anni', () => {
  const date = new Date(2026, 11, 4, 12);
  let count = 0;
  for (; localDateKey(date) < '2031-12-04'; date.setDate(date.getDate() + 7)) {
    const friday = fridayDateFor(date);
    for (const choice of ['standard', 'light']) {
      const p = fridayPlan(friday, { choice });
      assert.equal(p.week, 10 + count);
      assert.ok(p.year >= 1 && p.year <= 5);
      assert.ok(p.totalSec >= 1800 && p.totalSec <= 64 * 60);
      assert.equal(p.rounds, choice === 'standard' && friday >= '2026-12-18' && p.sec !== 180 ? 8 : 4);
      assert.equal(p.steps.reduce((n, s) => n + s.sec, 0), p.totalSec);
      assert.equal(p.steps.filter(s => s.phase === 'rest').length, p.rounds - 1);
      const clock = advanceGuidedClock(p.steps, initialGuidedClock(), p.totalSec * 1000);
      assert.ok(clock.ended);
      assert.equal(clock.completed, p.rounds);
      assert.equal(clock.activeMs, p.rounds * p.sec * 1000);
      const day = fridayTrainingDay(p);
      assert.equal(day.fridayDate, friday);
      assert.ok(day.exercises.every(([, , info]) => /^[\w-]{11}$/.test(info.videos[0].id)));
      assert.ok(p.steps.filter(s=>s.phase==='prep').every(s=>['march','taps'].includes(s.video)));
      assert.ok(p.steps.filter(s=>s.phase==='work').every(s=>!['march','taps'].includes(s.video)));
    }
    count++;
  }
  assert.equal(count, 261);
  assert.equal(fridayDateFor(date), null);
  assert.equal(fridayDateFor(new Date(2026, 10, 27, 12)), null);
  assert.equal(fridayPlan('2026-12-04').totalSec, 1800);
  assert.equal(fridayPlan('2026-12-11').sec, 180);
  assert.ok(fridayPlan('2026-12-18').totalSec >= 50 * 60);
  assert.equal(new Set(fridayPlan('2026-12-18').steps.filter(s=>s.phase==='work').map(s=>s.text)).size, 8);
  assert.ok(fridayPlan('2026-12-25').sec > fridayPlan('2026-12-18').sec);
  assert.equal(fridayPlan('2027-01-15').sec, fridayPlan('2026-12-04').sec);
  assert.equal(fridayPlan('2027-12-03').year, 1);
  assert.equal(fridayPlan('2027-12-10').year, 2);
});

test('lo sforzo, le interruzioni e le correzioni dell’ultimo venerdì adattano solo il venerdì successivo', () => {
  const date = '2026-12-25', previous = fridayWeekKey(date, true);
  const row = { exerciseId:FRIDAY_ID, weekKey:previous, finished:true, activeMs:5000, completed:4, rounds:4, effort:8, at:1 };
  assert.equal(fridayPlan(date, { records:[row] }).dose, 'light');
  assert.equal(fridayPlan(date, { records:[{ ...row, effort:3, completed:1 }] }).dose, 'light');
  assert.equal(fridayPlan(date, { records:[row], choice:'standard' }).dose, 'standard');
  assert.equal(fridayPlan(date, { records:[{...row, exerciseId:'weekly-conditioning'}] }).dose, 'standard');
  assert.equal(fridayPlan(date, { records:[{...row, weekKey:'2026-11-30'}] }).sec, 240);
  const note = { joint:'Appoggi', verdict:'disputed', frame:2, updatedAt:1 };
  assert.match(fridayPlan(date, { feedback:latestFridayFeedback([{notes:[note]}]) }).check, /inquadratura|fotogramma/);
  assert.equal(fridayPlan(date, { feedback:latestFridayFeedback([{notes:[note, {...note, updatedAt:2, verdict:'confirmed'}]}]) }).check, '');
});

test('il coach mostra una misura sullo schermo solo quando entrambe le gambe sono leggibili', () => {
  const pts = [];
  for (const [i, x, y] of [[23,.35,.4],[24,.65,.4],[25,.34,.6],[26,.66,.6],[27,.3,.85],[28,.7,.85]]) pts[i]={x, y, visibility:.9};
  const read = () => fridayFootReading(packFrame({ t:0, points:pts }, 0));
  assert.equal(read().ratio, 1.3);
  pts[25].visibility = .4; assert.equal(read().clear, false);
  pts[25].visibility = 1; pts[24].x = .36; assert.equal(read().clear, false);
  pts[24].x = .65; pts[28].y = 1.1; assert.equal(read().clear, false);
});

test('calendario, promemoria e diario riconoscono il venerdì MMA di Emanuele anche oltre la settimana 16', () => {
  for (const date of ['2026-12-04', '2028-07-14']) {
    const s = personalSessionForDate(date);
    assert.equal(s.short, FRIDAY_TITLE); assert.equal(kindForSession(s.type), 'mma');
    assert.match(trainingText(date, {}, EMANUELE_CHAT_ID), /MMA del venerdì/);
    assert.doesNotMatch(trainingText(date, {plan:'massa'}, ALESSANDRO_CHAT_ID) || '', /MMA del venerdì/);
  }
  assert.equal(personalSessionForDate('2026-11-27'), null);
  assert.ok(personalSessionForDate('2026-12-05').unica);
  const report = weeklyReview([{id:'friday',type:'session',exerciseId:FRIDAY_ID, at:new Date(2026,11,4,12).getTime(),
    programWeek:10, scheduledDate:'2026-12-04', routineComplete:false, activeMs:15400, observedFrames:12, visibleFrames:8}], '2026-11-30');
  assert.equal(report.sessions[0].friday.actualWorkSec, 15);
  assert.equal(report.sessions[0].friday.visibleFrames, 8);
});

test('i round conservano la consegna e il filmato del tecnico, e riaprono il fotogramma contestato', () => {
  const url = 'https://youtu.be/MZn7hI5sWzI?si=test';
  assert.equal(fridayVideoId('https://youtube.com.example.org/watch?v=MZn7hI5sWzI'), null);
  const feedback = latestFridayFeedback([{id:'clip',session:'session',notes:[{joint:'Rotazione del busto',rotation:'differs',frame:3,timeMs:210,updatedAt:7}]}]);
  const p = fridayPlan('2026-12-18',{assignment:{name:'La mia consegna',video:url},feedback});
  assert.equal(p.reference.frame,3); assert.equal(p.reference.repId,'clip');
  assert.ok(p.steps.filter(s=>s.phase==='work').every(s=>s.video==='club' && s.text.includes('La mia consegna')));
  assert.ok(p.steps.find(s=>s.round===3 && s.phase==='work').text.includes('due elementi'));
  assert.ok(p.videos.some(v=>v.id===fridayVideoId(url)));
});
