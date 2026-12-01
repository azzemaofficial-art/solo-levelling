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
