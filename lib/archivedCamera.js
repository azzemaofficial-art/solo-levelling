import { CLIP_JOINTS } from './mmaClips.js';

// Historical clips store the joint order next to each sequence. Retain the
// observed 2D coordinates and the original verdict, without rejudging a movement.
export function cameraReplay(record, owner) {
  const {id,group,at,groupAt,clip}=record;
  if (!owner || ![id,group].every(v=>typeof v==='string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v)) ||
      ![at,groupAt].every(Number.isFinite) || !Array.isArray(clip?.j) || !Array.isArray(clip?.t) || !clip.t.length)
    throw new Error('Una registrazione storica è incompleta.');
  const title=String(clip.name || clip.combo || clip.move || 'Ripetizione');
  const session={id:group,owner,at:groupAt,title:clip.session!=null ? 'Serie MMA registrata' : 'Esercitazioni registrate',
    historicalCamera:true,mode:'archivio',finished:false};
  const jointIndices=CLIP_JOINTS.map(j=>clip.j.indexOf(j));
  const saved=clip.t.map((t,i)=>{
    const points=jointIndices.map(index=>{
      if (index<0 || !Array.isArray(clip.p?.[i])) return null;
      const v=clip.p[i].slice(index*3,index*3+3);
      return v.length===3 && v.every(Number.isFinite) ? v : null;
    });
    return {t,points,photo:null};
  });
  const verdict=clip.ok===true ? 'confirmed' : clip.ok===false ? 'disputed' : 'unreviewed';
  const rep={id,session:group,sessionAt:groupAt,at,title,first:0,round:clip.n || 1,aspect:clip.aspect>0 ? clip.aspect : 1,
    mirrored:false,count:saved.length,duration:saved.at(-1).t,marks:[],notes:[],verdict,verdictAt:at,
    historicalCamera:true,originalVerdict:verdict,originalWrong:clip.wrong || [],
    explanation:'Fotogrammi dello scheletro registrati dalla camera. Il file originale conserva le coordinate e il giudizio disponibile.'};
  return {session,rep,frames:{id,saved}};
}
