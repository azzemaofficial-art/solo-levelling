const day = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });

const STALE = 36 * 3600000; // oltre un giorno e mezzo senza copia, meglio dirlo

// Cosa c'è sul telefono (comprese le sedute passate) e se il cloud ne ha una copia: testo puro, testabile.
export function saveSummary({ log = [], measures = 0, votes = 0, cloud = null } = {}) {
  const dates = log.map(e => e.date).filter(Boolean).sort();
  const phone = dates.length
    ? `${dates.length} ${dates.length === 1 ? 'seduta' : 'sedute'} dal ${day(dates[0])} al ${day(dates.at(-1))}`
    : 'nessuna seduta segnata';
  const incomplete=cloud?.phase==='pending' || cloud?.phase==='working' || cloud?.saved?.pending>0 || cloud?.saved?.pending===null;
  const cloudLine = !cloud ? null
    : !cloud.paired ? 'NON collegato: oggi i progressi sono solo su questo telefono.'
    : incomplete ? cloud.message || 'Copia dei replay da completare. Apri «Salvataggio e recupero».'
    : cloud.saved && Date.now() - cloud.saved.at > STALE ? `copia vecchia, del ${new Date(cloud.saved.at).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}: apri «Salvataggio e recupero» e tocca «Salva ora».`
    : cloud.saved ? `collegato · ultima copia ${new Date(cloud.saved.at).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
    : 'collegato · prima copia in corso';
  return { phone: `${phone} · ${measures} ${measures === 1 ? 'misura' : 'misure'} · ${votes} ricette votate`, cloud: cloudLine, safe: Boolean(!incomplete && cloud?.paired && cloud.saved && Date.now() - cloud.saved.at <= STALE) };
}
