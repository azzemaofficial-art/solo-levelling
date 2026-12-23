import test from 'node:test';
import assert from 'node:assert/strict';
import {coachFeedback, judgeSequence, restAdvice} from '../lib/mmaComboJudge.js';
import {explainIssue} from '../src/mma/corrections.js';
import {studyMove,studyPhase} from '../src/mma/focus.js';

const hook={kind:'hook',side:'lead',limb:'arm',start:100,peakT:320,end:500,
  reason:'return',checkLoadAt:120};
const judge=changes=>judgeSequence(['hook'],[{...hook,...changes}]);

test('il sospetto di caricamento resta visibile, senza costo e senza diventare un obiettivo',()=>{
  const uncertain=judge({}), clear=judge({checkLoadAt:null});
  assert.equal(uncertain.total,clear.total);
  assert.deepEqual(uncertain.moves[0].issues.map(i=>i.key),['load']);
  const reps=Array.from({length:4},()=>uncertain);
  assert.equal(restAdvice(reps).focus,null);
  assert.equal(restAdvice([...reps,judge({guardRatio:.25})]).focus.key,'guard');
  const feedback=coachFeedback(judge({guardRatio:.25,returnMs:730}),['Gancio']);
  assert.match(feedback,/guancia/);
  assert.match(feedback,/rientro in 730 ms/);
  assert.doesNotMatch(feedback,/caricato/);
});

test('prima si chiariscono il lato e il tipo del colpo, evitando consigli su un gancio non confermato',()=>{
  for (const [changes,why] of [[{side:'rear'},'side'],[{kind:'unclear',dur:400},'kind']]) {
    const move=judge({...changes,guardRatio:.25,returnMs:729}).moves[0];
    assert.equal(move.status,'partial');
    assert.deepEqual(move.issues.map(i=>i.key),[why]);
  }
});

test('la guardia bassa misurata sul diretto viene conteggiata una volta sola',()=>{
  const result=judgeSequence(['cross'],[{kind:'straight',limb:'arm',side:'rear',
    start:200,end:730,peakT:365,guardRatio:.2,guardDip:{count:3,at:400}}]);
  const issues=result.moves[0].issues;
  assert.deepEqual(issues.map(i=>i.key),['guard']);
  assert.equal(issues[0].pts,12);
  assert.equal(issues[0].at,400);
});

test('il Focus sulla partenza mostra la preparazione del gancio nella guardia scelta',()=>{
  const tip=explainIssue({key:'load'},'hook');
  const study=studyMove('hook');
  for(const [stance,hand] of [['orthodox','sinistra'],['southpaw','destra']]) {
    const view=studyPhase(study,study.marks[tip.phase],stance);
    assert.equal(view.index,0);
    assert.match(view.sheet.hand,new RegExp('Mano '+hand+' vicina alla guancia'));
  }
  assert.equal(explainIssue({key:'constructor'},'hook'),null);
});
