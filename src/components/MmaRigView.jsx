import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as T from 'three';
import { MOVES } from '../data/mmaMoves';
import { poseGuide } from '../mma/poseGuide';
import { sampleKeys } from '../mma/skeleton';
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
      shoe.rotation.set(0,-rad(s.footAngle),s.pitch,'YXZ');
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
      guide.visible=show && s.lift<.03 && s.stepLift<.15;
      if (!guide.visible) return;
      const angle=rad(s.footAngle);
      guide.position.set(s.ball.x,1.7,s.ball.z);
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
  // La linea è nello spazio del modello. Ruota con l'atleta e resta
  // ancorata alla mano, al piede o al centro seguito quando cambia guardia.
  let trajectory,trail,tip;
  return {
    render(pose,stance,angle,lines,high,focus,overlay,points,studying) {
      if (points && points!==trajectory) {
        trajectory=points;
        const path=new T.TubeGeometry(new T.CatmullRomCurve3(points),40,1.15,7,false);
        if (!trail) {
          const ink=new T.MeshBasicMaterial({color:0xffd77b,transparent:true,opacity:.88,depthTest:false,depthWrite:false});
          trail=new T.Mesh(path,ink);
          tip=new T.Mesh(orb,ink);
          trail.renderOrder=tip.renderOrder=12;
          tip.scale.setScalar(3.2);
          model.add(trail,tip);
        } else {
          trail.geometry.dispose();
          trail.geometry=path;
        }
        tip.position.copy(points.at(-1));
      }
      if (trail) trail.visible=tip.visible=Boolean(points);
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
      axes.forEach((draw,i)=>draw(pose.sides,lines || focus===5 || focus===4 || (i===1 && [1,3].includes(focus))));
      footGuides.forEach((draw,i)=>draw(pose.sides[i],lines || [1,2].includes(focus)));
      const radius=high ? 123 : 460;
      camera.position.set(model.scale.x*radius*Math.sin(rad(angle)),high?544:200,radius*Math.cos(rad(angle)));
      const extent=high?145:studying?105:119;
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
        const anchors=[front.foot,back.foot,front.hip,back.hip,pose.pelvis,front.shoulder,back.shoulder,
          front.hand,back.hand,front.elbow,back.elbow];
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

export const modes=['Senza focus','Corpo','Piedi','Anche','Bacino','Spalle','Pugni'];
const colors=['#68ffde','#ff917b','#68ffde','#ff917b','#e2aaff','#ffdf84','#ffdf84','#68ffde','#ff917b','#68ffde','#ff917b'];
function FocusRings({overlay,focus,guide,arm,paused}) {
  return <svg ref={overlay} className="mma-orbit-rings" viewBox="0 0 340 220" aria-hidden="true" data-paused={paused}>
    {colors.map((color,i)=>{
      const part=[2,2,3,3,4,5,5,6,6,6,6][i];
      const side=part===2?guide.foot:part===3?guide.hip:arm;
      const active=i===4 || side==null || (i>4?1-i%2:i%2)===side;
      const visible=focus===part || (focus===1 && (i<=4 || (i<9 && arm!=null && active)));
      const r=[15,15,6,6,21,9,9,12,12,6,6][i];
      return <g key={i} style={{color}} opacity={active?1:.56} display={visible?'inline':'none'}>
        <circle r={r} fill="none" stroke="#041226" strokeWidth="3" opacity=".7"/>
        <circle r={r} fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray={active?undefined:'3 3'}/>
        {active && <circle className="mma-ring-pulse" r={r} fill="none" stroke="currentColor" strokeWidth="2"/>}
      </g>;
    })}
  </svg>;
}

const guard=rigPose({});
const sole='M-10 0 C-12 -14 10 -16 11 -3 C14 11 6 16 7 28 C7 42 -8 42 -8 29 C-7 14 -11 10 -10 0Z';
function FootDetail({pose,stance}) {
  const sign=stance==='southpaw'?-1:1;
  return <div className="mma-foot-detail">
    <svg viewBox="0 0 300 107" role="img" aria-label="Piedi ingranditi separatamente dall’alto. Punto bianco sull’avampiede e tratteggio in guardia.">
      <path d="M150 5V102" stroke="#30455b"/>
      {pose.sides.map((s,i)=>{
        const rear=i===1, color=colors[i];
        const start=-guard.sides[i].footAngle*sign, end=-s.footAngle*sign;
        const x=150+(rear?1:-1)*sign*75;
        const free=s.lift>.03 || s.stepLift>.15;
        const at=a=>[-34*Math.sin(rad(a)),34*Math.cos(rad(a))].join(' ');
        return <g key={i} transform={'translate('+x+' 39)'} fill={color}>
          <text y="-23" textAnchor="middle" fontSize="11" fontWeight="650">Piede {x>150?'destro':'sinistro'}</text>
          <path d="M0 -17V48" stroke="#678294" strokeDasharray="2 4"/>
          <path d={sole} fill="none" stroke="#a8b8ce" strokeDasharray="3 2" transform={'rotate('+start+')'}/>
          {!free && Math.abs(end-start)>2 && <path d={'M'+at(start)+' A34 34 0 0 '+(end>start?1:0)+' '+at(end)} stroke={color} fill="none" strokeWidth="2.4"/>}
          <g transform={'rotate('+end+')'} opacity={free ? .45 : 1}>
            <path d={sole} fillOpacity=".26" stroke={color} strokeWidth="1.5"/>
            {!free && <><circle r="3.1" fill="#fff"/><circle cy="34" r="3.8"/></>}
          </g>
          <text y="59" fontSize="10" textAnchor="middle" fill="#d2e0ee">{free?(s.lift>.03?'Sollevato':'Passo'):s.foot.y>7.55?'Tallone alto':s.foot.y>6.5?'Tallone leggero':'In appoggio'}</text>
        </g>;
      })}
    </svg>
    <small>Bersaglio ↑ · Bianco sul perno, colore sul tallone.<br/>Il tratteggio indica la guardia iniziale.</small>
  </div>;
}

// Proiezione comune, in prima persona. Non applicare due volte lo specchio
// della camera. Il centro segue anche passi, abbassamenti e cambi di lato.
function BodyMap({pose,stance,focus}) {
  const sign=stance==='southpaw'?-1:1;
  const xy=p=>[80-sign*p.z,80-p.x];
  const line=(a,b,color,width,dashed=false)=>{
    const [x1,y1]=xy(a),[x2,y2]=xy(b);
    return <line {...{x1,y1,x2,y2}} stroke={color} strokeWidth={width} strokeDasharray={dashed?'3 3':undefined} strokeLinecap="round"/>;
  };
  const dot=(p,c,r)=>{const [cx,cy]=xy(p);return <circle {...{cx,cy,r}} fill={c} stroke="#081726" strokeWidth="1.2"/>;};
  const axis=(key,color)=> <g>
    {line(guard.sides[0][key],guard.sides[1][key],'#94a6b9',1,true)}
    {line(pose.sides[0][key],pose.sides[1][key],color,3)}
    {pose.sides.map((s,i)=><g key={i}>{dot(s[key],colors[i],3.7)}</g>)}
  </g>;
  const height=Math.round(pose.pelvis.y-guard.pelvis.y);
  return <div className="mma-body-map">
    <svg viewBox="0 0 160 148" role="img" aria-label="Posizione di piedi, bacino e spalle vista dall’alto">
      <path d="M80 10V143 M12 80H148 M76 14L80 9L84 14" stroke="#3b556a" strokeDasharray="3 3" fill="none"/>
      {pose.sides.map((s,i)=>s.lift>.05 || s.stepLift>.3 ? null :
        <g key={i}>{line(s.heel,s.ball,colors[i],7)}{dot(s.ball,'white',2.4)}</g>)}
      {axis('shoulder','#ffd57a')}{axis('hip','#d398ff')}
      {line(guard.pelvis,pose.pelvis,'white',1.5,true)}{dot(pose.pelvis,'#fff',3)}
    </svg>
    <div><b>Bersaglio ↑</b><span>━ Spalle</span><span>━ Anche</span>
      <span>● Centro del bacino</span><small>{focus===4 ? (Math.abs(height)<2?'Altezza di guardia':height<0?'Bacino più basso':'Bacino più alto') : 'Tratteggio di partenza'}</small>
      <small>{stance==='southpaw'?'Destra':'Sinistra'} in verde</small>
    </div>
  </div>;
}

export default function MmaRigView({frame,stance,caption,label,onFallback,onReady,moveId,paused=false,compact=false,onFocusChange,study,studyFocus,studyAngle,showPath=false}) {
  const overlay=useRef(null);
  const [preferred,setFocus]=useState(1);
  const focus=studyFocus??preferred;
  const points=useMemo(()=>{
    if (!study || !showPath) return null;
    const {keys,start,stop,side,joint}=study;
    return Array.from({length:41},(_,i)=>{
      const p=rigPose(sampleKeys(keys,start+(stop-start)*i/40));
      return p.sides[side][joint] || p[joint];
    });
  },[study,showPath]);
  const guide=poseGuide(frame,stance);
  const limb=MOVES[moveId]?.limb;
  const arm=frame.poseKey==='base'?null:limb==='leadArm'?0:limb==='rearArm'?1:null;
  const title=caption?.toLowerCase().endsWith(guide.name.toLowerCase()) ? caption : [caption,guide.name].filter(Boolean).join(' · ');
  const pose=useMemo(()=>rigPose(frame),[frame]);
  const cue=focus===2 ? guide.feet : [3,4].includes(focus) ? guide.hips :
    focus>=5 ? guide.upper : null;
  const canvas=useRef(null), stage=useRef(null), drag=useRef(null);
  const [angle,setAngle]=useState(studyAngle??36);
  useLayoutEffect(()=>{ if(studyAngle!=null) setAngle(studyAngle); },[studyAngle]);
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
  useLayoutEffect(()=>{
    const element=canvas.current;
    try { stage.current=createStage(element); }
    catch { onFallback(); return; }
    element.addEventListener('webglcontextlost',onFallback);
    return ()=>{
      element.removeEventListener('webglcontextlost',onFallback);
      stage.current?.dispose(); stage.current=null;
    };
  },[onFallback]);
  useLayoutEffect(()=>{stage.current?.render(pose,stance,angle,lines,high,focus,overlay.current,points,study);},[pose,stance,angle,lines,high,focus,points,study]);
  useLayoutEffect(()=>{if(stage.current) onReady?.();},[onReady]);
  return <div className="mma-orbit">
    <div className="mma-orbit-stage">
    <canvas className="mma-figure" ref={canvas} aria-label={label+' in 3D'} role="img"
      onPointerDown={startDrag} onPointerMove={rotate}
      onLostPointerCapture={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}/>
    <FocusRings overlay={overlay} focus={focus} guide={guide} arm={arm} paused={paused}/>
    </div>
    {!study && <div className="mma-orbit-label">{title}</div>}
    {!compact && <>
    <div className="mma-orbit-focus" role="group" aria-label="Focus del movimento">
      {modes.map((name,i)=><button type="button" key={name} aria-label={name} aria-pressed={focus===i}
        onClick={()=>{setFocus(i);onFocusChange?.(i);}}>{i?name:'Off'}</button>)}
    </div>
    {focus===2 && <FootDetail pose={pose} stance={stance}/>}
    {[3,4,5].includes(focus) && <BodyMap pose={pose} stance={stance} focus={focus}/>}
    {focus===1 && <div className="mma-chain-guide">
      <b>Piedi</b><span>{guide.feet}</span><b>Anche</b><span>{guide.hips}</span><b>Busto</b><span>{guide.upper}</span>
    </div>}
    {cue && <div className="mma-orbit-tip">{cue}</div>}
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
    </>}
  </div>;
}
