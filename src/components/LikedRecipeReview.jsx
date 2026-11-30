import React, { useEffect, useRef } from 'react';
import { Star, X } from 'lucide-react';

export const SuperBurst = () => <span className="cut-super-burst" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--a': `${i * 36}deg` }} />)}</span>;

export default function LikedRecipeReview({ ids, titles, prefs, onPromote, onClose, burst }) {
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog ref={dialog} className="cut-liked-review" aria-labelledby="cut-liked-title"
    onCancel={onClose}>
    <header><h2 id="cut-liked-title">Le ricette che ti sono piaciute</h2>
      <button type="button" onClick={onClose} aria-label="Chiudi"><X size={20} /></button></header>
    <p>Quale mangeresti sempre volentieri?</p>
    <ul>{ids.map(id => {
      const promoted = prefs[id] === 'super';
      return <li key={id}><span>{titles[id]}</span>
        <button type="button" disabled={promoted} aria-label={`Super Like a ${titles[id]}`}
          onClick={() => onPromote(id)}><Star size={16} />{promoted ? 'Super Like dato' : 'Super Like'}
          {promoted && burst?.id === id && <SuperBurst key={burst.n} />}</button></li>;
    })}</ul>
    <button type="button" className="cut-primary" onClick={onClose}>Continua</button>
  </dialog>;
}
