import * as T from 'three';

// Il disegno usa le stesse unità di rigPose. Y segue il segmento, X indica il
// davanti del busto, Z il lato avanzato. Nessuna posa è decisa qui.
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const up=v(0,1,0);
const rad=degrees=>degrees*Math.PI/180;
const ink=0x131e38, slate=0x304775, trim=0xaac7eb, chalk=0xe6f1f0;
const skin=0xe39c75, tan=0xd37f61, shade=0x904637, hair=0x101a33;
const front=0x0dddca, rear=0xff4f4a;

// Un anello per ogni sezione [altezza, profondità, larghezza, centro, colore].
// Colori e cuciture sono vertici della superficie. Il modello non carica texture.
function loft(rows, count, modify) {
  const pos=[], colors=[], index=[];
  const rgb=new T.Color();
  rows.forEach(([h,d,w,x=0,color=skin],i)=>{
    for(let j=0;j<count;j++){
      const angle=j*2*Math.PI/count;
      const c=Math.cos(angle), s=Math.sin(angle);
      const p=v(x+c*d,h,s*w);
      rgb.setHex(color);
      modify?.(p,rgb,c,s,i);
      pos.push(p.x,p.y,p.z);
      colors.push(rgb.r,rgb.g,rgb.b);
      if (i===0) continue;
      const a=i*count+j, b=i*count+(j+1)%count;
      index.push(a-count,a,b,a-count,b,b-count);
    }
  });
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Ciocche a sezione triangolare allungate lungo la direzione del taglio.
// Ciascuna cresta ha una faccia più chiara. Un'unica geometria per la testa.
function hairLocks() {
  const positions=[],colors=[];
  const rgb=new T.Color();
  const face=(a,b,c,color)=>{
    rgb.setHex(color);
    for(const point of [a,b,c]) {
      positions.push(point.x,point.y,point.z);
      colors.push(rgb.r,rgb.g,rgb.b);
    }
  };
  function lock(x,y,z,dx,dy,dz,w,depth) {
    const start=v(x,y,z),end=v(dx,dy,dz);
    const along=end.clone().sub(start).normalize();
    const out=v(x,y-3,z).normalize();
    const side=v().crossVectors(along,out).normalize();
    out.crossVectors(side,along);
    const point=(t,s,d)=>start.clone().lerp(end,t).addScaledVector(side,s*w).addScaledVector(out,depth*d);
    const left=point(0,-1,0),right=point(0,1,0),crest=point(.18,0,1.05);
    const l=point(.51,-.72,.35),r=point(.56,.64,.27),peak=point(.53,-.07,1);
    face(left,crest,l,0x1d2c50);
    face(l,crest,peak,0x2d4976);
    face(peak,crest,right,0x14203c);
    face(peak,right,r,0x172648);
    face(l,peak,end,0x16213b);
    face(peak,r,end,0x0b1128);
    face(right,left,l,0x0a1021);
    face(r,right,l,0x0a1125);
    face(r,l,end,0x0a1021);
  }
  for(const s of [-1,1]) {
    lock(-6,4,5*s,-14,2,8*s,4,2.4);
    lock(-2,6,7*s,-10,11,11*s,4.2,2.8);
    lock(2,7,6*s,-4,15,10*s,4,3);
    lock(5,6,6*s,5,-2,9*s,3.8,2.15);
    lock(7.5,9,4*s,9,1,6.6*s,3.7,2.4);
  }
  lock(-4,8,-2,-14,12,-3,5,4);
  lock(-1,11,1,-9,17,3,5,4);
  lock(3,10,-3,-3,19,-1,4,3.4);
  lock(5,8,2,4,16,6,4.9,3);
  lock(7,7,-4,12,3,-5,3.6,2.5);
  lock(8,8,1,12,1,-2,4.9,3.25);
  lock(6,10,1,12,12,-4,4.2,3.2);
  lock(8,9,2,10,5,7,3.2,2.4);
  lock(8,6,2,11,2,4,3.3,1.8);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}

function makeHead(parent,part,detail) {
  const head=new T.Group();
  parent.add(head);
  // Mento, mandibola e zigomi. La cavità sotto l'arcata mantiene leggibile
  // la direzione dello sguardo anche quando una mano copre metà del volto.
  const face=[
    [-11.9,.05,.05,6,shade],[-11.6,2.1,3.2,6,shade],[-10,4.6,5.6,4.1,tan],
    [-8,6.6,6.8,2,tan],[-6,8.1,7.3,.7],[-4.5,9.3,7.7,.1],[-3.4,9.88,7.99,.1],
    [-2,10,8.2,0],[-.6,9.6,8,.1,tan],[.8,9.6,7.8,0,tan],
    [2,10.4,8.2,-.1],[4,10.6,8.3,-.6],[7,9.8,8.1,-.8],
    [10,7.5,6.8,-1],[12,4,4,-1],[12.5,.05,.05,-1],
  ];
  part(head,loft(face,40,(p,rgb,c,s)=>{
    if (c>0 && p.y<5) {
      p.x+=.7*Math.sin(Math.PI*c);
      if (p.y>-4.5 && p.y<1) {
        p.x+=Math.max(0,1-Math.abs(s)*5)*(p.y===-3.4?2.16:p.y<0?1.48:.9);
        if(p.y===-3.4 && c>.99) rgb.setHex(tan);
      }
    }
    if (p.y<-6 && c<.75) rgb.multiplyScalar(.62);
  }));
  const cut=[
    [-1,8.7,7.5,-.4,0x10142b],[-.3,9.95,8.12,-.57,0x1e2844],[1.9,10.52,8.48,-.77,0x192440],
    [5.2,10.89,8.7,-.72,hair],[8,10.78,8.19,-.45,hair],[10.5,9.62,7.50,-.22,hair],
    [12.1,7.62,6.26,.1,hair],[13.35,5.09,4.14,.42,hair],[13.85,0,0,.4,hair],
  ];
  part(head,loft(cut,40,(p,rgb,c,s,i)=>{
    const line=c<0 ? 5*c : 7*Math.min(1,c*1.55);
    p.y+=line*Math.max(0,1-i/5)+p.z*.07;
    if (i<3 && c<0) p.x+=c*c*(2.2-i);
    if (i>=4 && i<7) p.x+=.6*c;
  }),'hair');
  part(head,hairLocks(),'hair');
  for(const s of [-1,1]) {
    detail(head,tan,-.7,-2,s*8,1.8,2.8,1.1).rotation.z=.22;
    const brow=detail(head,hair,9.54,1.58,s*3.9,.53,.57,2.6);
    brow.rotation.set(-s*.24,-s*.44,0);
    const lid=detail(head,0x10162b,9.28,.32,s*3.88,.5,.89,2.5);
    lid.rotation.set(-s*.18,-s*.44,0);
    const eye=detail(head,0xfffcf8,9.42,-.01,s*3.89,.5,.75,2.21);
    eye.rotation.set(-s*.16,-s*.44,0);
    detail(head,0x142747,9.96,.07,s*3.4,.4,.81,.81).rotation.y=-s*.45;
    detail(head,0xeefeff,10.37,.37,s*3.13,.14,.21,.23);
  }
  detail(head,0x532c30,9.27,-6.6,0,.32,.29,2.07);
  return head;
}

function makeTrunk(model,part) {
  const sections=[
    [-1,9.2,12.6,0,ink],[6,10.6,14.4,0,ink],[10,10.4,14,.2,slate],
    [15,10.7,14,.6,slate],[20,11.1,14.8,.35,slate],[25,11.4,16.3,-.3,slate],
    [30,12,17.9,-.6,slate],[34,12.5,19,-.25,slate],[38,13.3,19.5,.2,slate],
    [42,13.1,20,.4,slate],[45,11.8,20.2,.25,slate],[48,10.1,19.6,-.3,slate],
    [50,9.2,16.9,-.5,slate],[52.7,8.2,11.4,-.9,slate],
    [54,7.6,8.6,-.7,ink],[54.8,7.5,8,-.4,ink],[55,.01,.01,0,ink],
  ];
  const surface=loft(sections,40,(p,rgb,c,s,i)=>{
    const edge=Math.abs(s);
    // Cuciture laterali e inserto a V sulla schiena.
    if (edge>.87 || (c<0 && p.y<22+17*edge)) rgb.multiplyScalar(.43);
    if (i===7 || i===8 || i===9) {
      if(c>0) p.x+=1.3*Math.sin(edge*Math.PI);
      if(c<0) p.x-=1.4*Math.sin(edge*Math.PI);
    }
    if (c<0 && edge<.06) rgb.multiplyScalar(.65);
    // La fascia segue la rotazione del torace senza pieghe fra gli anelli.
    if (i>=7 && i<=12) {
      p.y-=(c>0?3.5:5)*Math.abs(c)*[.18,.5,.75,1,1,.6][i-7];
      if (i===11 || i===10) rgb.setHex(0x637eb1);
      if (c>0 && edge<.46 && (i===9 || i===10)) rgb.setHex(i===9?0x1a335a:0x87bfec);
    }
    if (i>=13 && c>0) p.y-=c*2;
    if (i===10 && c>0 && edge<.46) p.y+=3*edge-2;
    if (i===9 && c>0 && edge<.46) p.y+=4*edge-2;
    if (i>=4 && i<10 && c>0 && edge>.76 && edge<.87) rgb.setHex(0x1e3153);
    if (i>=3 && i<=9 && edge>.88 && edge<.98) rgb.setHex(0x3e77ac);
  });
  const trunk=part(model,surface,'fabric');
  const positions=surface.attributes.position;
  const rest=positions.array.slice();
  positions.setUsage(T.DynamicDrawUsage);
  surface.attributes.normal.setUsage(T.DynamicDrawUsage);
  const axis=v();
  // Il giro del bacino precede quello delle spalle. Si aggiornano soltanto
  // le sezioni della maglia, senza ricreare una geometria a ogni fotogramma.
  return pose=>{
    axis.subVectors(pose.neck,pose.pelvis);
    const length=axis.length();
    trunk.position.copy(pose.pelvis);
    trunk.quaternion.setFromUnitVectors(up,axis.normalize());
    const rise=(pose.sides[0].shoulder.y-pose.sides[1].shoulder.y)/2;
    sections.forEach(([h],i)=>{
      const t=T.MathUtils.smoothstep(h,6,46);
      const angle=rad(pose.waist+(pose.chest-pose.waist)*t);
      const c=Math.cos(angle),s=Math.sin(angle);
      for(let j=i*40;j<(i+1)*40;j++) {
        const x=rest[3*j], y=rest[3*j+1], z=rest[3*j+2];
        const dy=t*(Math.abs(rise)+rise*z/19)*Math.min(1,Math.max(0,(55-h)/9));
        positions.setXYZ(j,x*c+z*s,y*length/54+dy,z*c-x*s);
      }
    });
    positions.needsUpdate=true;
    surface.computeVertexNormals();
  };
}

function makeGlove(model,part,detail,color,sign) {
  const glove=new T.Group();
  glove.name='guantone';
  model.add(glove);
  const padded=[
    [-11.5,.1,.1,0,ink],[-11.3,5.55,5,0,ink],[-10.6,5.9,5.2,0,chalk],
    [-9.9,6,5.4,0,chalk],[-9.6,6.1,5.4,0,ink],[-6.3,6.4,5.7,0,ink],
    [-6,6.4,5.8,0,color],[-5,6.7,6,0,color],[-4.8,6.45,5.9,0,ink],
    [-4.3,6.4,5.8,0,color],[-1,7.55,6.6,0,color],[3,7.8,6.9,0,color],
    [5.4,7.45,6.7,0,color],[6.15,7.2,6.55,0,color],[7.2,6.65,5.8,0,color],
    [8.2,5.1,4,0,color],[8.65,.01,.01,0,color],
  ];
  part(glove,loft(padded,24,(p,rgb,c,s,i)=>{
    // Dorso colorato e palmo scuro. Il segno bianco segue le nocche.
    if(i>8){
      if (s>.33) rgb.setHex(ink);
      p.z-=.8;
      if (s<-.65 && (i===12 || i===13)) rgb.setHex(chalk);
      if (s<-.4) p.z-=.9*Math.abs(c);
    }
  }),'leather');
  const thumb=detail(glove,color,sign*4.55,.55,3.8,2.85,5.65,2.6,'leather');
  thumb.rotation.z=sign*.48;
  thumb.rotation.x=.25;
  return glove;
}

function makeArm(model,part,detail,color,sign) {
  const upper=part(model,loft([
    [-4.5,.1,.1,0,tan],[-3.4,3.3,3.1,0,tan],[-1,4.7,4.65,0,tan],
    [2,5.05,4.85],[6,5.12,5.1],[12,6.58,5.85],[16,6.84,6.15,0,tan],
    [19,6,5.9,0,tan],[20,.1,.1,0,tan],
  ],20));
  const sleeve=part(model,loft([
    [15.7,.1,.1,0,ink],[15.9,7.2,6.62,0,ink],[16.4,7.28,6.7,0,color],
    [17.6,7.3,6.82,0,color],[18,7.3,6.87,0,ink],[20,7.3,7,0,ink],
    [23,7.65,7.4,0,slate],[27,8.65,8.2,0,slate],[31,8.8,8.26,0,slate],
    [34,8.2,7.9,0,slate],[37.25,6.8,6.1,0,slate],[39,4.4,4.35,0,slate],
    [40.3,.1,.1,0,slate],
  ],20),'fabric');
  const forearm=part(model,loft([
    [-4.3,.1,.1,0,tan],[-3.5,3.54,3.35,0,tan],[-1.4,4.68,4.5,0,tan],[1.5,5,4.94],
    [5.5,5.95,5.45],[9,6.1,5.6],[13,5.58,5.2],[19,4.48,4.48],[24,3.92,3.78,0,tan],
    [28,4.1,3.5,0,tan],[31,.1,.1,0,tan],
  ],20));
  const glove=makeGlove(model,part,detail,color,sign);
  const frame=new T.Matrix4(),side=v(),across=v(),along=v();
  return ({shoulder,elbow,hand,palm})=>{
    along.subVectors(shoulder,elbow).normalize();
    upper.position.copy(elbow);
    upper.quaternion.setFromUnitVectors(up,along);
    sleeve.position.copy(elbow);
    sleeve.quaternion.copy(upper.quaternion);
    along.subVectors(hand,elbow).normalize();
    side.copy(palm).addScaledVector(along,-palm.dot(along));
    if (side.lengthSq()<1e-4) {
      side.set(0,1,0).addScaledVector(along,-along.y);
      if (side.lengthSq()<1e-4) side.set(1,0,0).addScaledVector(along,-along.x);
    }
    side.normalize();
    across.crossVectors(along,side);
    frame.makeBasis(across,along,side);
    glove.position.copy(hand);
    glove.quaternion.setFromRotationMatrix(frame);
    forearm.position.copy(elbow);
    forearm.quaternion.copy(glove.quaternion);
  };
}

function makeFoot(model,part) {
  const foot=part(model,loft([
    [-6,0,0,3.5,tan],[-6,8.65,4.2,3.35,tan],
    // Il rig alza il tallone di 12·sin(angolo). La suola rotola su un
    // arco di raggio 6 centrato sull'avampiede, anche nello sprawl.
    ...[.18,.36,.54,.72,.90,1.08].map(a=>{
      const toe=12+6*Math.sin(a), heel=-5.4-1.6*a;
      return [-6*Math.cos(a),(toe-heel)/2,4.55+.45*a,(toe+heel)/2];
    }),
    [-2.55,11.9,4.95,5.05],[-1,9.3,4.55,2.67],
    [.8,6.46,4.06,.2],[3,4.65,3.82,-.3,tan],[5.3,3.44,3.44,-.45,tan],[6,.01,.01,0,tan],
  ],24,(p,rgb,c,s)=>{
    p.z*=c<0 ? (1-.34*c)*(1+.55*c) : 1+.17*c;
  }));
  part(foot,loft([
    [-4.25,.1,.1,0,ink],[-3.6,6.9,5.18,1,ink],[-2.8,7.8,5.25,1.3,ink],
    [-.7,7.3,5.05,1.6,ink],[1.4,6.1,4.88,.5,ink],[2.5,5.1,4.4,.15,ink],
    [3.65,4.7,4.22,0,ink],[4,4.66,4.18,0,ink],[4.4,.05,.05,0,ink],
  ],20),'fabric');
  // Le dita rimangono in appoggio quando il tallone gira e si
  // distendono insieme al piede appena questo si stacca dal tappeto.
  const toes=part(foot,loft([
    [-6,.01,.01,2.4,tan],[-6,4.4,3.54,2.45,tan],[-5.48,5.25,4.32,2.72],
    [-4.47,5.6,4.55,2.82],[-3.4,5.1,4.4,2.6],[-2.25,4.26,3.94,1.52],
    [-1.25,3,2.8,.24],[-.7,.01,.01,0],
  ],20));
  toes.name='avampiede';
  toes.position.x=12;
  return {foot,toes};
}

function makeLeg(model,part,color,sign) {
  const thigh=part(model,loft([
    [-5.9,.05,.05,0,tan],[-4.8,3.95,3.85,0,tan],[-2.45,5.82,5.35,.2],
    [.35,6.4,5.47,.3],[3,6.2,5.65,0],[6,6.08,6.32,-.1],[12,7.6,7.34,.4],
    [18,9.12,8.3,.3],[23,9.48,9,.2,tan],[30,9,8.9,0,tan],[33,.1,.1,0,tan],
  ],24));
  // Piedi liberi, pantaloncini con inserti colorati sul lato esterno.
  const shorts=part(model,loft([
    [19.9,.1,.1,0,ink],[20,10.68,9.91,0,ink],[20.6,10.86,10.05,0,color],
    [21.72,10.89,10.1,0,color],[22.08,10.83,10.05,0,ink],[24,10.9,10.17,0,ink],
    [28,11,10.35,0,ink],[34,11.22,10.54,-.54,ink],[39,11.6,10.56,-.52,ink],
    [43,11.51,10.41,-.5,ink],[47,10.2,9.3,-.24,ink],[50,7.36,6.77,0,ink],[52,.1,.1,0,ink],
  ],32,(p,rgb,c,s,i)=>{
    if (s*sign>.45) {
      p.y+=Math.max(0,1-i/8)*4*(s*sign-.45);
      if (i>=4 && s*sign>.85) rgb.setHex(s*sign>.96?slate:0x1e2b40);
      if (i>=5 && i<=7 && c>.1 && c<.35) rgb.setHex(color);
    }
  }),'fabric');
  shorts.name='pantaloncini';
  const calf=part(model,loft([
    [-2,.1,.1,0,ink],[-1,3.48,3.5,0,ink],[3,4.04,3.96,-.26,ink],
    [5.8,4.02,4.01,-.21,ink],[7,4.01,4.04,-.2,ink],[7.4,4,4,-.17,color],
    [8.7,4.11,4.08,-.14,color],[9.1,4.03,3.91,-.14,tan],[13,4.03,3.96,-.3],
    [19.6,4.88,4.61,-.95],[26,6.34,5.47,-1.7],[29.5,6.69,5.8,-1.46],
    [34,6.4,5.7,-.96],[39,5.59,5.08,-.25],[42.5,5.94,5.26,0,tan],
    [46,4.75,4.12,0,tan],[48,.1,.1,0,tan],
  ],24));
  const {foot,toes}=makeFoot(model,part);
  foot.name='piede';
  const along=v(),side=v(),forward=v(),basis=new T.Matrix4();
  const link=(mesh,a,b,angle,incline=0)=>{
    along.subVectors(b,a).normalize();
    side.set(Math.sin(angle),incline,Math.cos(angle));
    forward.crossVectors(along,side);
    if(forward.lengthSq()<1e-4) forward.crossVectors(along,up);
    forward.normalize();
    side.crossVectors(forward,along);
    mesh.position.copy(a);
    mesh.quaternion.setFromRotationMatrix(basis.makeBasis(forward,along,side));
  };
  return (s,waist)=>{
    // Quando il ginocchio sale di lato, il fianco orizzontale si avvicina
    // all’asse della coscia. Inclina con la gamba il riferimento esterno
    // della cucitura, altrimenti questa si avvita vicino al calcio alto.
    link(thigh,s.knee,s.hip,rad(waist),.45*sign*s.lift);
    shorts.position.copy(thigh.position);
    shorts.quaternion.copy(thigh.quaternion);
    link(calf,s.foot,s.knee,-rad(s.footAngle));
    foot.position.copy(s.foot);
    foot.rotation.set(0,-rad(s.footAngle),s.pitch,'YXZ');
    toes.rotation.z=-s.pitch*(1-T.MathUtils.smoothstep(s.ball.y,6,14));
  };
}

// Tre livelli di luce e una linea d'inchiostro lungo il profilo.
// La luce è relativa alla vista. Gli stessi bordi restano leggibili
// ruotando la camera o passando alla guardia opposta. Un solo passaggio.
function cel(shininess) {
  const mat=new T.ShaderMaterial({
    vertexColors:true,
    uniforms:{shine:{value:shininess}},
    vertexShader:`
      varying vec3 tint;
      varying vec3 viewNormal;
      void main(){
        tint=color;
        viewNormal=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }
    `,
    fragmentShader:`
      varying vec3 tint;
      varying vec3 viewNormal;
      uniform float shine;
      float band(float threshold,float value) {
        float aa=max(.012,.65*fwidth(value));
        return smoothstep(threshold-aa,threshold+aa,value);
      }
      void main(){
        vec3 n=normalize(viewNormal);
        float key=dot(n,vec3(-.425,.74,.52));
        vec3 base=mix(vec3(.29,.28,.46),vec3(.69,.61,.72),band(-.16,key));
        base=mix(base,vec3(1.13,1.04,1.03),band(.36,key));
        vec3 rgb=tint*base;
        float glint=band(.955,dot(n,vec3(-.24,.42,.875)));
        rgb+=shine*glint*vec3(.81,.93,1.);
        float rim=band(.77,dot(n,vec3(.89,.46,-.08)));
        rgb+=rim*vec3(.10,.22,.35);
        rgb=mix(vec3(.002,.003,.014),rgb,band(.245,n.z));
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }
    `,
  });
  return mat;
}

export function createAthlete(model) {
  const materials={
    fabric:cel(.014),
    body:cel(.044),
    leather:cel(.39),
    hair:cel(0),
  };
  function part(parent,geometry,type='body') {
    const m=new T.Mesh(geometry,materials[type]);
    parent.add(m);
    return m;
  }
  function detail(parent,color,x,y,z,rx,ry,rz,type) {
    const geometry=new T.SphereGeometry(1,12,10);
    const rgb=new T.Color(color);
    const colors=new T.BufferAttribute(new Float32Array(geometry.attributes.position.count*3),3);
    for(let i=0;i<colors.count;i++) colors.setXYZ(i,rgb.r,rgb.g,rgb.b);
    geometry.setAttribute('color',colors);
    const d=part(parent,geometry,type);
    d.position.set(x,y,z);
    d.scale.set(rx,ry,rz);
    return d;
  }
  const trunk=makeTrunk(model,part);
  const waist=part(model,loft([
    [-12,.05,.05,-1,ink],[-9.2,9.1,14.7,-1,ink],[-5,12.12,18.55,-1,ink],
    [1,12.36,18.09,-1,ink],[5,11.44,15.9,0,ink],[5.3,11.51,15.75,0,slate],
    [8.78,11.15,15.08,0,slate],[9.15,11.14,15.08,0,trim],
    [9.58,11.09,15,0,trim],[9.67,.1,.1,0,ink],
  ],32,(p,rgb,c,s,i)=>{
    if (i===6 && c>.96) rgb.setHex(chalk);
  }),'fabric');
  const neck=part(model,loft([
    [-8,.1,.1,0,tan],[-6,8.35,7.9,0,tan],[0,7.6,6.85,0,tan],
    [4,6.5,6.22,0,tan],[10,6.61,6.05,-.65,shade],[15,7.3,6.85,-.85,shade],
    [19,.1,.1,0,shade],
  ],24));
  const head=makeHead(model,part,detail);
  const limbs=[front,rear].map((color,i)=>({
    arm:makeArm(model,part,detail,color,i===0?1:-1),
    leg:makeLeg(model,part,color,i===0?1:-1),
  }));
  const direction=v();
  return pose=>{
    trunk(pose);
    waist.position.copy(pose.pelvis);
    waist.rotation.y=rad(pose.waist);
    neck.position.copy(pose.neck);
    neck.quaternion.setFromUnitVectors(up,direction.subVectors(pose.head,pose.neck).normalize());
    head.position.copy(pose.head);
    head.rotation.set(0,rad(pose.chest*.16),-.08-Math.max(-.1,direction.x*.5),'YXZ');
    limbs.forEach(({arm,leg},i)=>{
      arm(pose.sides[i]);
      leg(pose.sides[i],pose.waist);
    });
  };
}
