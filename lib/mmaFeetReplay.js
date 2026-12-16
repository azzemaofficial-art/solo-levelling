import { CLIP_JOINTS } from './mmaClips.js';
import { pointStatus } from './mmaFraming.js';

// Solo fotogrammi archiviati, con coordinate in millesimi e visibilità
// percentuale. Nessuna ricostruzione delle punte nelle vecchie riprese.
export function footProjection(frame,aspect,mirrored=false) {
  function xy(id) {
    const p=frame?.points?.[CLIP_JOINTS.indexOf(id)];
    if (!p || !Number.isFinite(aspect) || aspect<=0 ||
        pointStatus({x:p[0]/1000,y:p[1]/1000,visibility:p[2]/100})!=='clear') return null;
    return [mirrored?1000-p[0]:p[0],p[1]/aspect];
  }
  return [0,1].map(side=>{
    const points=[23,25,27,29,31].map(i=>xy(i+side));
    const [hip,knee,ankle,heel,toe]=points;
    const dist=(a,b)=>a && b ? Math.hypot(a[0]-b[0],a[1]-b[1]) : 0;
    const axis=dist(heel,toe)*aspect>=12;
    let angle=null;
    if (dist(hip,knee)*aspect>=40 && dist(knee,ankle)*aspect>=40) {
      const dx=hip[0]-knee[0], dy=hip[1]-knee[1];
      const u=ankle[0]-knee[0], v=ankle[1]-knee[1];
      angle=Math.round(Math.abs(Math.atan2(dx*v-dy*u,dx*u+dy*v))*180/Math.PI);
    }
    const label=axis?'Tallone e punta visibili':heel && toe?'Punti sovrapposti':!heel && !toe?'Scarpa non leggibile':heel?'Punta non leggibile':'Tallone non leggibile';
    return {points,axis,angle,label};
  });
}
