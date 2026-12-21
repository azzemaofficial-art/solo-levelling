// La scadenza assoluta sopravvive al blocco del telefono. In pausa si
// conserva invece la durata rimanente, anche se la pagina viene ricaricata.
export function readSessionTimer(saved, id, count, now) {
  if (saved?.id !== id || !Number.isInteger(saved.step) || saved.step<0 || saved.step>=count) return {step:0,timer:null};
  const {step,timer}=saved;
  const valid=Number.isFinite(timer?.total) && timer.total>0 && typeof timer.rest==='boolean' &&
    (timer.paused ? Number.isFinite(timer.left) && timer.left>0 && timer.left<=timer.total*1000 :
      Number.isFinite(timer.until) && timer.until>now && timer.until-now<=timer.total*1000);
  return {step,timer:valid?timer:null};
}

export const secondsLeft=(timer,now)=>Math.max(0, Math.ceil((timer.paused?timer.left:timer.until-now)/1000));
export function toggleTimer(timer,now) {
  if(timer.paused) return {...timer,until:now+timer.left,paused:false};
  return {...timer,left:Math.max(0,timer.until-now),paused:true};
}
export function extraRest(timer) {
  if(!timer.rest) return timer;
  return {...timer,total:timer.total+30,...(timer.paused?{left:timer.left+30000}:{until:timer.until+30000})};
}
