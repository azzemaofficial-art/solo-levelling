export const familyChanged = 'solo-family-menu-changed';
export const familyOpened = 'solo-family-menu-opened';
export const connectionKey = chatId => 'solo_family_menu_v1:' + chatId;
export const landingKey = chatId => 'solo_family_menu_landing:' + chatId;
const tokenFormat = /^[a-f0-9]{64}$/;

export function readConnection(chatId) {
  try {
    const conn = JSON.parse(localStorage.getItem(connectionKey(chatId)));
    if (conn && (tokenFormat.test(conn.edit || '') || tokenFormat.test(conn.view || ''))) return conn;
  } catch { /* No menu paired on this device. */ }
  return null;
}

export function parseFamilyLink(url) {
  try {
    const target = new URL(url, location.origin);
    if (target.origin !== location.origin) return null;
    const params = new URLSearchParams(target.hash.slice(1));
    const view = params.get('menu-famiglia');
    if (!tokenFormat.test(view || '')) return null;
    return { view, week: Number(params.get('settimana')), day: Number(params.get('giorno')), date: params.get('data') };
  } catch { return null; }
}

export function openFamilyLink(chatId, invite) {
  const current = readConnection(chatId);
  if (current?.edit && current.view !== invite.view) return false;
  if (!current?.edit) localStorage.setItem(connectionKey(chatId), JSON.stringify({ view: invite.view }));
  sessionStorage.setItem(landingKey(chatId), JSON.stringify(invite));
  window.dispatchEvent(new Event(familyChanged));
  window.dispatchEvent(new Event(familyOpened));
  return true;
}

export function makeFamilyLink(view, week, day, date) {
  const url = new URL('/', location.origin);
  url.hash = new URLSearchParams({ 'menu-famiglia': view, settimana: week + 1, giorno: day + 1, data: date });
  return url.href;
}
