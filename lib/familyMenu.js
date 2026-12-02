import { createHash } from 'node:crypto';
import { guardApi } from './apiGuard.js';
import { kvCommand } from './kv.js';
import { maxFamilyFields, validFamilyValue } from '../src/data/familyMenuFields.js';

// Each field has its own version. A retry or late offline edit of one dish cannot
// erase newer choices for a different meal. Empty values keep the deletion version.
const exchange = `
if ARGV[1] == 'close' then
  redis.call('DEL', KEYS[1])
  redis.call('HSET', KEYS[1], 'closed', 1)
  redis.call('EXPIRE', KEYS[1], 34560000)
  return {'closed'}
end
if redis.call('HEXISTS', KEYS[1], 'closed') == 1 then return {'revoked'} end
local revision = tonumber(redis.call('HGET', KEYS[1], 'revision')) or 0
if ARGV[1] == 'write' then
  local changed = revision == 0
  for i = 3, #ARGV, 3 do
    local old = redis.call('HGET', KEYS[1], ARGV[i])
    if not old or string.match(old, '^([^|]+)') < ARGV[i+1] then
      redis.call('HSET', KEYS[1], ARGV[i], ARGV[i+1] .. '|' .. ARGV[i+2])
      changed = true
    end
  end
  if changed then revision = redis.call('HINCRBY', KEYS[1], 'revision', 1) end
end
if revision == 0 then return {} end
if revision == tonumber(ARGV[2]) then return {revision} end
return {revision, redis.call('HGETALL', KEYS[1])}`;

function validChange(change) {
  if (!Array.isArray(change) || change.length !== 3) return false;
  const [field, stamp, value] = change;
  return typeof stamp === 'string' && (stamp === '0' || /^\d{16}-[a-f0-9]{32}$/.test(stamp)) &&
    validFamilyValue(field, value);
}

export async function sharedFamilyMenu(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') return res.status(405).end();
  if (!guardApi(req, res)) return;
  const { edit, view, changes = [], since = 0, close = false } = req.body || {};
  const write = typeof edit === 'string' && /^[a-f0-9]{64}$/.test(edit) && view === undefined;
  const read = typeof view === 'string' && /^[a-f0-9]{64}$/.test(view) && edit === undefined;
  if ((!write && !read) || !Number.isSafeInteger(since) || since < 0 ||
      !Array.isArray(changes) || changes.length > maxFamilyFields ||
      typeof close !== 'boolean' || (read && (changes.length || close)) || !changes.every(validChange)) return res.status(400).json({ error: 'Richiesta menu non valida' });
  const readKey = write ? createHash('sha256').update('menu-famiglia-v1:' + edit).digest('hex') : view;
  try {
    const [revision, entries] = await kvCommand(['EVAL', exchange, 1, 'family-menu:v1:' + readKey,
      close ? 'close' : write ? 'write' : 'read', since, ...changes.flat()]);
    if (revision === 'closed') return res.status(200).json({ closed: true });
    if (revision === 'revoked') return res.status(410).json({ error: 'Condivisione interrotta' });
    if (!revision) return res.status(404).json({ error: 'Menu condiviso non disponibile' });
    const result = { revision: Number(revision), view: readKey };
    if (entries) {
      result.prefs = {};
      result.picks = {};
      for (let i = 0; i < entries.length; i += 2) {
        const key = entries[i];
        if (key === 'revision') continue;
        const value = entries[i + 1].split('|')[1];
        if (value) (key.startsWith('v:') ? result.prefs : result.picks)[key.slice(2)] = value;
      }
    }
    return res.status(200).json(result);
  } catch {
    return res.status(503).json({ error: 'Menu di famiglia temporaneamente indisponibile' });
  }
}
