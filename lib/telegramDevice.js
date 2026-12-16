// Il numero Telegram è scritto nel codice pubblico: da solo non prova chi sta chiedendo.
// La coda dei pasti e i voti rispondono solo a un telefono con il codice di /collega,
// oppure al telefono di Emanuele già abbinato al cloud personale (/salvataggio).
import { createHmac } from 'node:crypto';
import { safeEqual } from './secrets.js';
import { pairedDevice } from './personalVault.js';
import { EMANUELE_CHAT_ID } from '../src/utils/fuelPlan.js';

// shortcut: codice derivato dal token del bot, niente da salvare; se il token cambia, ogni telefono rifà /collega.
export const deviceCode = chatId =>
  createHmac('sha256', process.env.SHADOW_BOT_TOKEN).update('collega-v1:' + chatId).digest('hex').slice(0, 24);

export async function trustedDevice(req, chatId) {
  chatId = String(chatId || '');
  if (!process.env.SHADOW_BOT_TOKEN || !/^\d+$/.test(chatId)) return false;
  if (safeEqual(String(req.headers?.['x-solo-key'] || ''), deviceCode(chatId))) return true;
  return chatId === EMANUELE_CHAT_ID && Boolean(await pairedDevice(req));
}
