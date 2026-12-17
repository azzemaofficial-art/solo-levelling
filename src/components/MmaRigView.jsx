import React, { useEffect, useRef, useState } from 'react';
import * as T from 'three';
import { rigPose } from '../mma/rig';

const V = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
const up = V(0,1,0);
const rad = n => n*Math.PI/180;
const cyan = 0x43f5d8, coral = 0xff694e, indigo = 0x283558, navy = 0x101931, white = 0xdbf8ff;

// La scena vive solo nella vista 3D. Si aggiornano le trasformazioni delle
// stesse mesh per ogni fotogramma, senza un secondo orologio o un altro video.
function createStage(canvas) {
  const renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setSize(884,572,false);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-161,161,104,-104,1,1200);
  const model = new T.Group();
  // Il rig usa +Z per il fianco avanzato. Guardando l'atleta di fronte,
  // il suo sinistro è a destra dello spettatore. La guardia si inverte su X.
  model.scale.z = -1;
  scene.add(model, new T.HemisphereLight(0xcbeaff,0x645384,2.1));
  const light=(color,p,intensity)=>{
    const lamp=new T.DirectionalLight(color,intensity);
    lamp.position.copy(p);
    scene.add(lamp);
  };
  light(0xffe6c6,V(3,5,4),2);
  light(0x5cf1ff,V(-2,3,-4),3.7);
  const materials=new Map();
  const mesh=(parent,geometry,color)=>{
    if (!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color,roughness:.65,metalness:.1}));
    const m=new T.Mesh(geometry,materials.get(color));
    parent.add(m);
    return m;
  };
  const orb=new T.SphereGeometry(1,20,14);
  const ball=(parent,color,x,y,z,rx,ry=rx,rz=rx)=>{
    const m=mesh(parent,orb,color);
    m.position.set(x,y,z);
    m.scale.set(rx,ry,rz);
    return m;
  };
  const block=(parent,color,x,y,z,a,b,c)=>{
    const m=mesh(parent,new T.BoxGeometry(a,b,c),color);
    m.position.set(x,y,z);
    return m;
  };
  const tube=(parent,color,start,end)=>mesh(parent,new T.CylinderGeometry(end,start,1,16),color);
  const connect=(m,a,b,from=0,to=1)=>{
    const dir=b.clone().sub(a);
    m.position.copy(a).lerp(b,(from+to)/2);
    m.scale.y=dir.length()*(to-from);
    m.quaternion.setFromUnitVectors(up,dir.normalize());
  };
  const section=(rows,color)=>{
    const shape=rows.map(([y,w])=>new T.Vector2(w,y));
    const m=mesh(model,new T.LatheGeometry(shape,28),color);
    m.scale.x=.64;
    return m;
  };
  const ring=(radius,width,opacity)=>{
    const m=new T.Mesh(new T.RingGeometry(radius-width,radius,96),new T.MeshBasicMaterial({color:0x91cfef,opacity,transparent:true,side:T.DoubleSide}));
    m.rotation.x=-Math.PI/2;
    scene.add(m);
  };
  ring(90,.7,.46);
  ring(86,.28,.45);
  ring(48,.45,.26);
  const grid=new T.GridHelper(230,12,0x96fff0,0x93d8ff);
  grid.material.transparent=true; grid.material.opacity=.13;
  scene.add(grid);
  const shade=new T.Mesh(new T.CircleGeometry(1,48),new T.MeshBasicMaterial({color:0x030916,transparent:true,opacity:.6}));
  shade.rotation.x=-Math.PI/2;
  shade.scale.set(54,24,1);
  model.add(shade);
  const hips=ball(model,indigo,0,0,0,12,11,19);
  const torso=section([[-7,.1],[-5,12],[0,15],[11,14],[26,18],[36,22],[44,23],[49,18],[54,8],[54,0]],indigo);
  const stripe=section([[3,15.4],[8,15.1]],coral);
  const panel=section([[13,15.2],[17,16.3],[23,18]],navy);
  const band=section([[41,23.5],[44,23.5],[45,22.7]],cyan);
  const neck=tube(model,navy,7,8);
  const head=new T.Group();
  model.add(head);
  ball(head,navy,0,0,0,13,16,13);
  ball(head,0x54668a,3,2,0,12,12,12.7);
  ball(head,navy,5,2,0,11,7,13);
  ball(head,cyan,8,2,0,8.5,2,12.7);
  ball(head,0x22304a,8,-6,0,7,7,9.5);
  ball(head,coral,-1,8,0,14.7,3.8,14.3);
  ball(head,navy,-2,11,0,14,7,14);
  for(let i=0;i<7;i++){
    const lock=mesh(head,new T.ConeGeometry(6.6,15,5),i%2?navy:indigo);
    lock.position.set(6-(i%3)*6,15-Math.abs(3-i),3.2*(i-3));
    lock.rotation.z=.45+(i%3)*.28;
    lock.rotation.x=(i-3)*.15;
  }
  for(const s of [-1,1]) {
    const tail=block(head,coral,-21,6,3*s,21,3,2);
    tail.rotation.z=.24*s;
  }

  const limbs=[cyan,coral].map(color=>{
    const shoulder=ball(model,indigo,0,0,0,9);
    const elbow=ball(model,navy,0,0,0,6.2);
    const upper=tube(model,0x576a89,7.8,5.7);
    const forearm=tube(model,indigo,6.6,5.1);
    const wrap=tube(model,white,6.4,6);
    const wrist=tube(model,color,6.5,6.7);
    const fist=ball(model,color,0,0,0,10,11,9.7);
    const cap=ball(model,indigo,0,0,0,12.6,9,12.6);
    const thigh=tube(model,navy,10,7);
    const shorts=tube(model,indigo,13,12);
    const hem=tube(model,color,12.5,12.1);
    const knee=ball(model,0x526886,0,0,0,7.4);
    const shin=tube(model,0x344867,7.2,4.4);
    const sock=tube(model,navy,6.3,5.7);
    const shoe=new T.Group();
    model.add(shoe);
    ball(shoe,indigo,4,-.7,0,12,4.9,6.5);
    ball(shoe,white,5,-4,0,13,2,6.6);
    ball(shoe,color,10,.4,0,7,3.4,6.1);
    block(shoe,color,-5,0,0,3,5,10);
    return s=>{
      shoulder.position.copy(s.shoulder);
      elbow.position.copy(s.elbow);
      connect(upper,s.shoulder,s.elbow);
      connect(forearm,s.elbow,s.hand);
      connect(wrap,s.elbow,s.hand,.46,.74);
      connect(wrist,s.elbow,s.hand,.68,.86);
      fist.position.copy(s.hand);
      fist.quaternion.copy(forearm.quaternion);
      cap.position.copy(s.hip);
      connect(thigh,s.hip,s.knee);
      connect(shorts,s.hip,s.knee,-.1,.57);
      connect(hem,s.hip,s.knee,.51,.59);
      knee.position.copy(s.knee);
      connect(shin,s.knee,s.foot);
      connect(sock,s.knee,s.foot,.68,.98);
      shoe.position.copy(s.foot);
      const heel = Math.min(.38,Math.max(0,(s.foot.y-6)/12 + (s.foot.y>6 ? .028*Math.min(1,s.foot.y-6) : 0)))*(1-s.lift);
      shoe.rotation.set(0,-rad(s.footAngle),-heel+s.lift*(Math.atan2(s.foot.y-s.knee.y,s.foot.x-s.knee.x)+.64),'YXZ');
    };
  });

  // Direzione della scarpa dell'avatar sul piano. Il settore sottile
  // parte dalla guardia disegnata, si nasconde quando il piede si alza.
  const neutral=rigPose({}).sides;
  const footGuides=[cyan,coral].map((color,index)=>{
    const guide=new T.Group();
    model.add(guide);
    const arrow=new T.Group();
    guide.add(arrow);
    const surface=new T.MeshBasicMaterial({color,side:T.DoubleSide});
    const head=new T.Mesh(new T.ConeGeometry(3,6,12),surface);
    head.rotation.z=-Math.PI/2;
    head.position.x=16;
    const line=new T.Mesh(new T.CylinderGeometry(.85,.85,9,10),surface);
    line.position.x=9;
    line.rotation.z=-Math.PI/2;
    arrow.add(head,line);
    const origin=rad(neutral[index].footAngle);
    const geometry=new T.BufferGeometry();
    const arc=new T.BufferAttribute(new Float32Array(25*3),3);
    geometry.setAttribute('position',arc);
    const sweep=new T.Line(geometry,new T.LineBasicMaterial({color,transparent:true,opacity:.85}));
    sweep.frustumCulled=false;
    const dot=new T.Mesh(orb,surface);
    dot.scale.setScalar(1.7);
    dot.position.set(-20*Math.cos(origin),0,-20*Math.sin(origin));
    guide.add(sweep,dot);
    return (s,show)=>{
      guide.visible=show && s.lift<.18 && s.foot.y<12;
      if (!guide.visible) return;
      const angle=rad(s.footAngle);
      guide.position.set(s.foot.x+12*Math.cos(angle),1.7,s.foot.z+12*Math.sin(angle));
      arrow.rotation.y=-angle;
      sweep.visible=dot.visible=Math.abs(angle-origin)>rad(8);
      if (!sweep.visible) return;
      for(let i=0;i<arc.count;i++) {
        const a=origin+(angle-origin)*i/(arc.count-1);
        arc.setXYZ(i,-20*Math.cos(a),0,-20*Math.sin(a));
      }
      arc.needsUpdate=true;
    };
  });

  // Le due linee restano leggibili anche dal lato lontano dal punto di vista.
  const axes=[0xffd57a,0xd398ff].map((color,i)=>{
    const axis=tube(model,color,1.1,1.1);
    const dots=[ball(model,color,0,0,0,2.5),ball(model,color,0,0,0,2.5)];
    for(const obj of [axis,...dots]){
      obj.material.depthTest=false;
      obj.material.depthWrite=false;
      obj.renderOrder=10;
    }
    return (sides,show)=>{
      const [a,b]=sides.map(s=>i===0?s.shoulder:s.hip);
      connect(axis,a,b);
      dots[0].position.copy(a); dots[1].position.copy(b);
      axis.visible=dots[0].visible=dots[1].visible=show;
    };
  });
  return {
    render(frame,stance,angle,lines,high,focus,overlay) {
      const pose=rigPose(frame);
      model.scale.x=stance==='southpaw'?-1:1;
      const tilt=new T.Quaternion().setFromUnitVectors(up,pose.neck.clone().sub(pose.pelvis).normalize());
      for(const m of [torso,panel,band,stripe]){
        m.position.copy(pose.pelvis);
        m.quaternion.copy(tilt);
        m.rotateY(rad(m===stripe ? pose.waist : m===panel ? (pose.waist+pose.chest)/2 : pose.chest));
      }
      hips.position.copy(pose.pelvis);
      hips.rotation.y=rad(pose.waist);
      connect(neck,pose.neck,pose.head,-.33,1);
      head.position.copy(pose.head);
      head.rotation.z=-Math.min(1,Math.max(0,(pose.head.x-pose.neck.x)/16));
      head.rotation.y=rad(pose.chest*.16);
      shade.position.set(pose.pelvis.x,.2,pose.pelvis.z);
      limbs.forEach((draw,i)=>draw(pose.sides[i]));
      axes.forEach((draw,i)=>draw(pose.sides,lines || (i===1 && [1,3].includes(focus))));
      footGuides.forEach((draw,i)=>draw(pose.sides[i],lines || [1,2].includes(focus)));
      const radius=high ? 123 : 460;
      camera.position.set(model.scale.x*radius*Math.sin(rad(angle)),high?544:200,radius*Math.cos(rad(angle)));
      const extent=high?136:focus?119:109;
      camera.top=extent;
      camera.bottom=-extent;
      camera.right=extent*340/220;
      camera.left=-camera.right;
      camera.updateProjectionMatrix();
      camera.lookAt(0,84,0);
      renderer.render(scene,camera);
      // Proiezione sulla stessa camera ortografica. Segue rotazione, vista
      // dall’alto, cambio di guardia e pausa senza un secondo ciclo di render.
      if (focus && overlay) {
        const [front,back]=pose.sides;
        const anchors=[front.foot,back.foot,front.hip,back.hip,pose.pelvis];
        anchors.forEach((p,i)=>{
          const point=model.localToWorld(p.clone()).project(camera);
          overlay.children[i].setAttribute('transform',
            'translate('+(170+170*point.x)+' '+(110-110*point.y)+')');
        });
      }
    },
    dispose() {
      const allocated = new Set();
      scene.traverse(m=>{ if(m.geometry) allocated.add(m.geometry); if(m.material) allocated.add(m.material); });
      allocated.forEach(item=>item.dispose());
      renderer.dispose();
    }
  };
}

const modes=['Senza focus','Corpo','Piedi','Anche','Bacino'];
function FocusRings({overlay,focus,side,paused}) {
  return <svg ref={overlay} className="mma-orbit-rings" viewBox="0 0 340 220" aria-hidden="true" data-paused={paused}>
    {['#68ffde','#ff917b','#ffe39b','#ffe39b','#e2aaff'].map((color,i)=>{
      const part=i<2?2:i<4?3:4;
      const active=i===4 || side==null || i%2===side;
      const r=[16,16,6,6,22][i];
      return <g key={i} style={{color}} opacity={active?1:.48} display={focus===1 || focus===part?'inline':'none'}>
        <circle r={r} fill="none" stroke="#041226" strokeWidth="3" opacity=".7"/>
        <circle r={r} fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray={active?undefined:'3 3'}/>
        {active && <circle className="mma-ring-pulse" r={r} fill="none" stroke="currentColor" strokeWidth="2"/>}
      </g>;
    })}
  </svg>;
}

const guardFeet=rigPose({}).sides;
const sole='M-10 0 C-12 -14 10 -16 11 -3 C14 11 6 16 7 28 C7 42 -8 42 -8 29 C-7 14 -11 10 -10 0Z';

// Vista locale dall'alto di ciascun appoggio. Il punto fisso è l'avampiede.
// Le due impronte sono ingrandite separatamente per evitare che il busto le copra.
function FootDetail({frame,stance}) {
  const sign=stance==='southpaw'?-1:1;
  return <div className="mma-foot-detail">
    <svg viewBox="0 0 300 107" role="img" aria-label="Piedi dall’alto, vista di chi esegue. Tratteggio in guardia e punto bianco sull’avampiede.">
      <path d="M150 5V102" stroke="#30455b"/>
      {rigPose(frame).sides.map((s,i)=>{
        const rear=i===1, color=rear?'#ff987d':'#62f4d9';
        const start=-guardFeet[i].footAngle*sign, end=-s.footAngle*sign;
        const x=150+(rear?1:-1)*sign*75;
        const free=s.lift>.12 || s.foot.y>12;
        const at=a=>[-34*Math.sin(rad(a)),34*Math.cos(rad(a))].join(' ');
        return <g key={i} transform={'translate('+x+' 39)'} fill={color}>
          <text y="-23" textAnchor="middle" fontSize="11" fontWeight="650">{rear?'Dietro':'Avanti'} · {(rear?sign:-sign)>0?'DX':'SX'}</text>
          <path d="M0 -17V48" stroke="#678294" strokeDasharray="2 4"/>
          <path d={sole} fill="none" stroke="#a8b8ce" strokeDasharray="3 2" transform={'rotate('+start+')'}/>
          {!free && Math.abs(end-start)>2 && <path d={'M'+at(start)+' A34 34 0 0 '+(end>start?1:0)+' '+at(end)} stroke={color} fill="none" strokeWidth="2.4"/>}
          <g transform={'rotate('+end+')'} opacity={free?.45:1}>
            <path d={sole} fillOpacity=".26" stroke={color} strokeWidth="1.5"/>
            <circle r="3.1" fill="#fff"/><circle cy="34" r="3.8"/>
          </g>
          <text y="59" fontSize="10" textAnchor="middle" fill="#d2e0ee">{free?'In movimento':s.foot.y>7.9?'Tallone alto':s.foot.y>6.5?'Tallone leggero':'In appoggio'}</text>
        </g>;
      })}
    </svg>
    <small>Vista dall’alto · Bersaglio ↑<br/>Tratteggio in guardia. Il punto colorato segue il tallone.</small>
  </div>;
}

export default function MmaRigView({frame,stance,caption,label,onFallback,moveId,paused=false}) {
  const overlay=useRef(null);
  const [focus,setFocus]=useState(1);
  const side=['hook','bodyHook','leadElbow','lowKick','bodyKick','headKick','rearKnee'].includes(moveId)?0:
    ['cross','bodyCross','rearHook','rearElbow','teep','switchKick'].includes(moveId)?1:null;
  const left=stance==='southpaw'?1:0;
  const sideName=side===left?'sinistro':'destro';
  const cue=focus===3 ? 'Segui i due punti delle anche mentre cambia l’appoggio.' :
    focus===4 ? 'Osserva il centro del bacino e come ruota rispetto alle spalle.' :
    side==null ? 'Guarda gli appoggi e il ritorno in guardia.' :
    'Segui il piede '+sideName+' e la rotazione dell’anca.';
  const canvas=useRef(null), stage=useRef(null), drag=useRef(null);
  const [angle,setAngle]=useState(36);
  const [lines,setLines]=useState(false);
  const [high,setHigh]=useState(false);
  const startDrag=e=>{
    if (!e.isPrimary || e.button!==0) return;
    drag.current={id:e.pointerId,x:e.clientX,angle};
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const rotate=e=>{
    const d=drag.current;
    if (!d || e.pointerId!==d.id) return;
    const turn=Math.round((e.clientX-d.x)*320/e.currentTarget.clientWidth);
    const yaw=d.angle+turn*(stance==='southpaw'?1:-1);
    setAngle(((yaw+180)%360+360)%360-180);
  };
  useEffect(()=>{
    const element=canvas.current;
    try { stage.current=createStage(element); }
    catch { onFallback(); return; }
    element.addEventListener('webglcontextlost',onFallback);
    return ()=>{
      element.removeEventListener('webglcontextlost',onFallback);
      stage.current?.dispose(); stage.current=null;
    };
  },[onFallback]);
  useEffect(()=>{stage.current?.render(frame,stance,angle,lines,high,focus,overlay.current);},[frame,stance,angle,lines,high,focus]);
  return <div className="mma-orbit">
    <div className="mma-orbit-stage">
    <canvas className="mma-figure" ref={canvas} aria-label={label+' in 3D'} role="img"
      onPointerDown={startDrag} onPointerMove={rotate}
      onLostPointerCapture={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}/>
    <FocusRings overlay={overlay} focus={focus} side={side} paused={paused}/>
    </div>
    <div className="mma-orbit-label">{caption}</div>
    <div className="mma-orbit-focus" role="group" aria-label="Focus del movimento">
      {modes.map((name,i)=><button type="button" key={name} aria-label={name} aria-pressed={focus===i}
        onClick={()=>setFocus(i)}>{i?name:'Off'}</button>)}
    </div>
    {focus===2 && <FootDetail frame={frame} stance={stance}/>}
    {focus>0 && <div className="mma-orbit-tip">{cue}</div>}
    <label className="mma-orbit-control">
      <span>Vista</span>
      <input type="range" min="-180" max="180" value={angle} aria-label="Angolo della vista 3D" aria-valuetext={angle+' gradi'} onChange={e=>setAngle(Number(e.target.value))}/>
      <b>{angle}°</b>
    </label>
    <div className="mma-orbit-tools" role="group" aria-label="Punti di vista">
      {[[0,'Lato'],[90,'Fronte'],[-90,'Retro']].map(([value,label])=>
        <button key={value} aria-pressed={!high && angle===value} onClick={()=>{setHigh(false);setAngle(value);}}>{label}</button>)}
      <button aria-pressed={high} onClick={()=>setHigh(v=>!v)}>Alto</button>
      <button aria-pressed={lines} onClick={()=>setLines(v=>!v)}>Assi</button>
    </div>
    {lines && <div className="mma-orbit-key"><span>● Spalle</span><span>● Bacino</span><span>↗ Piedi</span></div>}
  </div>;
}
