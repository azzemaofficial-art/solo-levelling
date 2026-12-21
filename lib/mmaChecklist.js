// Le spunte servono a scegliere il prossimo esercizio. Restano separate
// dal registro dei gesti, dai test tecnici e dai tempi misurati.
export function manualKey(owner, date, schedule, id) {
  return [owner || 'local', date, schedule, id].map(encodeURIComponent).join('/');
}

export function checkedBlocks(blocks, measured, checks, keyFor) {
  const keys = blocks.map(keyFor);
  const manual = keys.map((key,i) => !measured[i] && checks?.[key] === 'skipped');
  const done = measured.map((value,i) => Boolean(value || manual[i]));
  return {keys, manual, done, next:done.indexOf(false)};
}

export function fridayChecklist(plan, checks, owner) {
  const rows = plan.steps.map((step,i) => {
    if (step.phase === 'rest') return step;
    const id = step.phase === 'work' ? 'round-'+step.round : step.phase+'-'+i;
    const key = manualKey(owner,plan.friday,'friday-'+plan.dose,id);
    return {...step, key, status:checks?.[key] || null};
  });
  const list = rows.filter(s=>s.key);
  const remaining = list.filter(s=>!s.status);
  const steps = [];
  // Resta una sola pausa tra due round ancora in programma, anche se
  // sono stati saltati più round consecutivi. I numeri originali restano.
  let previousWork = null;
  for (const step of remaining) {
    if (step.phase === 'work') {
      if (previousWork) steps.push(rows.find(s=>s.phase==='rest' && s.round===previousWork.round));
      previousWork = step;
    }
    steps.push(step);
  }
  const totalSec = steps.reduce((sum,s)=>sum+s.sec,0);
  return {list, pending:remaining.length, steps, totalSec, work:remaining.filter(s=>s.phase==='work').length};
}
