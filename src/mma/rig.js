import { Matrix4, Quaternion, Vector3 } from 'three';
import { BASE, POSES, mixPose } from './skeleton.js';

// Rotazioni di scena disegnate per le pose didattiche, mai ricavate dal
// telefono. Assi del modello: x avanti, y alto, z verso il fianco anteriore.
// [spalle, bacino, piede avanti, piede dietro, spostamento laterale]
const turns = {
  base:[26,22,-12,-36,0], tight:[25,21,-12,-36,0],
  leadSet:[18,17,-12,-36,-2], jab:[49,29,-12,-36,2], leadBack:[38,26,-12,-36,1],
  rearSet:[35,30,-12,-36,3], cross:[-32,-16,-12,-4,-4], crossBack:[-6,1,-12,-16,-2],
  hookLoad:[4,10,-12,-36,-5], hook:[55,40,-40,-36,5], leadFold:[39,33,-26,-36,3],
  rearOpen:[42,28,-12,-36,4], rearHook:[-34,-21,-12,6,-4], rearFold:[-12,-6,-12,-12,-2],
  upperLoad:[12,12,-12,-36,-2], uppercut:[44,34,-30,-36,2], rearUpperLoad:[36,30,-12,-36,3],
  rearUpper:[-26,-11,-12,-6,-3], lowLead:[9,17,-12,-34,-3], bodyHook:[52,36,-38,-36,4],
  lowRear:[34,28,-12,-36,2], bodyCross:[-29,-15,-12,-4,-3],
  leadElbow:[58,40,-42,-36,4], rearElbow:[-43,-24,-12,9,-5],
  reach:[13,18,-12,-32,1], clinch:[5,16,-12,-32,0], kneeLift:[6,5,12,-28,-2],
  rearKnee:[8,-19,20,0,-4], kneeBack:[6,-6,16,-24,-3],
  teepChamber:[21,31,-12,-38,-2], teep:[13,38,-12,-39,-4], teepBack:[17,33,-12,-38,-3],
  kickStep:[25,19,10,-36,1],
  leadStep:[26,22,-12,-36,0], stepped:[26,22,-12,-36,0], rearBack:[26,22,-12,-36,0],
  sideStep:[26,22,-12,-36,0], sideSet:[26,22,-12,-36,0],
  lowKickChamber:[20,5,24,-15,-3], lowKick:[31,-37,69,-4,4], lowArc:[30,-16,42,-14,-2],
  bodyKickChamber:[18,0,33,-12,-3], bodyKick:[38,-43,85,0,4], midArc:[28,-21,58,-14,-2],
  headKickChamber:[19,0,35,-11,-4], headKick:[41,-46,96,0,5], highArc:[29,-26,68,-10,-2],
  switchStep:[-18,-20,26,-12,0], switchLift:[-12,5,0,-32,2], switchKick:[-24,44,0,-87,-4],
  switchBack:[-10,23,0,-44,-1], checkLift:[24,24,-12,-40,-1], check:[20,29,25,-40,4],
  slip:[8,14,-12,-36,-12], duckIn:[10,13,-12,-36,-9], duckOut:[39,30,-12,-33,9],
  roll:[25,20,-12,-36,1], shield:[20,18,-12,-36,0], parry:[14,11,-12,-30,1],
  feint:[36,25,-12,-36,3], crouch:[20,16,-12,-30,0], levelChange:[17,16,-12,-29,0],
  doubleLeg:[10,14,-12,-22,0], floorBrace:[8,7,7,-12,0], sprawl:[4,5,5,-6,0],
};
// Parte che colpisce: [lato avanti, lato dietro].
const strikes = {
  arm:[['jab','hook','bodyHook','uppercut','leadElbow'],['cross','bodyCross','rearHook','rearUpper','rearElbow']],
  leg:[['teep','switchKick'],['rearKnee','lowKick','bodyKick','headKick']],
};
// Catena del colpo: ogni parte fa lo stesso percorso, ma parte dopo quella che
// la spinge. Piede, bacino, spalle e per ultimo il braccio o la gamba.
// Nel jab il pugno parte per primo, senza preavviso, e il busto lo segue.
const early = (b,n) => 1-(1-b)**n;
function relay(key,blend) {
  const b=clamp(blend); // gli arrotondamenti escono di un soffio da 0-1 e la potenza darebbe NaN
  if (key==='jab') return {foot:b,hips:b**2,chest:b**2,limb:early(b,1.2)};
  if (![...strikes.arm,...strikes.leg].some(side=>side.includes(key))) return {foot:b,hips:b,chest:b,limb:b};
  // Le gambe pesano di più: con un ritardo maggiore la coscia scatterebbe.
  const kick=strikes.leg.some(side=>side.includes(key));
  return {foot:early(b,4),hips:early(b,2.2),chest:early(b,1.3),limb:b**(kick?1.6:2.5)};
}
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

// Una caviglia tesa arriva a circa 140 gradi tra tibia e piede. Oltre, il
// piede sembrerebbe spezzato. Il limite sta sempre dal lato della punta.
function pointed(shin,bearing,pitch) {
  const flat=shin.x*Math.cos(bearing)+shin.z*Math.sin(bearing);
  let center=Math.atan2(shin.y,flat);
  if (center<-Math.PI/2) center+=2*Math.PI;
  const room=Math.acos(Math.max(-1,Math.cos(rad(140))/Math.max(1e-6,Math.hypot(flat,shin.y))));
  return Math.max(pitch,center-room);
}

// Posizione del perno rispetto alla guardia, lungo il bersaglio e di lato.
// Le due gambe si muovono su corsie separate anche durante lo switch.
function stepOffset(key,lead) {
  if (key==='stepped' || (lead && ['leadStep','rearBack'].includes(key))) return [14,0];
  if (key==='sideSet' || (lead && key==='sideStep')) return [0,12];
  if (lead && ['kickStep','lowKickChamber','lowKick','lowArc'].includes(key)) return [5,7];
  if (key.startsWith('switch')) return [lead?-48:54,0];
  if (lead && key==='doubleLeg') return [17,-3];
  if (key==='sprawl') return [lead?-139.4:-67.4,lead?3:-3];
  if (key==='floorBrace' && lead) return [-44,0];
  return [0,0];
}

function solve({pose:p=BASE,poseKey='base',fromKey='base',blend=1}) {
  const weightAt = k => (...names) => {
    const a=+names.includes(fromKey);
    return a+(+names.includes(poseKey)-a)*k;
  };
  const weight = weightAt(blend);
  const order = relay(poseKey,blend), pivot = weightAt(order.foot);
  const kicking = strikes.leg.map(side=>side.includes(poseKey));
  const footTurn = i => kicking[i] ? order.limb : order.foot;
  const pace = [order.chest,order.hips,footTurn(0),footTurn(1),blend];
  const [chest,waist,frontFoot,backFoot,lateral] =
    (turns[poseKey]||turns.base).map((value,i)=>{
      const start=(turns[fromKey]||turns.base)[i];
      return start+(value-start)*pace[i];
    });
  const ground = weight('floorBrace','sprawl');
  const footX = x => (x-164)*.73;
  const deep = clamp(((p.hl[1]+p.hr[1])/2-123)/15);
  const kickL = weight('teepChamber','teep','teepBack','check','checkLift','switchLift','switchKick','switchBack');
  const kickR = weight('lowKickChamber','lowKick','lowArc','bodyKickChamber','bodyKick','midArc','headKickChamber','headKick','highArc','kneeLift','rearKnee','kneeBack');
  const frontTurn=pivot('hook','bodyHook','leadElbow')+.65*pivot('uppercut')+.5*pivot('leadFold');
  const rearTurn=pivot('cross','bodyCross','rearHook','rearElbow','rearUpper')+.5*pivot('crossBack','rearFold');
  const wide=weight('kickStep','lowKickChamber','lowKick','lowArc');
  const change=weight('switchStep','switchLift','switchKick','switchBack');
  const lean=weight('slip','duckIn')-weight('duckOut');
  // Nello sprawl partono prima le gambe, poi cadono le anche: le ginocchia non toccano.
  const flat=weight('sprawl');
  const pelvis = v((p.hl[0]+p.hr[0])/2-164 + p.dx*.55 - 4*frontTurn + 3*weight('hookLoad') + 5*weight('doubleLeg'),
    203-(p.hl[1]+p.hr[1])/2 - 23*flat + 60*flat*(1-flat) - 16*weight('floorBrace'),0);
  // Sposta il bacino verso la gamba di appoggio prima della spinta.
  const supportX=footX(BASE.ftr[0])+54*change;
  pelvis.x = pelvis.x*(1-kickL-kickR)+.78*(supportX*kickL+(footX(BASE.ftl[0])+5*wide)*kickR)
    + 6*weight('teep','rearKnee')+3*weight('bodyKick','headKick','switchKick');
  pelvis.z=(13+6*wide)*kickR-13*kickL+3*(rearTurn-frontTurn)-4*lean+6*weight('sideStep')+12*weight('sideSet');
  // La gamba che calcia lascia il caricamento quando il bacino è già girato.
  const late = kicking.includes(true) ? mixPose(POSES[fromKey]||BASE,POSES[poseKey],order.limb) : p;
  const legs=[1,-1].map((side,i)=>{
    const lead=side===1, leg=kicking[i]?late:p, foot=lead?leg.ftl:leg.ftr, lift=lead?kickL:kickR;
    const swing=kicking[i]?weightAt(order.limb):weight;
    const hipOffset=axis(waist).multiplyScalar(10*side);
    const rest=rad(turns.base[lead?2:3]), a=rad(lead?frontFoot:backFoot);
    const [x0,z0]=stepOffset(fromKey,lead),[x1,z1]=stepOffset(poseKey,lead);
    const walking=x0!==x1 || z0!==z1;
    const exchanging=walking && [poseKey,fromKey].includes('switchStep');
    const t=exchanging ? clamp(2*blend-Number(lead===(poseKey==='switchStep'))) : blend;
    const stepLift=walking ? Math.sin(Math.PI*t)*(ground===1?1.8:3.6) : 0;
    // nello sprawl si sta sulle punte, talloni in su
    // Più si scende, più il tallone dietro si alza: una caviglia vera non si piega oltre.
    const arch=(lead ? 3*frontTurn+1.85*kickR : (1.35+3*rearTurn+.48*kickL+7*deep)*(1-ground))+13*weight('sprawl')+(lead?8:13)*weight('floorBrace');
    // Fissa la pianta, poi ricava la caviglia dal nuovo orientamento.
    // Quando il tallone sale, la proiezione della distanza tra
    // caviglia e avampiede si accorcia. Il punto di rotazione resta fermo.
    const planted=12*Math.cos(arch/12);
    const ankle=v(footX((lead?BASE.ftl:BASE.ftr)[0])+x0+(x1-x0)*t+12*Math.cos(rest)-planted*Math.cos(a),
      6+12*Math.sin(arch/12)+stepLift, side*16+z0+(z1-z0)*t+12*Math.sin(rest)-planted*Math.sin(a));
    const arc = lead ? swing('switchLift','switchBack','check') : swing('lowKickChamber','bodyKickChamber','headKickChamber','lowArc','midArc','highArc');
    ankle.x+=lift*(pelvis.x+(foot[0]-164)*.91-ankle.x);
    ankle.y+=lift>0 ? Math.max(12*lift,193-foot[1]) : 0;
    ankle.z+=side*(arc*21-lift*9);
    const span = Math.hypot(ankle.x-pelvis.x-hipOffset.x,ankle.z-pelvis.z-hipOffset.z);
    if (lift<.1) pelvis.y=Math.min(pelvis.y,ankle.y+Math.sqrt(Math.max(1,85.9**2-span**2)));
    const pitch=-(arch/12)*(1-lift)-.92*lift + (lead ? 2.4*swing('teep')+.8*swing('teepChamber')+1.7*swing('teepBack')+.72*swing('switchKick') : .72*swing('bodyKick','headKick','lowKick'));
    return {ankle,side,hipOffset,lift,stepLift,pitch};
  });
  const neck=v(p.neck[0]-(p.hl[0]+p.hr[0])/2, (p.hl[1]+p.hr[1])/2-p.neck[1],lateral)
    .normalize().multiplyScalar(54).add(pelvis);
  const levelPose=weight('doubleLeg','levelChange');
  const shot=weight('doubleLeg');
  neck.y+=6*levelPose;
  neck.z+=7*levelPose;
  const head=neck.clone().add(v(p.head[0]-p.neck[0],p.neck[1]-p.head[1],lateral*.25).normalize().multiplyScalar(19));
  head.z+=4*levelPose;
  const shoulders=neck.clone().lerp(pelvis,.16);
  const sides=legs.map(({side,hipOffset,ankle,lift,stepLift,pitch:rawPitch})=>{
    const lead=side===1;
    const hip=hipOffset.add(pelvis);
    const bearing=rad(lead?frontFoot:backFoot);
    const support=lead?kickR:kickL;
    const kneePole=v(1-support*(1-Math.cos(bearing)),1.3*lift-.8*weight('doubleLeg','sprawl'),side*(.29+lift*.35)+support*.68*Math.sin(bearing)+
      .4*(rearTurn-frontTurn)+.38*Math.sin(bearing)*(1-lift));
    // Il ginocchio in aria si distende gradualmente vicino alla massima
    // portata, senza scattare quando si richiama il calcio alto.
    const reach=ankle.distanceTo(hip);
    if (lift>.75 && reach>79) {
      const bent=79+6.6*Math.tanh((reach-79)/6.6);
      ankle.lerp(hip,clamp((lift-.75)*4)*(1-bent/reach));
    }
    const [knee,foot]=chain(hip,ankle,kneePole,43,43);
    const pitch=pointed(knee.clone().sub(foot).normalize(),bearing,rawPitch);
    const shoulder=shoulders.clone().addScaledVector(axis(chest),side*18);
    const extend=lead ? weight('jab','hook') : weight('cross','rearHook');
    shoulder.y+=5*extend;
    const glove=lead?p.fl:p.fr;
    const hook=lead?weight('hook','bodyHook','hookLoad'):weight('rearHook','rearOpen');
    const elbowPose=lead?weight('leadElbow'):weight('rearElbow');
    const out=clamp((glove[0]-190)/50);
    const target=v((glove[0]-p.neck[0])*.91, (p.neck[1]-glove[1])*.93,
      side*(13-out*10-18*hook-5*elbowPose)+(head.z-neck.z)*(1-kickL-kickR)).add(neck);
    target.x+=4*(1-out)-hook*9;
    // In guardia il pugno lontano è al lato del viso, mai dietro la nuca.
    if (!lead) {
      target.x+=clamp((glove[0]-115)/20)*clamp((186-glove[0])/23)*24*(1-ground);
      // La mano passa all'esterno della spalla prima di bilanciare
      // il calcio. La proiezione laterale la portava dentro il busto.
      const chamber=weight('lowKickChamber','bodyKickChamber','headKickChamber');
      if (chamber) target.lerp(neck.clone().add(v(10,4,-29)),chamber);
      target.z-=20*weight('lowKick','bodyKick','headKick','lowArc','midArc','highArc');
      target.z-=2*weight('duckOut');
    }
    // Il gomito resta vicino al fianco durante la preparazione.
    const loading=lead ? weight('hookLoad') : weight('rearOpen');
    target.lerp(neck.clone().add(v(19,7,side*16)),loading);
    target.y+=weight(lead?'jab':'cross')*18;
    if (ground) target.lerp(v(46,10,side*18),ground);
    // Double leg: le mani scendono larghe, dietro le ginocchia dell'avversario.
    if (shot) target.lerp(v(112,50,side*21),shot);
    // Le due viste condividono la posa, ma una mano scorciata nel
    // disegno laterale non va accorciata di nuovo nello spazio 3D.
    const straight=lead ? weight('jab') : weight('cross','bodyCross');
    const curved=lead ? weight('hook','bodyHook') : weight('rearHook');
    if (straight || curved) {
      const offset=target.clone().sub(shoulder);
      const length=offset.length()*(1-straight-curved)+straight*67.7+curved*47.5;
      target.copy(shoulder).add(offset.setLength(length));
    }
    // Nella gomitata la mano si ripiega vicino alla tempia.
    if (elbowPose) target.lerp(shoulder.clone().add(v(0,14,side*9)),elbowPose);
    const pole=v(.34+1.66*elbowPose,-1+1.1*curved+2.55*elbowPose,side*(.16+1.9*curved-.9*elbowPose-.6*weight('clinch','kneeLift','rearKnee','kneeBack'))); // presa e ginocchiata: gomiti stretti davanti al petto
    if (ground) pole.lerp(v(-.28,0,side),ground);
    const [elbow,hand]=chain(shoulder,target,pole,32,36);
    const direction=v(Math.cos(bearing),0,Math.sin(bearing));
    const ball=foot.clone().addScaledVector(direction,12*Math.cos(pitch));
    ball.y+=12*Math.sin(pitch);
    const heel=foot.clone().addScaledVector(direction,-7*Math.cos(pitch));
    heel.y-=7*Math.sin(pitch);
    // Verso del palmo: in guardia verso l'interno, nei diretti ruota in giù,
    // nei ganci e nei montanti guarda chi colpisce. Si mescola come la posa.
    const down=clamp((lead?weight('jab','leadElbow','clinch','reach'):weight('cross','bodyCross','rearElbow','clinch','reach'))+ground);
    const toward=clamp(lead?weight('hook','bodyHook','uppercut','leadFold'):weight('rearHook','rearUpper','rearFold'));
    const palm=v(-.45,0,-side).normalize().multiplyScalar(Math.max(0,1-down-toward))
      .add(v(0,-1,0).multiplyScalar(down)).add(v(-1,0,0).multiplyScalar(toward));
    if (palm.lengthSq()<1e-6) palm.set(0,-1,0);
    palm.normalize();
    return {shoulder,elbow,hand,palm,hip,knee,foot,ball,heel,side,footAngle:lead?frontFoot:backFoot,lift,stepLift,pitch};
  });
  return {pelvis,neck,head,sides,chest,waist};
}

// Interpola le direzioni nello spazio. Ricalcolare il piano del gomito a
// ogni istante causerebbe scatti quando la mano passa accanto alla spalla.
const directions = new Map();
// Per il guanto interpola l'orientamento completo. Mescolare solo i
// palmi può far passare il palmo parallelo all'avambraccio durante il jab.
function fist(elbow,hand,palm) {
  const along=hand.clone().sub(elbow).normalize();
  const side=palm.clone().addScaledVector(along,-palm.dot(along)).normalize();
  const basis=new Matrix4().makeBasis(along.clone().cross(side),along,side);
  return new Quaternion().setFromRotationMatrix(basis);
}
function armAxes(key) {
  if (!directions.has(key)) {
    const {sides} = solve({pose:POSES[key],poseKey:key});
    directions.set(key,sides.map(({shoulder,elbow,hand,palm})=>[
      elbow.clone().sub(shoulder).normalize(),hand.clone().sub(elbow).normalize(),fist(elbow,hand,palm),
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
  if ([frame.fromKey,frame.poseKey].every(k=>k==='floorBrace'||k==='sprawl')) return rig;
  const axes=[frame.fromKey,frame.poseKey].map(armAxes);
  rig.sides.forEach((s,i)=>{
    const hitting=strikes.arm[i].includes(frame.poseKey);
    const k=hitting ? relay(frame.poseKey,frame.blend).limb : frame.blend;
    // Guida il polso nei diretti e nell'appoggio a terra. Due archi
    // separati alzavano il pugno e incrociavano i guanti nello sprawl.
    const guided=(i===0?['jab','leadBack','floorBrace']:['cross','crossBack','bodyCross','floorBrace'])
      .some(key=>key===frame.poseKey || key===frame.fromKey);
    // Nei ganci e nei montanti il busto porta con sé il braccio piegato mentre
    // gira. Nelle gomitate no: la mano resta alla tempia.
    const [from,to]=axes.map((pose,j)=>{
      if (!hitting || guided || frame.poseKey.endsWith('Elbow')) return pose[i];
      const carried=new Quaternion().setFromAxisAngle(v(0,1,0),rad(rig.chest-turns[j?frame.poseKey:frame.fromKey][0]));
      const [upper,fore,glove]=pose[i];
      return [upper.clone().applyQuaternion(carried),fore.clone().applyQuaternion(carried),carried.multiply(glove)];
    });
    s.elbow.copy(s.shoulder).addScaledVector(arc(from[0],to[0],k),32);
    s.hand.copy(s.elbow).addScaledVector(arc(from[1],to[1],k),36);
    if (guided) {
      const offset=([upper,fore])=>upper.clone().multiplyScalar(32).addScaledVector(fore,36);
      const goal=offset(from).lerp(offset(to),k).add(s.shoulder);
      const pole=s.elbow.clone().sub(s.shoulder);
      [s.elbow,s.hand]=chain(s.shoulder,goal,pole,32,36);
    }
    s.palm.set(0,0,1).applyQuaternion(from[2].clone().slerp(to[2],k));
  });
  return rig;
}
