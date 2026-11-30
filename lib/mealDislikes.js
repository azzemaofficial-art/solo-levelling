import { createHash } from 'node:crypto';
import { guardApi } from './apiGuard.js';
import { kvCommand } from './kv.js';
import { swapPools } from '../src/data/cutPlan.js';
import { menu16Dishes } from '../src/data/menu16.js';
import { massaDishes } from '../src/data/menuMassa.js';

const dishes = new Set([...Object.values(swapPools).flat(), ...menu16Dishes, ...massaDishes].map(dish => dish.id));
const countsKey = 'meal-dislikes:counts';
// One version per device and dish. Retrying a request or receiving it late cannot double-count a vote.
const applyVotes = `
for i = 1, #ARGV, 3 do
  local dish, version, value = ARGV[i], tonumber(ARGV[i+1]), tonumber(ARGV[i+2])
  local previous = tonumber(redis.call('HGET', KEYS[2], dish)) or 0
  if version > math.abs(previous) then
    local delta = value - (previous > 0 and 1 or 0)
    redis.call('HSET', KEYS[2], dish, value == 1 and version or -version)
    if delta ~= 0 and redis.call('HINCRBY', KEYS[1], dish, delta) == 0 then
      redis.call('HDEL', KEYS[1], dish)
    end
  end
end
return redis.call('HGETALL', KEYS[1])`;

export async function sharedMealDislikes(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  if (!guardApi(req, res)) return;
  const { votes = [], device } = req.body || {};
  if (!Array.isArray(votes) || votes.length > dishes.size || votes.some(v =>
    !v || !dishes.has(v.id) || typeof v.down !== 'boolean' || !Number.isSafeInteger(v.version) || v.version <= 0
  )) return res.status(400).json({ error: 'Voti non validi' });
  let command = ['HGETALL', countsKey];
  if (votes.length) {
    if (typeof device !== 'string' || !/^[a-f0-9-]{36}$/i.test(device)) return res.status(400).json({ error: 'Dispositivo non valido' });
    const actor = createHash('sha256').update(device).digest('hex');
    command = ['EVAL', applyVotes, 2, countsKey, 'meal-dislikes:device:' + actor,
      ...votes.flatMap(v => [v.id, v.version, Number(v.down)])];
  }
  try {
    const pairs = await kvCommand(command);
    const counts = {};
    for (let i = 0; i < pairs.length; i += 2) counts[pairs[i]] = Number(pairs[i + 1]);
    return res.status(200).json({ counts });
  } catch {
    return res.status(503).json({ error: 'Voti condivisi temporaneamente indisponibili' });
  }
}
