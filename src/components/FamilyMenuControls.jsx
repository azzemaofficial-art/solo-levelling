import React, { useState } from 'react';
import { Copy, Link2, Share2 } from 'lucide-react';
import { makeFamilyLink, openFamilyLink, parseFamilyLink } from '../utils/familyMenuLink.js';

export default function FamilyMenuControls({ family, chatId, canPublish, onStart, week, day, date }) {
  const [input, setInput] = useState('');
  const [notice, setNotice] = useState('');
  const [showLink, setShowLink] = useState(false);
  const { connection, reader, waiting, error } = family;
  const link = connection?.view ? makeFamilyLink(connection.view, week, day, date) : '';
  async function share() {
    setNotice('');
    if (navigator.share) {
      try { await navigator.share({ title: 'Menu di famiglia', url: link }); return; }
      catch (err) { if (err.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(link); setNotice('Link copiato.'); }
    catch { setShowLink(true); setNotice('Seleziona e copia il link.'); }
  }
  function join(event) {
    event.preventDefault();
    const invite = parseFamilyLink(input.trim());
    if (!invite || !openFamilyLink(chatId, invite)) { setNotice('Inserisci il link del menu condiviso da Emanuele.'); return; }
    setNotice('');
    setInput('');
  }
  return <section className="cut-section cut-family-menu" aria-label="Menu di famiglia">
    <div className="cut-section-title"><span>MENU DI FAMIGLIA</span><Link2 size={16} /></div>
    {!connection && canPublish && <button className="cut-secondary" onClick={onStart}><Share2 size={16} />Condividi il mio menu</button>}
    {connection?.edit && <><p className="cut-fine">Il link apre il tuo menu aggiornato sui telefoni della famiglia.</p>
      {link && <div className="cut-family-actions"><button className="cut-secondary" onClick={share}><Share2 size={16} />Condividi link</button>
        <button className="cut-secondary" onClick={() => setShowLink(open => !open)}><Copy size={15} />Mostra link</button></div>}
      {showLink && link && <input aria-label="Link del menu per la famiglia" readOnly value={link} onFocus={e => e.target.select()} />}
      {link && <details><summary>Gestisci collegamento</summary><button className="cut-secondary" onClick={async () => {
        try { await family.stop(); setShowLink(false); setNotice('Condivisione interrotta.'); }
        catch { setNotice('Impossibile disattivare il link. Riprova.'); }
      }}>Disattiva il link per tutti</button></details>}
    </>}
    {reader && <p className="cut-fine">Stai seguendo i piatti scelti da Emanuele.</p>}
    {connection && <p className="cut-fine" role="status">{error ? (family.data ? 'Ultima copia sul telefono. ' : '') + error :
      waiting ? 'Invio delle scelte in corso…' : family.data ? 'Menu sincronizzato' : 'Caricamento del menu…'}</p>}
    {error && <button className="cut-secondary" onClick={family.retry}>Riprova</button>}
    {!connection && <details><summary>Ho ricevuto un link</summary><form onSubmit={join}>
      <label>Link del menu<input value={input} onChange={e => setInput(e.target.value)} type="url" required /></label>
      <button className="cut-secondary" type="submit">Collega questo telefono</button></form></details>}
    {reader && <details><summary>Collegamento del telefono</summary><button className="cut-secondary" onClick={family.leave}>Torna al mio menu personale</button></details>}
    {notice && <p className="cut-fine" role="status">{notice}</p>}
  </section>;
}
