import { createHash, randomBytes } from 'node:crypto';
import { kvCommand } from './kv.js';
import { EMANUELE_CHAT_ID } from '../src/utils/fuelPlan.js';
import { backupLiftCount } from '../src/utils/liftMemory.js';

const root = 'solo:personal-backup:v1:' + EMANUELE_CHAT_ID + ':';
const cookie = '__Host-solo-backup';
const site = () => new URL(process.env.SITE_URL || 'https://solo-levelling-steel.vercel.app').origin;
const sha = value => createHash('sha256').update(value).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const MAX_CHUNKS = 1024;
const lua = (script, keys, args = []) => kvCommand(['EVAL', script, keys.length, ...keys, ...args]);
const get = async key => (await lua("return {redis.call('GET',KEYS[1]) or ''}", [key]))[0];
const chunkKey = hash => root + 'chunk:' + hash;
const manifestKey = hash => root + 'manifest:' + hash;
const catalog = root + 'documents';
const history = name => root + 'history:' + name;

export async function makeBackupCode(message) {
  if (message?.chat?.type !== 'private' || String(message.chat.id) !== EMANUELE_CHAT_ID ||
      String(message.from?.id) !== EMANUELE_CHAT_ID) return null;
  const code = randomBytes(10).toString('hex').toUpperCase();
  const [created] = await lua(`
    if not redis.call('SET', KEYS[1], '1', 'NX', 'EX', 30) then return {0} end
    redis.call('SET',KEYS[2],'1','EX',900)
    return {1}`, [root + 'code-cooldown',root + 'code:' + sha(code)]);
  return created ? code.match(/.{4}/g).join('-') : null;
}

const commitScript = `
  local old=redis.call('HGET',KEYS[1],ARGV[1])
  if old and string.sub(old,1,64)==ARGV[3] then return {'saved',string.sub(old,66)} end
  if (old and string.sub(old,1,64) or '')~=ARGV[2] then return {'conflict'} end
  for i=4,#KEYS do if redis.call('EXISTS',KEYS[i])==0 then return {'incomplete'} end end
  for i=4,#KEYS do redis.call('PERSIST',KEYS[i]) end
  redis.call('SET',KEYS[2],ARGV[5])
  redis.call('ZADD',KEYS[3],ARGV[4],ARGV[3])
  redis.call('HSET',KEYS[1],ARGV[1],ARGV[3]..'|'..ARGV[4])
  return {'saved',ARGV[4]}`;

const saveManifest = (name, previous, hash, chunks) => lua(commitScript,
  [catalog,manifestKey(hash),history(name),...chunks.map(chunkKey)],
  [name,previous,hash,Date.now(),JSON.stringify(chunks)]);
const stage = (hash, part) => lua("redis.call('SET',KEYS[1],ARGV[1],'NX','EX',172800); return {1}",[chunkKey(hash)],[part]);

// The existing authenticated Obsidian bridge can append a dated, immutable historical source.
export async function archiveVerifiedSource(source) {
  const data = Buffer.from(JSON.stringify(source));
  if (!data.length || data.length > 2000000) throw new Error('Dimensione archivio non valida');
  const chunks = [];
  for (let i=0; i<data.length; i+=96000) {
    const part = data.subarray(i,i+96000).toString('base64'), hash = sha(part);
    await stage(hash,part); chunks.push(hash);
  }
  const hash = sha(chunks.join(':'));
  const name = (source.format==='registro-camera-v1' ? 'registro/' :
    source.format==='statistiche-combo-v1' ? 'combo/' : 'origine/') + hash;
  const [state,savedAt] = await saveManifest(name,'',hash,chunks);
  if (state !== 'saved') throw new Error('Archivio incompleto');
  return {hash,savedAt:Number(savedAt)};
}
export async function readVerifiedSource(hash) {
  if (!digest(hash)) return null;
  const [present]=await lua("return {redis.call('HEXISTS',KEYS[1],ARGV[1])+redis.call('HEXISTS',KEYS[1],ARGV[2])+redis.call('HEXISTS',KEYS[1],ARGV[3])}",[catalog],['origine/'+hash,'registro/'+hash,'combo/'+hash]);
  if (!present) return null;
  return readBackupContent(hash);
}
async function readBackupContent(hash) {
  const chunks=JSON.parse(await get(manifestKey(hash)));
  if (sha(chunks.join(':'))!==hash) throw new Error('Indice danneggiato');
  const bytes=[];
  for (const id of chunks) {
    const part=await get(chunkKey(id));
    if (!part || sha(part)!==id) throw new Error('Parte mancante');
    bytes.push(Buffer.from(part,'base64'));
  }
  return JSON.parse(Buffer.concat(bytes).toString('utf8'));
}

// Owner-only maintenance report. Never returns the cookies, device IDs,
// photos, journal text or the raw player profile.
export async function personalBackupStatus() {
  const devices=new Map();
  let cursor='0';
  do {
    const [next,fields]=await kvCommand(['HSCAN',catalog,cursor,'MATCH','profilo/*','COUNT',80]);
    for (let i=0;i<fields.length;i+=2) devices.set(fields[i],fields[i+1]);
    cursor=String(next);
  } while (cursor!=='0');
  let best=null,lastSaved=null,lastLiftCount=null;
  for (const entry of devices.values()) {
    const [hash,stamp]=entry.split('|'), savedAt=Number(stamp);
    const data=await readBackupContent(hash);
    if (data?.shadow_monarch_tg_chat_id!==EMANUELE_CHAT_ID) continue;
    const stats=JSON.parse(data.shadow_monarch_stats || '{}') || {};
    const workouts=JSON.parse(data.shadow_monarch_training_log_v1 || '[]');
    const candidate={level:Number(stats.level)||1,xp:Number(stats.exp)||0,workouts:Array.isArray(workouts)?workouts.length:0,savedAt};
    if (!best || (candidate.level-best.level || candidate.xp-best.xp || savedAt-best.savedAt)>0) best=candidate;
    if (!lastSaved || savedAt>lastSaved) {
      lastSaved=savedAt;
      lastLiftCount=backupLiftCount(data);
    }
  }
  return {devicesWithCopies:devices.size,lastSaved,lastLiftCount,best};
}

const ownName = (name,device) => typeof name === 'string' && (name === 'profilo/'+device ||
  new RegExp('^(seduta|ripetizione)/'+device+'/[a-zA-Z0-9_-]{1,100}$').test(name) ||
  /^(fotogrammi|filmato)\/[a-zA-Z0-9_-]{1,100}$/.test(name));
const readName = name => typeof name === 'string' && name.length <= 160 &&
  /^(profilo|seduta|ripetizione|fotogrammi|filmato|origine)\/[a-zA-Z0-9_/-]+$/.test(name);

const cookieToken = req => String(req.headers?.cookie || '').split(/;\s*/).find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1);
// Il telefono abbinato con /salvataggio: id del dispositivo, oppure vuoto.
export async function pairedDevice(req) {
  const token = cookieToken(req);
  return digest(token) ? await get(root+'device:'+sha(token)) : '';
}

export function backupEntries(fields, supportsArchive) {
  const entries=[];
  for (let i=0;i<fields.length;i+=2) {
    const name=fields[i], [hash,t,flag]=fields[i+1].split('|');
    const archived=name.startsWith('fotogrammi/') && ['mac','mac-video'].includes(flag);
    const entry={name,hash,savedAt:Number(t),...(archived && {archived:true})};
    entries.push(entry);
    // I client precedenti controllano solo la presenza del nome. La scheda
    // con sole pose è priva di videoType e non avvia il download del video.
    if (archived && flag==='mac-video' && !supportsArchive)
      entries.push({...entry,name:'filmato/'+name.slice('fotogrammi/'.length)});
  }
  return entries;
}

export async function personalVault(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if (req.method !== 'POST') return res.status(405).end();
  if (req.headers?.origin !== site()) return res.status(403).json({error:'Origine non valida.'});
  const { action, code, chunks, part, hash, name, previous, cursor = '0', offset = 0 } = req.body || {};
  const invalid = () => res.status(400).json({error:'Richiesta di backup non valida.'});
  try {
    if (action === 'abbina') {
      const clean = typeof code === 'string' && code.length < 50 ? code.replace(/[-\s]/g,'').toUpperCase() : '';
      if (!/^[0-9A-F]{20}$/.test(clean)) return invalid();
      const token = randomBytes(32).toString('hex'), device = randomBytes(12).toString('hex');
      const [ok] = await lua(`
        if redis.call('DEL',KEYS[1])~=1 then return {0} end
        redis.call('SET',KEYS[2],ARGV[1],'EX',31536000)
        return {1}`,[root+'code:'+sha(clean),root+'device:'+sha(token)],[device]);
      if (!ok) return res.status(401).json({error:'Codice scaduto o già utilizzato. Richiedine uno con /salvataggio.'});
      res.setHeader('Set-Cookie',cookie+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=31536000');
      return res.status(200).json({device});
    }
    const token = cookieToken(req);
    const device = await pairedDevice(req);
    if (action === 'dispositivo') return res.status(200).json({device:device || null});
    if (!device) return res.status(401).json({error:'Collega questo dispositivo con /salvataggio.'});
    if (action === 'scollega') {
      await lua("return {redis.call('DEL',KEYS[1])}",[root+'device:'+sha(token)]);
      res.setHeader('Set-Cookie',cookie+'=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0');
      return res.status(200).json({ok:true});
    }
    if (action === 'indice' && /^\d{1,20}$/.test(String(cursor))) {
      const [next,fields] = await kvCommand(['HSCAN',catalog,String(cursor),'COUNT',80]);
      const entries=backupEntries(fields,req.body.archiveAware===true);
      return res.status(200).json({device,entries,cursor:String(next)});
    }
    if (action === 'versioni' && readName(name) && Number.isSafeInteger(offset) && offset>=0) {
      const versions = await kvCommand(['ZREVRANGE',history(name),offset,offset+31,'WITHSCORES']);
      return res.status(200).json({versions});
    }
    if (action === 'parti' && digest(hash)) {
      const raw = await get(manifestKey(hash));
      return raw ? res.status(200).json({chunks:JSON.parse(raw)}) : res.status(404).json({error:'Versione assente.'});
    }
    if (action === 'leggi' && digest(hash)) {
      const value = await get(chunkKey(hash));
      return value ? res.status(200).json({part:value}) : res.status(404).json({error:'Parte assente.'});
    }
    if (action === 'invia' && digest(hash) && typeof part === 'string' && part.length>0 && part.length<=128000 &&
        /^[A-Za-z0-9+/]+={0,2}$/.test(part) && sha(part)===hash) {
      await stage(hash,part); return res.status(200).json({ok:true});
    }
    if (!Array.isArray(chunks) || !chunks.length || chunks.length>MAX_CHUNKS || !chunks.every(digest)) return invalid();
    if (action === 'mancanti') {
      const absent = await lua("local v={}; for i,k in ipairs(KEYS) do if redis.call('EXISTS',k)==0 then table.insert(v,i) end end; return v",chunks.map(chunkKey));
      return res.status(200).json({absent:absent.map(i=>i-1)});
    }
    if (action !== 'conferma' || !ownName(name,device) || !(previous==='' || digest(previous)) ||
        !digest(hash) || sha(chunks.join(':')) !== hash) return invalid();
    const [state,savedAt] = await saveManifest(name,previous,hash,chunks);
    if (state !== 'saved') return res.status(409).json({error:'Copia cambiata o incompleta. Riprovo dal dispositivo.'});
    return res.status(200).json({hash,savedAt:Number(savedAt)});
  } catch (error) {
    if (error?.code==='KV_CAPACITY')
      return res.status(507).json({error:'Spazio del Cloud personale esaurito. Conserva i replay sul telefono. La copia riprenderà quando ci sarà spazio.'});
    return res.status(503).json({error:'Cloud temporaneamente indisponibile. I dati da inviare restano sul dispositivo.'});
  }
}
