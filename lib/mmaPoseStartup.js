// Il limite breve riguarda l'inattività, non il tempo totale di download.
export function startupWait(elapsed) {
  return Math.max(0, Math.min(35000, 180000 - elapsed));
}

export async function readPoseModel(response, report) {
  if (!response.ok) throw new Error('Modello non disponibile (' + response.status + ')');
  if (!response.body?.getReader) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.length) throw new Error('Modello vuoto');
    return bytes;
  }

  const total = Number(response.headers.get('content-length'));
  const reader = response.body.getReader();
  const chunks = [];
  let bytes = 0, last = -Infinity;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value.byteLength) continue;
      bytes += value.byteLength;
      chunks.push(value);
      const now = performance.now();
      if (now - last >= 1000) {
        report(total > 0 ? Math.min(99, Math.floor(100 * bytes / total)) : null);
        last = now;
      }
    }
  } finally { reader.releaseLock(); }
  if (!bytes) throw new Error('Modello vuoto');
  const model = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) { model.set(chunk, offset); offset += chunk.byteLength; }
  return model;
}
