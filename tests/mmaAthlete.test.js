import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Group,Vector3} from 'three';
import {createAthlete} from '../src/mma/athlete.js';
import {rigPose} from '../src/mma/rig.js';
import {POSES,sampleKeys,timelineDuration} from '../src/mma/skeleton.js';
import {comboKeys} from '../src/data/mmaMoves.js';

test('modello 3D compatto senza texture, stessi vertici e appoggi in tutte le pose',()=>{
  const root=new Group();
  const draw=createAthlete(root);
  let count=0;
  const buffers=new Map();
  root.traverse(obj=>{
    if (!obj.isMesh) return;
    count+=obj.geometry.attributes.position.count;
    buffers.set(obj,obj.geometry.attributes.position);
    assert.ok(!obj.material.map);
    for (const uniform of Object.values(obj.material.uniforms || {})) assert.ok(!uniform.value?.isTexture);
  });
  assert.ok(count>0 && count<=12000);
  const feet=root.children.filter(obj=>obj.name==='piede');
  assert.equal(feet.length,2);
  for (const [poseKey,pose] of Object.entries(POSES)) {
    const rig=rigPose({poseKey,pose}),copy=JSON.stringify(rig);
    draw(rig); root.updateMatrixWorld();
    assert.equal(JSON.stringify(rig),copy,'mutazione dei dati del coach in '+poseKey);
    for(const [m,buffer] of buffers) {
      assert.equal(m.geometry.attributes.position,buffer);
      assert.ok(m.matrixWorld.elements.every(Number.isFinite),poseKey);
    }
    for (const [i,foot] of feet.entries()) {
      if(rig.sides[i].lift>.01)continue;
      const bottom=new Box3().setFromObject(foot,true).min.y;
      assert.ok(bottom>=-.05 && bottom<.5,poseKey+' '+bottom);
    }
  }
});

test('nella 1-2-3 il rientro dei diretti è graduale, con guantoni stabili e centrati sulle mani',()=>{
  const root=new Group(), draw=createAthlete(root);
  const gloves=root.children.filter(obj=>obj.name==='guantone');
  assert.equal(gloves.length,2);
  const keys=comboKeys(['jab','cross','hook']);
  const speed={},last=[];
  let previous;
  for (let ms=0;ms<timelineDuration(keys);ms+=8) {
    const frame=sampleKeys(keys,ms),pose=rigPose(frame);
    draw(pose);
    gloves.forEach((g,i)=>{
      assert.ok(g.position.distanceTo(pose.sides[i].hand)<.001);
      const axis=new Vector3(0,1,0).applyQuaternion(g.quaternion);
      const arm=pose.sides[i].hand.clone().sub(pose.sides[i].elbow).normalize();
      assert.ok(axis.dot(arm)>.999);
      if (last[i]) assert.ok(last[i].angleTo(g.quaternion)<.4,frame.poseKey+' rotazione troppo rapida');
      last[i]=g.quaternion.clone();
    });
    const hand=pose.sides[frame.tag===1?1:0].hand;
    if (previous?.tag===frame.tag) speed[frame.poseKey]=Math.max(speed[frame.poseKey]||0,previous.hand.distanceTo(hand));
    previous={tag:frame.tag,hand};
  }
  for(const [hit,back] of [['jab','leadBack'],['cross','crossBack']]){
    const ratio=speed[back]/speed[hit];
    assert.ok(ratio>=.85 && ratio<=1.15,back+' '+ratio);
  }
});

test('la cucitura dei pantaloncini segue la coscia nei calci, senza avvitarsi sul fianco',()=>{
  const root=new Group(), draw=createAthlete(root);
  const shorts=root.children.filter(obj=>obj.name==='pantaloncini');
  assert.equal(shorts.length,2);
  for (const id of ['lowKick','bodyKick','headKick','switchKick','teep','check']) {
    const keys=comboKeys([id]),last=[];
    for (let t=0;t<timelineDuration(keys);t+=1000/60) {
      draw(rigPose(sampleKeys(keys,t)));
      shorts.forEach((obj,i)=>{
        if (last[i]) assert.ok(last[i].angleTo(obj.quaternion)<.63,id+' '+t);
        last[i]=obj.quaternion.clone();
      });
    }
  }
});

test('nel diretto al corpo il tallone sale, ma il perno reale e la pianta restano sul tappeto',()=>{
  const root=new Group(), draw=createAthlete(root);
  const foot=root.children.filter(obj=>obj.name==='piede')[1];
  const toes=foot.getObjectByName('avampiede');
  const keys=comboKeys(['bodyCross']);
  let start, highest=0;
  for(let ms=0;ms<timelineDuration(keys);ms+=10) {
    const pose=rigPose(sampleKeys(keys,ms));
    draw(pose);
    root.updateMatrixWorld();
    const pivot=toes.getWorldPosition(new Vector3());
    start??=pivot;
    assert.ok(pivot.distanceTo(start)<.001);
    assert.ok(pivot.distanceTo(pose.sides[1].ball)<.001);
    assert.ok(Math.abs(new Box3().setFromObject(toes,true).min.y)<.01);
    assert.ok(new Vector3(1,0,0).transformDirection(toes.matrixWorld).y**2<1e-8);
    highest=Math.max(highest,foot.position.y);
  }
  assert.ok(highest>15);
});

test('nel double leg le mani scendono insieme ai lati e nello sprawl il bacino resta basso',()=>{
  const [a,b]=rigPose({poseKey:'doubleLeg',pose:POSES.doubleLeg}).sides;
  assert.ok(a.hand.y<55 && Math.abs(a.hand.y-b.hand.y)<2);
  assert.ok(a.hand.z-b.hand.z>35);
  assert.ok(a.hand.x>a.shoulder.x && b.hand.x>b.shoulder.x);
  const sprawl=rigPose({poseKey:'sprawl',pose:POSES.sprawl});
  assert.ok(sprawl.pelvis.y<27 && sprawl.sides.every(s=>s.knee.y>12));
});

test('nella salita del ginocchio e nel richiamo dei calci dita e guantone restano liberi',()=>{
  const root=new Group(), draw=createAthlete(root);
  const feet=root.children.filter(obj=>obj.name==='piede');
  for(const id of ['lowKick','bodyKick','headKick','check','sprawl']) {
    const keys=comboKeys([id]);
    for(let ms=0;ms<timelineDuration(keys);ms+=12) {
      const pose=rigPose(sampleKeys(keys,ms)),rear=pose.sides[1];
      draw(pose);
      root.updateMatrixWorld();
      for (const foot of feet) assert.ok(new Box3().setFromObject(foot,true).min.y>=-.025,id+' '+ms);
      if(id.endsWith('Kick')) assert.ok(rear.hand.distanceTo(rear.shoulder)>16,id+' '+ms);
      if(id==='sprawl') {
        assert.ok(pose.sides.every(s=>s.knee.y>9));
        assert.ok(pose.sides[0].hand.distanceTo(rear.hand)>24,'guantoni incrociati a '+ms);
      }
    }
  }
});
