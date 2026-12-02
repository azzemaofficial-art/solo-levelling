import { useEffect, useState } from 'react';
import { validFamilyValue } from '../data/familyMenuFields.js';
import { connectionKey, familyChanged, readConnection } from '../utils/familyMenuLink.js';

const endpoint = '/api/telegram/remind?task=family-menu';
const pendingPrefix = id => 'solo_family_pending:' + id + ':';
const cacheKey = id => 'solo_family_cache:' + id;
const roomId = connection => connection?.edit || connection?.view;
const signal = () => window.dispatchEvent(new Event(familyChanged));
const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');

function readCache(id) {
  try { return JSON.parse(localStorage.getItem(cacheKey(id))); } catch { return null; }
}

function pending(edit) {
  if (!edit) return [];
  const prefix = pendingPrefix(edit);
  return Object.keys(localStorage).filter(key => key.startsWith(prefix)).flatMap(key => {
    try {
      const item = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(item) && key === prefix + item[0] && validFamilyValue(item[0], item[2])) return [item];
    } catch { /* Ignore a damaged queue entry. */ }
    return [];
  });
}

function readLocal(chatId) {
  const connection = readConnection(chatId);
  if (!connection) return { connection: null, data: null, waiting: false };
  const cache = readCache(roomId(connection));
  const changes = pending(connection.edit);
  if (!changes.length) return { connection, data: cache, waiting: Boolean(connection.edit && !connection.view) };
  const data = { prefs: { ...cache?.prefs }, picks: { ...cache?.picks }, revision: cache?.revision || 0 };
  for (const [field, , value] of changes) {
    const map = field.startsWith('v:') ? data.prefs : data.picks;
    if (value) map[field.slice(2)] = value;
    else delete map[field.slice(2)];
  }
  return { connection, data, waiting: true };
}

export default function useFamilyMenu(chatId, enabled) {
  const [local, setLocal] = useState(() => readLocal(chatId));
  const [error, setError] = useState('');
  useEffect(() => {
    if (!enabled) return;
    let active = true, busy = false, again = false;
    let controller;
    const refresh = () => {
      const state = readLocal(chatId);
      setLocal(prev => JSON.stringify(prev) === JSON.stringify(state) ? prev : state);
    };
    async function sync() {
      if (!active || document.hidden) return;
      if (busy) { again = true; return; }
      const connection = readConnection(chatId);
      if (!connection) { setError(''); return; }
      busy = true;
      const id = roomId(connection);
      controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const changes = pending(connection.edit);
        const since = readCache(id)?.revision || 0;
        const writing = connection.edit && (changes.length || !connection.view);
        const body = writing ? { edit: connection.edit, changes, since } : { view: connection.view, since };
        const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body), signal: controller.signal, cache: 'no-store' });
        if (!res.ok) {
          if ((res.status === 404 || res.status === 410) && active && !connection.edit && roomId(readConnection(chatId)) === id) {
            localStorage.removeItem(cacheKey(id));
            refresh();
          }
          if (res.status === 410) throw new Error('Emanuele ha disattivato questo link.');
          throw new Error(res.status === 404 ? 'Link del menu non disponibile.' : 'In attesa di connessione.');
        }
        const result = await res.json();
        if (!Number.isSafeInteger(result.revision) || !/^[a-f0-9]{64}$/.test(result.view || '') ||
            (connection.view && result.view !== connection.view) || (since !== result.revision && (!result.prefs || !result.picks))) throw new Error('Aggiornamento del menu in attesa.');
        if (!active || roomId(readConnection(chatId)) !== id) return;
        if (result.prefs && result.picks && result.revision >= (readCache(id)?.revision || 0)) {
          localStorage.setItem(cacheKey(id), JSON.stringify({ revision: result.revision, prefs: result.prefs, picks: result.picks }));
        }
        if (writing) {
          for (const change of changes) {
            const key = pendingPrefix(id) + change[0];
            if (localStorage.getItem(key) === JSON.stringify(change)) localStorage.removeItem(key);
          }
          if (!connection.view) localStorage.setItem(connectionKey(chatId), JSON.stringify({ edit: id, view: result.view }));
        }
        setError('');
        refresh();
      } catch (err) {
        if (active && roomId(readConnection(chatId)) === id) setError(err instanceof TypeError || err.name === 'AbortError' ? 'In attesa di connessione.' : err.message);
      } finally {
        clearTimeout(timeout);
        busy = false;
        if (active && again) { again = false; void sync(); }
      }
    }
    const changed = () => { refresh(); void sync(); };
    const storage = event => {
      const connection = readConnection(chatId);
      if (event.key === connectionKey(chatId) || (connection?.edit && event.key?.startsWith(pendingPrefix(connection.edit)))) changed();
      else if (connection && event.key === cacheKey(roomId(connection))) refresh();
    };
    changed();
    const interval = setInterval(sync, 12000);
    window.addEventListener(familyChanged, changed);
    window.addEventListener('storage', storage);
    for (const name of ['focus', 'online', 'pageshow']) window.addEventListener(name, sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      active = false;
      controller?.abort();
      clearInterval(interval);
      window.removeEventListener(familyChanged, changed);
      window.removeEventListener('storage', storage);
      for (const name of ['focus', 'online', 'pageshow']) window.removeEventListener(name, sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [chatId, enabled]);

  const start = (prefs, picks) => {
    if (readConnection(chatId)) return;
    const edit = hex();
    for (const [prefix, values] of [['v:', prefs], ['s:', picks]]) {
      for (const [key, value] of Object.entries(values || {})) {
        const field = prefix + key;
        if (validFamilyValue(field, value)) localStorage.setItem(pendingPrefix(edit) + field, JSON.stringify([field, '0', value]));
      }
    }
    localStorage.setItem(connectionKey(chatId), JSON.stringify({ edit }));
    signal();
  };
  const change = (field, value) => {
    const edit = readConnection(chatId)?.edit;
    if (!edit || !validFamilyValue(field, value)) return;
    const clock = 'solo_family_clock:' + edit;
    const time = Math.max(Date.now(), Number(localStorage.getItem(clock) || 0) + 1);
    localStorage.setItem(clock, String(time));
    const stamp = String(time).padStart(16, '0') + '-' + hex().slice(0, 32);
    localStorage.setItem(pendingPrefix(edit) + field, JSON.stringify([field, stamp, value]));
    signal();
  };
  const leave = () => {
    const connection = readConnection(chatId);
    if (connection?.edit || !connection?.view) return;
    localStorage.removeItem(connectionKey(chatId));
    localStorage.removeItem(cacheKey(connection.view));
    signal();
  };
  const stop = async () => {
    const connection = readConnection(chatId);
    if (!connection?.edit) return;
    const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ edit: connection.edit, close: true }) });
    if (!res.ok || !(await res.json()).closed) throw new Error('Impossibile disattivare il link. Riprova.');
    if (roomId(readConnection(chatId)) !== connection.edit) return;
    for (const [field] of pending(connection.edit)) localStorage.removeItem(pendingPrefix(connection.edit) + field);
    localStorage.removeItem(cacheKey(connection.edit));
    localStorage.removeItem('solo_family_clock:' + connection.edit);
    localStorage.removeItem(connectionKey(chatId));
    signal();
  };
  return { ...local, reader: Boolean(local.connection && !local.connection.edit), error, start, change, retry: signal, leave, stop };
}
