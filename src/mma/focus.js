import { MOVES } from '../data/mmaMoves.js';
import { poseGuide } from './poseGuide.js';
import { timelineDuration } from './skeleton.js';

// Tempi di studio, separati dal ritmo usato nel tutorial e dal coach.
// Le soste sui punti chiave non cambiano la geometria del movimento.
export function studyMove(id) {
  const {keys:source,limb}=MOVES[id];
  const peak=source.findIndex(k=>k.curve==='out' || k.pose===id)+1;
  const keys=[{pose:'base',move:0,hold:90},...source.map((k,i)=>({
    ...k,
    // La curva esplosiva del colpo in tempo reale nascondeva l'avvio
    // del gesto. Qui la velocità cresce e decresce gradualmente.
    curve:'io',
    // Il colpo dura abbastanza da vedere la catena: piede, bacino, spalle, braccio.
    move:Math.max(k.move,i+1===peak?420:140),
    hold:i+1===peak?370:i+2===peak?110:Math.min(50,k.hold),
  }))];
  if(keys.at(-1).pose!=='base') keys.push({pose:'base',move:290,hold:0});
  keys.at(-1).hold=175;
  const start=timelineDuration(keys.slice(0,peak));
  const stop=start+keys[peak].move;
  // Da qui parte il braccio o la gamba. Nel jab il pugno parte quasi subito.
  const launch=start+Math.floor(keys[peak].move*(id==='jab'?.2:.48));
  const back=stop+keys[peak].hold;
  const total=timelineDuration(keys);
  const joint=id.endsWith('Elbow')?'elbow':id==='rearKnee'||id==='check'?'knee':
    limb?.endsWith('Leg')?'foot':limb?.endsWith('Arm')?'hand':
    ['roll','slip'].includes(id)?'head':'pelvis';
  const side=limb?.startsWith('rear')?1:0;
  return {keys,peak,start,launch,stop,back,total,side,joint,
    marks:[start-1,launch-1,stop,back+keys[peak+1].move-1]};
}

export const phaseNames=['Appoggi','Bacino','Gesto','Rientro'];
export function studyPhase(study,ms,stance) {
  const {keys,peak,start,launch,back,joint}=study;
  const guide=poseGuide({poseKey:keys[peak].pose,fromKey:keys[peak-1].pose},stance);
  const exit=poseGuide({poseKey:keys[peak+1].pose,fromKey:keys[peak].pose},stance);
  const index=ms<start?0:ms<launch?1:ms<back?2:3;
  const lower=joint==='foot'||joint==='knee';
  const limb=lower||joint==='hand'||joint==='elbow';
  const focus=[2,guide.hip==null?4:3,lower?1:limb?6:5,1][index];
  // Riga della scheda accesa: piedi, anche, busto o parte che colpisce.
  const row=[0,1,limb?3:2,lower?0:joint==='pelvis'?1:2][index];
  const sheet=index===0 ? poseGuide({poseKey:keys[peak-1].pose,fromKey:keys[peak-2]?.pose},stance)
    : index<3 ? guide : exit;
  const cue=[sheet.feet,sheet.hips,sheet.upper,sheet.hand][row];
  return {index,focus,cue,row,sheet,name:phaseNames[index]};
}
