import { Quaternion, Vector3 } from 'three';
import { BASE, POSES } from './skeleton.js';

// Rotazioni di scena disegnate per le pose didattiche, mai ricavate dal
// telefono. Assi del modello: x avanti, y alto, z verso il fianco anteriore.
// [spalle, bacino, piede avanti, piede dietro, spostamento laterale]
const turns = {
  base:[26,22,-12,-36,0], tight:[25,21,-12,-36,0],
  leadSet:[18,17,-12,-36,-2], jab:[49,29,-12,-36,2], leadBack:[38,26,-12,-36,1],
  rearSet:[35,30,-12,-36,3], cross:[-32,-16,-12,-4,-4], crossBack:[-6,1,-12,-16,-2],
  hookLoad:[4,10,-12,-36,-5], hook:[55,40,-40,-36,5], leadFold:[39,33,-26,-36,3],
  rearOpen:[42,28,-12,-36,4], rearHook:[-34,-21,-12,6,-4], rearFold:[-12,-6,-12,-12,-2],
  upperLoad:[12,12,-12,-34,-2], uppercut:[44,30,18,-34,2], rearUpperLoad:[36,30,-12,-36,3],
  rearUpper:[-26,-11,-12,-6,-3], lowLead:[9,17,-12,-34,-3], bodyHook:[52,36,-38,-36,4],
  lowRear:[34,28,-12,-36,2], bodyCross:[-29,-15,-12,-4,-3],
  leadElbow:[58,37,29,-35,4], rearElbow:[-43,-24,-12,9,-5],
  reach:[13,18,-12,-32,1], clinch:[5,16,-12,-32,0], kneeLift:[6,5,12,-28,-2],
  rearKnee:[8,-19,20,0,-4], kneeBack:[6,-6,16,-24,-3],
  teepChamber:[21,31,-12,-38,-2], teep:[13,38,-12,-39,-4], teepBack:[17,33,-12,-38,-3],
  lowKickChamber:[20,5,24,-15,-3], lowKick:[31,-37,69,-4,4], lowArc:[30,-16,42,-14,-2],
  bodyKickChamber:[18,0,33,-12,-3], bodyKick:[38,-43,85,0,4], midArc:[28,-21,58,-14,-2],
  headKickChamber:[19,0,35,-11,-4], headKick:[41,-46,96,0,5], highArc:[29,-26,68,-10,-2],
  switchStep:[0,-22,26,-12,0], switchLift:[-12,5,0,-32,2], switchKick:[-24,44,0,-87,-4],
  switchBack:[-10,23,0,-44,-1], checkLift:[24,24,-12,-40,-1], check:[20,29,25,-40,4],
  slip:[8,14,-12,-36,-12], duckIn:[10,13,-12,-36,-9], duckOut:[39,30,-12,-33,9],
  roll:[25,20,-12,-36,1], shield:[20,18,-12,-36,0], parry:[14,11,-12,-30,1],
  feint:[36,25,-12,-36,3], crouch:[20,16,-12,-30,0], levelChange:[17,16,-12,-29,0],
  doubleLeg:[10,14,-12,-22,0], floorBrace:[8,7,7,-12,0], sprawl:[4,5,5,-6,0],
};
const v = (x,y,z) => new Vector3(x,y,z);
const rad = deg => deg*Math.PI/180;
const clamp = t => Math.max(0,Math.min(1,t));
const axis = deg => v(Math.sin(rad(deg)),0,Math.cos(rad(deg)));

// Soluzione geometrica a due segmenti. Il polo sceglie il piano della
// flessione. Se la mano è troppo distante, si limita la portata dell'arto.
function chain(root,goal,pole,a,b) {
  const dir=goal.clone().sub(root);
  const d=Math.min(a+b-.04,Math.max(Math.abs(a-b)+.1,dir.length()));
  if (dir.lengthSq()<1e-8) dir.set(1,0,0);
  dir.normalize();
  const along=(a*a-b*b+d*d)/(2*d);
  const bend=pole.addScaledVector(dir,-pole.dot(dir));
  if (bend.lengthSq()<1e-6) bend.crossVectors(dir,v(0,0,1));
  const joint=root.clone().addScaledVector(dir,along).addScaledVector(bend.normalize(),Math.sqrt(Math.max(0,a*a-along*along)));
  return [joint,root.clone().addScaledVector(dir,d)];
}

function solve({pose:p=BASE,poseKey='base',fromKey='base',blend=1}) {
  const mix = (a,b) => a+(b-a)*blend;
  const weight = (...names) => mix(+names.includes(fromKey),+names.includes(poseKey));
  // Gli appoggi anticipano leggermente il bacino e il torace.
  const driving=['cross','bodyCross','hook','bodyHook','rearHook'].includes(poseKey);
  const [chest,waist,frontFoot,backFoot,lateral] =
    (turns[poseKey]||turns.base).map((value,i)=>{
      const start=(turns[fromKey]||turns.base)[i];
      const k=driving ? blend+[0,.45,.8,.8,0][i]*blend*(1-blend) : blend;
      return start+(value-start)*k;
    });
  const ground = weight('floorBrace','sprawl');
  const footX = x => (x-164)*.73;
  const kickL = weight('teepChamber','teep','teepBack','check','checkLift','switchLift','switchKick','switchBack');
  const kickR = weight('lowKickChamber','lowKick','lowArc','bodyKickChamber','bodyKick','midArc','headKickChamber','headKick','highArc','kneeLift','rearKnee','kneeBack');
  const frontTurn=weight('hook','bodyHook')+.5*weight('leadFold');
  const rearTurn=weight('cross','bodyCross','rearHook')+.5*weight('crossBack','rearFold');
  const pelvis = v((p.hl[0]+p.hr[0])/2-164 + p.dx*.55 - 4*frontTurn + 3*weight('hookLoad'), 203-(p.hl[1]+p.hr[1])/2,0);
  // Il peso si sposta verso la gamba di appoggio.
  pelvis.x = pelvis.x*(1-kickL-kickR)+.72*(footX(p.ftr[0])*kickL+footX(p.ftl[0])*kickR);
  pelvis.z=11*(kickR-kickL)+3*(rearTurn-frontTurn);
  const legs=[1,-1].map(side=>{
    const lead=side===1, foot=lead?p.ftl:p.ftr, lift=lead?kickL:kickR;
    const hipOffset=axis(waist).multiplyScalar(10*side);
    const ankle=v(footX(foot[0])+p.dx*.55,199-foot[1],side*16);
    const arc = lead ? weight('switchLift','switchBack','check') : weight('lowKickChamber','bodyKickChamber','headKickChamber','lowArc','midArc','highArc');
    ankle.x+=lift*(pelvis.x+(foot[0]-164)*.91-ankle.x);
    ankle.z+=side*(arc*21-lift*9);
    // Perno sull’avampiede. Il tallone ruota attorno a un punto fisso.
    const pivot=lead ? frontTurn : rearTurn;
    if (pivot>0) {
      const rest=rad(turns.base[lead?2:3]), a=rad(lead?frontFoot:backFoot);
      const groundX=footX((lead?BASE.ftl:BASE.ftr)[0]);
      ankle.x=groundX+12*(Math.cos(rest)-Math.cos(a));
      ankle.z=side*16+12*(Math.sin(rest)-Math.sin(a));
      ankle.y=6+3*pivot;
    }
    // Tallone posteriore già leggero in guardia. L'altezza aggiuntiva
    // svanisce gradualmente quando il piede lascia l'appoggio.
    if (!lead) ankle.y+=1.35*(1-lift)*(1-ground);
    const span = Math.hypot(ankle.x-pelvis.x-hipOffset.x,ankle.z-pelvis.z-hipOffset.z);
    if (foot[1]>=188) pelvis.y=Math.min(pelvis.y,ankle.y+Math.sqrt(Math.max(1,85.9**2-span**2)));
    return {ankle,side,hipOffset,lift};
  });
  const neck=v(p.neck[0]-(p.hl[0]+p.hr[0])/2, (p.hl[1]+p.hr[1])/2-p.neck[1],lateral)
    .normalize().multiplyScalar(54).add(pelvis);
  const head=neck.clone().add(v(p.head[0]-p.neck[0],p.neck[1]-p.head[1],lateral*.25).normalize().multiplyScalar(19));
  const shoulders=neck.clone().lerp(pelvis,.16);
  const sides=legs.map(({side,hipOffset,ankle,lift})=>{
    const lead=side===1;
    const hip=hipOffset.add(pelvis);
    const bearing=rad(lead?frontFoot:backFoot);
    const kneePole=v(1,1.3*lift-.8*weight('doubleLeg','sprawl'),side*(.29+lift*.35)+
      .4*(rearTurn-frontTurn)+.38*Math.sin(bearing)*(1-lift));
    const [knee,foot]=chain(hip,ankle,kneePole,43,43);
    const shoulder=shoulders.clone().addScaledVector(axis(chest),side*18);
    const glove=lead?p.fl:p.fr;
    const hook=lead?weight('hook','bodyHook','hookLoad'):weight('rearHook','rearOpen');
    const elbowPose=lead?weight('leadElbow'):weight('rearElbow');
    const out=clamp((glove[0]-190)/50);
    const target=v((glove[0]-p.neck[0])*.91, (p.neck[1]-glove[1])*.93,
      side*(13-out*10-18*hook-5*elbowPose)).add(neck);
    target.x+=4*(1-out)-hook*9;
    // In guardia il pugno lontano è al lato del viso, mai dietro la nuca.
    if (!lead) target.x+=clamp((glove[0]-115)/20)*clamp((186-glove[0])/23)*24*(1-ground);
    // La mano attraversa il centro durante il gancio, dopo la preparazione.
    if ((lead && poseKey==='hookLoad') || (!lead && poseKey==='rearOpen')) {
      target.copy(neck).add(v(24,8,side*27));
    }
    if (ground) target.y+=(8-target.y)*ground;
    // Le due viste condividono la posa, ma una mano scorciata nel
    // disegno laterale non va accorciata di nuovo nello spazio 3D.
    const straight=lead ? weight('jab') : weight('cross','bodyCross');
    const curved=lead ? weight('hook','bodyHook') : weight('rearHook');
    if (straight || curved) {
      const offset=target.clone().sub(shoulder);
      const length=offset.length()*(1-straight-curved)+straight*67.7+curved*47.5;
      target.copy(shoulder).add(offset.setLength(length));
    }
    const pole=v(.34+1.66*elbowPose,-1+1.1*(hook+elbowPose),side*(.16+1.9*hook+.4*elbowPose));
    const [elbow,hand]=chain(shoulder,target,pole,32,36);
    return {shoulder,elbow,hand,hip,knee,foot,side,footAngle:lead?frontFoot:backFoot,lift};
  });
  return {pelvis,neck,head,sides,chest,waist};
}

// Interpola le direzioni nello spazio. Ricalcolare il piano del gomito a
// ogni istante causerebbe scatti quando la mano passa accanto alla spalla.
const directions = new Map();
function armAxes(key) {
  if (!directions.has(key)) {
    const {sides} = solve({pose:POSES[key],poseKey:key});
    directions.set(key,sides.map(({shoulder,elbow,hand})=>[
      elbow.clone().sub(shoulder).normalize(),hand.clone().sub(elbow).normalize(),
    ]));
  }
  return directions.get(key);
}
function arc(from,to,k) {
  const rotation = new Quaternion().setFromUnitVectors(from,to);
  return from.clone().applyQuaternion(new Quaternion().slerp(rotation,k));
}
export function rigPose(frame) {
  const rig=solve(frame);
  if (!frame.fromKey || !(frame.blend<1)) return rig;
  const from=armAxes(frame.fromKey), to=armAxes(frame.poseKey);
  rig.sides.forEach((s,i)=>{
    s.elbow.copy(s.shoulder).addScaledVector(arc(from[i][0],to[i][0],frame.blend),32);
    s.hand.copy(s.elbow).addScaledVector(arc(from[i][1],to[i][1],frame.blend),36);
  });
  return rig;
}
