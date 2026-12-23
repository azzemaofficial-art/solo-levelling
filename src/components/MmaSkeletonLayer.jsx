import React from 'react';
import { skeletonDrawing } from '../../lib/mmaSkeletonDrawing.js';
import { CLIP_JOINTS } from '../../lib/mmaClips.js';

// Non interpola fra due fotogrammi. La sagoma usa le stesse coordinate
// dei punti selezionabili nel replay, compreso lo specchio della selfie.
export default function MmaSkeletonLayer({points,packed,width,height,mirrored,opacity=1}) {
  if (packed) {
    points=[];
    packed.forEach((v,i)=>{
      if (v && CLIP_JOINTS[i]!=null) points[CLIP_JOINTS[i]]={x:v[0]/1000,y:v[1]/1000,visibility:v[2]/100};
    });
  }
  const {paths,dots,u}=skeletonDrawing(points,width,height,mirrored);
  return <g opacity={opacity} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
    {paths.map(({vertices,color,width,opacity,fill,dash},i)=><path key={i}
      d={'M'+vertices.map(v=>v.x+' '+v.y).join('L')+(fill?'Z':'')}
      fill={fill?color:'none'} fillOpacity={fill} stroke={color} strokeWidth={width} strokeOpacity={opacity}
      strokeDasharray={dash ? (u*1.6)+' '+(u*1.6) : undefined}/>)}
    {dots.map(({point:{x,y},r,color,ring},i)=><g key={i}>
      <circle cx={x} cy={y} r={r} fill={ring?'#08182c':color}
        stroke={ring?color:'#08182c'} strokeWidth={u*(ring ? .63 : .36)}/>
      {ring && <circle cx={x} cy={y} r={r*.34} fill="#edffff"/>}
    </g>)}
  </g>;
}
