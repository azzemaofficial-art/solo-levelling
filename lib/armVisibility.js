// MediaPipe image coordinates. "Overlap" describes the projection on screen,
// not an inference about where either arm is in depth.
export const ARM_JOINTS = [11, 13, 15, 12, 14, 16];
export const ARM_STATUS = { clear:'visibile', weak:'incerto', missing:'non visibile', overlap:'sovrapposto' };

export function pointStatus(p) {
  if (!p || !(p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1) || p.visibility < .4) return 'missing';
  return p.visibility >= .65 ? 'clear' : 'weak';
}

export function inspectArms(points, aspect = 1) {
  const states = ARM_JOINTS.map(i => pointStatus(points?.[i]));
  const distance = (a,b) => Math.hypot((a.x-b.x)*aspect,a.y-b.y);
  const lengths = [[11,23],[12,24]]
    .filter(pair => pair.every(i=>pointStatus(points?.[i])==='clear'))
    .map(([a,b])=>distance(points[a],points[b]));
  if (lengths.length) {
    const torso = Math.max(...lengths);
    for (let i=0; i<3; i++) {
      if (states[i]==='missing' || states[i+3]==='missing') continue;
      if (distance(points[ARM_JOINTS[i]],points[ARM_JOINTS[i+3]]) < torso*.1) {
        states[i] = states[i+3] = 'overlap';
      }
    }
  }
  return states;
}

export function describeCapture(frames, aspect) {
  if (!frames.length) return 'Nessun fotogramma disponibile.';
  let unclear = 0, largestGap = 0;
  frames.forEach((f,i)=>{
    if (inspectArms(f.points,aspect).some(status=>status!=='clear')) unclear++;
    if (i) largestGap = Math.max(largestGap,f.t-frames[i-1].t);
  });
  const result = [frames.length+' fotogrammi acquisiti.'];
  if (unclear) result.push('In '+unclear+' fotogrammi almeno un punto del braccio era incerto.');
  if (largestGap > 150) result.push('Pausa massima tra due fotogrammi: '+Math.round(largestGap)+' ms.');
  return result.join(' ');
}

// In una vista obliqua i polsi possono incrociarsi sullo schermo per un
// fotogramma. Scartalo interamente senza ricostruire la posizione. Il
// gesto continua soltanto se i due campioni leggibili distano <= 210 ms.
function separatedInDepth(world) {
  if (![11,12,15,16,23,24].every(i=>{
    const p=world?.[i];
    return p && [p.x,p.y,p.z].every(Number.isFinite) && (p.visibility??1)>=.65;
  })) return false;
  const span=k=>(world[11][k]+world[12][k]-world[23][k]-world[24][k])/2;
  const torso=Math.hypot(span('x'),span('y'),span('z'));
  return torso>=.2 && torso<=.85 && Math.abs(world[15].z-world[16].z)>.3*torso;
}

export function createArmContinuity() {
  let clearAt=null, skipped=false;
  function reset() { clearAt=null; skipped=false; }
  function update(points,states,t,world) {
    const gap=clearAt==null ? Infinity : t-clearAt;
    const adjacent=gap>0 && gap<=210;
    if (states.every(s=>s==='clear')) {
      const interrupted=clearAt!=null && !adjacent;
      clearAt=t; skipped=false;
      return interrupted ? 'restart' : 'clear';
    }
    const crossing=states.every((s,i)=>s===(i===2 || i===5?'overlap':'clear')) &&
      [15,16].every(i=>pointStatus(points?.[i])==='clear') && separatedInDepth(world);
    if (crossing && adjacent && !skipped) { skipped=true; return 'skip'; }
    reset();
    return 'abort';
  }
  return {update,reset};
}
