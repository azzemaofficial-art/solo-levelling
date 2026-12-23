// Le clip brevi delle combo sono spesso molto più piccole dei singoli
// fotogrammi JPEG messi insieme. Salva prima una ripresa per ogni prova.
// I round lunghi restano dopo le sequenze di fotogrammi.
export function planReplayBackup(rows, docs) {
  const clips=[], frames=[], movies=[];
  const sorted=[...rows].sort((a,b)=>b.at-a.at);
  for (const rep of sorted) {
    if (docs.get?.('fotogrammi/'+rep.id)?.archived) continue;
    if (!docs.has('fotogrammi/'+rep.id)) frames.push({rep,kind:'fotogrammi'});
    if (rep.videoType && !docs.has('filmato/'+rep.id)) {
      const small=rep.sessionMode==='combo' && rep.videoBytes>0 && rep.videoBytes<=1024*1024;
      (small ? clips : movies).push({rep,kind:'filmato'});
    }
  }
  return [...clips,...frames,...movies];
}

// La scheda o una parte inviata non sono la conferma di un replay.
// La stessa prova può avere sia fotogrammi sia un video.
export function replayReceipt(rows,docs) {
  let repCount=0, frameCount=0, pending=0, archived=0;
  for (const rep of rows) {
    if (docs.get?.('fotogrammi/'+rep.id)?.archived) {archived++;continue;}
    const frames=docs.has('fotogrammi/'+rep.id);
    if (frames) { repCount++; frameCount+=rep.count || 0; }
    if (!frames || (rep.videoType && !docs.has('filmato/'+rep.id))) pending++;
  }
  return {repCount,frameCount,pending,...(archived && {archived})};
}

export function comboProgress(rows,docs) {
  const combos=rows.filter(r=>r.sessionMode==='combo' && !docs.get?.('fotogrammi/'+r.id)?.archived);
  if (!combos.length) return null;
  const day=new Date(combos.reduce((t,r)=>Math.max(t,r.at),0));
  const recent=combos.filter(r=>new Date(r.at).toDateString()===day.toDateString());
  const videos=recent.filter(r=>r.videoType);
  const films=videos.filter(r=>docs.has('filmato/'+r.id)).length;
  const frames=recent.filter(r=>docs.has('fotogrammi/'+r.id)).length;
  return {at:day.getTime(),date:day.toLocaleDateString('it-IT',{day:'numeric',month:'short'}),total:recent.length,
    films,videos:videos.length,frames,complete:frames===recent.length && films===videos.length};
}

export function comboSummary(combo) {
  const films=combo.videos ? 'Video '+combo.films+'/'+combo.videos+' · ' : '';
  return films+'Replay con fotogrammi '+combo.frames+'/'+combo.total;
}

// Il contenuto include già i JPEG originali in base64. Comprimi il
// documento prima della suddivisione, senza ricampionare le immagini.
export async function compressFrames(raw) {
  if (raw.length<4096 || typeof CompressionStream==='undefined') return raw;
  try {
    const stream=new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'));
    const packed=new Uint8Array(await new Response(stream).arrayBuffer());
    return packed.length<raw.length ? packed : raw;
  } catch { return raw; }
}

export async function decodeDocument(bytes) {
  if (bytes[0]===31 && bytes[1]===139) {
    if (typeof DecompressionStream==='undefined') {
      const {gunzipSync}=await import('fflate');
      bytes=gunzipSync(bytes);
    } else {
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      bytes=new Uint8Array(await new Response(stream).arrayBuffer());
    }
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}
