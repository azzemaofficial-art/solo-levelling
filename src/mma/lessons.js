// Ogni fase ha una posa da ispezionare, distinta dalle pose di raccordo.
const k=(pose,tag,move=250,hold=100,peak=false)=>({pose,tag,move,hold,peak,curve:'io'});
const start=k('base',0,200,600);
const reset=k('base',2,340,500);
const exit=[k('sideStep',2,240),k('sideSet',2,250,450,true),k('sideStep',2,220),reset];
const jab=[k('leadSet',0),k('jab',0,200,360,true),k('leadBack',0)];
const cross=[k('rearSet',1),k('cross',1,250,380,true),k('crossBack',1)];
const walk=[k('leadStep',1),k('stepped',1,300,500,true),k('rearBack',2,320,250,true),reset];
export const lessons={
  guard:[start,k('tight',1,380,600),...walk.map(step=>({...step,tag:2}))],
  footwork:[start,...walk],
  jab:[start,k('leadSet',0),k('jab',1,200,360,true),k('leadBack',2),reset],
  cross:[start,...cross.slice(0,2),k('crossBack',2),reset],
  combo:[start,...jab,...cross,...exit],
  defense:[start,k('shield',0),k('parry',0,200,320,true),k('tight',1,250,340),...jab.map(s=>({...s,tag:2})),...exit],
  kick:[start,k('bodyKickChamber',0,430,480,true),k('bodyKick',1,350,480,true),k('midArc',2),k('bodyKickChamber',2,350,300,true),reset],
  sprawl:[start,k('crouch',0),k('floorBrace',0,350,380,true),k('sprawl',1,450,620,true),k('floorBrace',2,360),k('crouch',2,360,260,true),reset],
  clinch:[start,k('tight',0),k('reach',1),k('clinch',1,380,570,true),k('tight',2),reset],
};
export const labels={
  guard:['Base','Copertura','Passo corto'],footwork:['Base','Avanza','Arretra'],
  jab:['Guardia','Jab','Rientro'],cross:['Guardia','Diretto','Rientro'],
  combo:['Jab','Diretto','Uscita'],defense:['Parata','Guardia','Jab e uscita'],
  kick:['Ginocchio','Calcio','Richiamo'],sprawl:['Mani a terra','Gambe indietro','Rientro'],
  clinch:['Base','Ingresso','Uscita'],
};
export function lessonPose(keys,phase) {
  const keyIndex=keys.findIndex(s=>s.tag===phase && s.peak);
  return keyIndex<0 ? keys.findIndex(s=>s.tag===phase) : keyIndex;
}
