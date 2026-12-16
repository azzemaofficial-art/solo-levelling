import React from 'react';

// Personaggio originale a livelli. Ogni segmento ha asse, scorcio, luce e ombra
// propri. I due lati cambiano ordine quando l'arto posteriore passa davanti.
const ink = '#0a0e20';
const mint = '#51f2da';
const flame = '#ff655b';
const mid = (a,b) => [(a[0]+b[0])/2, (a[1]+b[1])/2];
const angle = ([x,y],[u,v]) => Math.atan2(v-y,u-x)*180/Math.PI;
const place = ([x,y],deg=0) => `translate(${x} ${y}) rotate(${deg})`;

function Segment({ a,b,w,lit,cloth=false }) {
  const d = Math.hypot(a[0]-b[0], a[1]-b[1]);
  const hi = cloth ? '#394369' : lit ? '#ffd6aa' : '#c08a7b';
  return <g transform={place(a,angle(a,b))}>
    <path d={`M0 ${-w} Q${d*.28} ${-w*1.25} ${d} ${-w*.63} q${w} ${w*.65} 0 ${w*1.3} L0 ${w} a${w} ${w} 0 0 1 0 ${-w*2}Z`} fill={cloth ? '#1c2445' : lit ? '#d88967' : '#905666'}/>
    <path d={`M-2 ${-w*.83} L${d*.48} ${-w*.86} ${d} ${-w*.48} ${d*.84} ${w*.04} ${d*.36} ${-w*.04} 0 ${w*.55}Z`} stroke="none" fill={hi}/>
  </g>;
}

function Leg({ hip,knee,foot,near,accent }) {
  const shoeAngle = foot[1] > 188 ? (193-foot[1])*5 : angle(knee,foot)-48;
  return <g>
    <Segment a={hip} b={knee} w={10} lit={near}/>
    <Segment a={knee} b={foot} w={7.6} lit={near}/>
    <g transform={place(hip,angle(hip,knee))}>
      <path d="M-6 -10 L16 -13 29 -11 26 11 2 12 -7 7Z" fill={near?'#2c3658':'#171e3c'}/>
      <path d="M-2 -9 L22 -11 8 -6 22 3 3 1Z" fill="#55668d" stroke="none"/>
      <path d="M24 -12 L28 -11 25 11 21 11Z" fill={accent} stroke="none"/>
      <path d="M0 -7 L17 -8" stroke={accent} strokeWidth="2"/>
    </g>
    <g transform={place(foot,shoeAngle)}>
      <path d="M-4 -9 L4 -9 6 -4 15 0 16 4 Q12 6 -6 4 L-6 -2Z" fill="#151d36"/>
      <path d="M-5 2 L16 2 16 5 -6 5Z" fill="#e1edef" strokeWidth=".8"/>
      <path d="M-4 -7 H4 M1 0 L6 -3 M5 0 L9 -2" stroke={accent} strokeWidth="1.7"/>
    </g>
  </g>;
}

function Arm({ shoulder,elbow,fist,near,accent }) {
  return <g>
    <Segment a={shoulder} b={elbow} w={7.7} lit={near}/>
    <Segment a={elbow} b={fist} w={6.4} lit={near}/>
    <g transform={place(fist,angle(elbow,fist))}>
      <path d="M-17 -6 H-8 V6 H-17Z" fill="#eee7d9"/>
      <path d="M-14 -6 L-11 5 M-17 1 L-9 -4" stroke="#7b7892" strokeWidth=".85"/>
      <path d="M-10 -7 L-4 -8 0 -11 7 -10 11 -5 11 4 7 8 1 8 -2 6 -10 7Z" fill={accent}/>
      <path d="M-7 1 L-2 -2 3 2 10 1 8 6 1 7 -1 5 -8 6Z" fill={ink} opacity=".45" stroke="none"/>
      <path d="M-2 -7 L5 -8 8 -5 2 -6Z" fill="white" stroke="none"/>
      <path d="M-9 -6 V6 M-5 4 Q-2 -2 4 4" fill="none" strokeWidth="1.25"/>
    </g>
  </g>;
}

function Head({ p,wind }) {
  return <g transform={place(p.head, Math.min(42,(p.head[0]-p.neck[0])*1.55))}>
    <path d={`M-9 -6 Q-25 -5 -40 ${1-wind} L-30 ${7-wind} -33 ${9-wind} Q-22 8 -9 -1Z`} fill={flame}/>
    <path d={`M-13 -4 Q-20 1 -31 ${14-wind} L-22 ${12-wind} -12 1Z`} fill="#d53551"/>
    <path d="M-12 -4 L-7 -14 10 -12 14 -6 13 0 17 5 14 6 12 13 8 16 -3 12 -10 3Z" fill="#ffd7a7"/>
    <path d="M-7 -6 L8 -7 4 1 1 5 8 15 -5 12 -10 2Z" fill="#de8665" stroke="none"/>
    <path d="M5 -1 L13 0 10 3 7 3Z" fill="white" strokeWidth=".8"/>
    <path d="M10 0 V2 M4 -4 L13 -1 M9 9 H13" strokeWidth="1.5"/>
    <path d="M-6 10 L-13 6 -12 10 -19 0 -15 1 -22 -10 -15 -8 -19 -19 -8 -15 -10 -24 0 -19 8 -25 6 -19 20 -21 14 -14 21 -14 12 -6 6 -9 0 0 -2 -5 -6 4Z" fill="#13192f"/>
    <path d="M-16 -16 L-7 -12 -8 -20 0 -16 6 -21 3 -16 14 -18 6 -12 -1 -14 -5 -10Z" fill="#465986" stroke="none"/>
    <path d="M-15 -8 Q-6 -13 14 -10 L12 -7 Q-4 -10 -13 -3Z" fill={flame} strokeWidth=".8"/>
    <path d="M-4 0 Q-10 -4 -9 2 Q-6 8 -3 5" fill="#ffb57d" strokeWidth="1"/>
  </g>;
}

function Torso({ p }) {
  const hips=mid(p.hl,p.hr);
  const height=Math.hypot(p.neck[0]-hips[0],p.neck[1]-hips[1]);
  return <g transform={place(hips,angle(hips,p.neck)+90)}>
    <g transform={`scale(1 ${height/57})`}>
      <path d="M-11 -3 L-15 -24 -20 -42 -15 -51 -6 -57 7 -57 16 -52 20 -38 13 -25 12 1 2 9 -10 6Z" fill="#202c4c"/>
      <path d="M-6 -55 L2 -48 8 -55 14 -52 12 -41 18 -36 7 -33 3 -26 -9 -31 -15 -43Z" fill="#475e85" stroke="none"/>
      <path d="M-16 -47 L-11 -31 -4 -23 10 -21 0 -17 11 -12 -9 -14 -10 -8 -14 -21Z" stroke="none" fill="#0f1632"/>
      <path d="M-10 -55 Q3 -40 12 -54 M-16 -34 L-10 -25 -8 -14" stroke={mint} strokeWidth="2.4" fill="none"/>
      <path d="M5 -45 L13 -45 6 -39 10 -39 1 -30 4 -37 0 -37Z" stroke="none" fill="#d2fff5"/>
      <path d="M-13 -10 L12 -10 13 -3 -12 -3Z" fill={flame}/>
      <path d="M1 -9 L-3 1 M3 -9 L6 0" stroke="#ffdcba" strokeWidth="1"/>
    </g>
  </g>;
}

export default function MmaAnimeFigure({ frame,stance,caption,label,highlight }) {
  const p=frame.pose;
  const rearInFront = p.er[0]>p.sl[0] && p.fr[0]>p.fl[0];
  const rearKick = p.kr[0]>p.kl[0] && p.ftr[1]<180;
  const arm = (lead,near) => <Arm shoulder={lead?p.sl:p.sr} elbow={lead?p.el:p.er} fist={lead?p.fl:p.fr} near={near} accent={lead?mint:flame}/>;
  const leg = (lead,near) => <Leg hip={lead?p.hl:p.hr} knee={lead?p.kl:p.kr} foot={lead?p.ftl:p.ftr} near={near} accent={lead?mint:flame}/>;
  const accent=highlight?.startsWith('rear')?flame:mint;
  const support=[p.ftl,p.ftr].filter(a=>a[1]>=185);
  const floor=support.length===1?support[0][0]:mid(p.ftl,p.ftr)[0];
  const wind=Math.min(13,Math.max(0,(Math.max(p.fl[0],p.fr[0],p.ftl[0],p.ftr[0])-205)*.25));
  return <svg className="mma-figure mma-cel" viewBox="0 0 340 220" role="img" aria-label={label}>
    <path d="M0 176H340 M0 196H340 M0 211H340 M0 220L94 176 M73 220L127 176 M267 220L213 176 M340 220L246 176" stroke="#abdbff" opacity=".16" fill="none"/>
    <g transform={stance==='southpaw'?'translate(340 0) scale(-1 1)':undefined}>
      <g transform={`translate(${p.dx} 0)`} stroke={ink} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
        <ellipse cx={floor} cy="198" rx={support.length===1?41:72} ry="6.5" fill={ink} opacity=".62"/>
        {frame.fast?.map((fast,i)=>fast && frame.striking && <polyline key={i} points={frame.trail.map(t=>t[i].join(',')).join(' ')} stroke={accent} strokeWidth="11" opacity=".38" fill="none"/>)}
        {wind>4 && <path d="M42 61H122L105 63Z M16 90H109L82 93Z M62 116H130L117 118Z" fill={accent} opacity=".5" stroke="none"/>}
        {leg(rearKick,false)}
        {arm(rearInFront,false)}
        <path d={`M${p.head} L${p.neck}`} stroke="#d88a68" strokeWidth="13"/>
        {leg(!rearKick,true)}
        <Torso p={p}/>
        <Head p={p} wind={wind}/>
        {arm(!rearInFront,true)}
      </g>
    </g>
    <path d="M10 12 H23 M10 12 V25 M330 12 H317 M330 12 V25" stroke={accent} fill="none"/>
    <text x="170" y="215" textAnchor="middle" fill="#e5fbff" fontSize="9" fontWeight="800" letterSpacing="1.1">{caption}</text>
  </svg>;
}
