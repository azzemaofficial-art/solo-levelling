// Un solo disegno in coordinate immagine per la diretta e i due replay.
// I bordi degli arti e il busto sono guide grafiche. Solo i cerchi periferici
// corrispondono ai punti del modello. Nessun dato aggiunto alle registrazioni.
import { pointStatus } from './mmaFraming.js';

// Contorno stilizzato intorno al riferimento della testa. I vertici sono
// riutilizzati e non sono una stima del cranio né del movimento del mento.
const headShape=[[-.92,-.42],[-.65,-.92],[-.25,-1.13],[.25,-1.13],[.65,-.92],[.92,-.42],
  [1,.15],[.77,.67],[.39,1],[0,1.08],[-.39,1],[-.77,.67],[-1,.15]];
const sides = ['#63efe0','#b9a2ff'];
const gold = '#ffda89', hips = '#e0a3ff', white = '#edffff', dark = '#08182c';
const mix = (a,b,t=.5) => ({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const length = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);

export function skeletonDrawing(points,w,h,mirrored=false,live=false) {
  const paths=[], dots=[];
  const p=(points || []).map(pt=>{
    // La dissolvenza grafica non deve far apparire certa una mano coperta.
    const state=pointStatus(pt);
    if (pt?.observed<.4) return null;
    if (state!=='clear' && !(live && state==='hidden' && pt.visibility>=.4)) return null;
    return { x:(mirrored ? 1-pt.x : pt.x)*w, y:pt.y*h, weak:state!=='clear' || pt.observed<.65 };
  });
  const clear=i=>p[i] && !p[i].weak;
  const mid=i=>clear(i) && clear(i+1) && mix(p[i],p[i+1]);
  const top=mid(11), base=mid(23);
  const size=Math.min(w,h);
  const torso=top && base ? length(top,base) : size*.31;
  const u=Math.min(size*.011,Math.max(size*.004,torso*.022));
  const path=(vertices,color,weight,opacity=1,fill=0,dash=false)=>{
    paths.push({vertices,color,width:weight*u,opacity,fill,dash});
  };
  const dot=(point,color,radius,ring=false)=>{
    dots.push({point,color,r:radius*u,ring});
  };
  // Un punto poco visibile mantiene solo un tratteggio. Il bordo affusolato
  // resta centrato sull'asse reale, anche in orizzontale o quando il braccio
  // punta verso l'obiettivo.
  function bone(i,j,color,thickness) {
    const a=p[i], b=p[j];
    if (!a || !b) return;
    if (a.weak || b.weak) { path([a,b],color,.85,.44,0,true);return; }
    const d=length(a,b);
    if (d>5*u) {
      const dx=(b.x-a.x)/d,dy=(b.y-a.y)/d;
      const edge=(t,r)=>{
        const m=mix(a,b,t), off=Math.min(d*.16,u*thickness)*r;
        return {x:m.x-dy*off,y:m.y+dx*off};
      };
      path([a,edge(.23,1),edge(.76,.64),b,edge(.76,-.64),edge(.23,-1)],color,.38,.72,.18);
    }
    path([a,b],dark,1.9,.72);
    path([a,b],color,1.1);
  }
  if (top && base) {
    // Di profilo le spalle possono sovrapporsi. Evita sagome incrociate.
    if (length(p[11],p[12])>u*5 && length(p[23],p[24])>u*4 &&
        (p[12].x-p[11].x)*(p[24].x-p[23].x)+(p[12].y-p[11].y)*(p[24].y-p[23].y)>0) {
      const waist=[0,1].map(s=>mix(mix(p[11+s],p[23+s],.7),mix(top,base,.7),.19));
      path([p[11],p[12],waist[1],p[24],p[23],waist[0]],'#adeffe',.52,.68,.09);
      path([p[11],mix(top,base,.21),p[12]],gold,.55,.82);
      path([p[23],mix(top,base,.79),p[24]],hips,.58,.84);
    }
    path([top,base],white,.62,.86);
    dot(base,hips,1.8,true);
  }
  for (const [i,c] of [[11,gold],[23,hips]]) {
    if (clear(i) && clear(i+1)) {
      path([p[i],p[i+1]],dark,2,.75);
      path([p[i],p[i+1]],c,1.1);
    }
  }
  const ears=mid(7);
  const nose=clear(0) && p[0];
  const anchor=ears || nose;
  if (top && anchor && length(anchor,top)<torso*.78) {
    // L'asse della testa segue solo le orecchie visibili. Nelle clip con il
    // solo naso il riferimento resta circolare e non suggerisce una rotazione.
    const d=ears && length(p[7],p[8]);
    const oriented=d>torso*.13 && d<torso*.5;
    const rx=oriented ? d*.55 : Math.min(torso*.132,u*8);
    const ry=oriented ? Math.min(torso*.21,rx*1.25) : rx;
    const sign=oriented && p[7].x>p[8].x ? -1 : 1;
    const cos=oriented ? sign*(p[8].x-p[7].x)/d : 1;
    const sin=oriented ? sign*(p[8].y-p[7].y)/d : 0;
    const neck=length(top,anchor);
    if (neck>ry) path([top,mix(anchor,top,ry/neck)],white,.78,.85);
    if (rx>u*2) path(headShape.map(([x,y])=>({
      x:anchor.x+x*rx*cos-y*ry*sin, y:anchor.y+x*rx*sin+y*ry*cos,
    })),white,.62,.81,.065);
  }
  if (nose) {
    if (clear(2) && clear(5) && length(p[2],p[5])<torso*.36 && length(p[2],p[5])>u*2) {
      path([p[2],p[5]],white,.52,.86);
      for (const i of [2,5]) dot(p[i],white,.74);
    }
    dot(p[0],white,1.36,true);
  }
  for (const [s,c] of sides.entries()) {
    bone(23+s,25+s,c,2.38); bone(25+s,27+s,c,1.84);
    const ankle=27+s, heel=29+s, toe=31+s;
    if ([ankle,heel,toe].every(clear) && length(p[heel],p[toe])<torso*.68) {
      path([p[heel],p[ankle],p[toe]],c,.74,.95,.18);
      path([p[heel],p[toe]],c,1.48);
      if (length(p[heel],p[toe])>u*3) {
        dot(p[heel],'#ffac88',1.18); dot(p[toe],white,1.12);
      }
    }
    bone(11+s,13+s,c,1.95); bone(13+s,15+s,c,1.68);
    const wrist=15+s, pinky=17+s, index=19+s, thumb=21+s;
    // I replay storici si fermano al polso. Scarta i punti troppo lontani
    // per evitare di unire le due mani quando si incrociano.
    const hand=i=>clear(i) && length(p[wrist],p[i])<torso*.36;
    const other=p[16-s];
    const overlap=clear(16-s) && clear(wrist) && length(p[wrist],other)<torso*.10;
    if (!overlap && clear(wrist) && clear(13+s) && hand(index) && hand(pinky)) {
      const outline=[p[wrist],p[pinky],p[index]];
      if (hand(thumb)) outline.push(p[thumb]);
      path(outline,c,.8,.93,.24);
      dot(p[index],white,.78); dot(p[pinky],c,.75);
      if (hand(thumb)) dot(p[thumb],gold,.68);
    }
    for (const i of [11,13,15,23,25,27]) {
      if (!clear(i+s)) continue;
      const isWrist=i===15;
      dot(p[i+s],isWrist?gold:i===23?hips:i===11?gold:c,isWrist?1.88:1.39,true);
    }
  }
  return {paths,dots,u};
}

export function drawSkeleton(ctx,points,w,h) {
  if (!points?.length || !w || !h) return;
  const {paths,dots,u}=skeletonDrawing(points,w,h,false,true);
  ctx.save();
  ctx.lineCap=ctx.lineJoin='round';
  ctx.setLineDash([]);
  for (const {vertices,color,width,opacity,fill,dash} of paths) {
    ctx.beginPath();
    ctx.moveTo(vertices[0].x,vertices[0].y);
    for(let i=1;i<vertices.length;i++) ctx.lineTo(vertices[i].x,vertices[i].y);
    if (fill) {
      ctx.closePath();ctx.fillStyle=color;ctx.globalAlpha=fill;ctx.fill();
    }
    if (dash) ctx.setLineDash([u*1.6,u*1.6]);
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.globalAlpha=opacity;ctx.stroke();
    if (dash) ctx.setLineDash([]);
  }
  ctx.globalAlpha=1;
  for (const {point,color,r,ring} of dots) {
    ctx.beginPath();ctx.arc(point.x,point.y,r,0,Math.PI*2);
    ctx.fillStyle=ring?dark:color;ctx.fill();
    ctx.lineWidth=u*(ring ? .63 : .36);ctx.strokeStyle=ring?color:dark;ctx.stroke();
    if (ring) {
      ctx.beginPath();ctx.arc(point.x,point.y,r*.34,0,Math.PI*2);
      ctx.fillStyle=white;ctx.fill();
    }
  }
  ctx.restore();
}
