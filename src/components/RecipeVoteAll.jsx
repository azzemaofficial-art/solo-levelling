import React, { useEffect, useRef } from 'react';

// Tutte le ricette votabili a schermo intero. «Ho finito» la chiude per sempre, «Continuo dopo» la
// riapre alla prossima apertura dell'app. thumbs(id, true) = gli stessi pulsanti 👍 ⭐ 👎 della ricetta.
export default function RecipeVoteAll({ ids, titles, images, prefs, thumbs, onLater, onDone }) {
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  const voted = ids.filter((id) => prefs[id]).length;
  return <dialog ref={dialog} className="cut-vote-all" aria-labelledby="cut-vote-all-title"
    onCancel={(event) => { event.preventDefault(); onLater(); }}>
    <header><h2 id="cut-vote-all-title">Vota le tue ricette</h2>
      <p><b>{voted} di {ids.length}</b> votate · 👍 mi piace · ⭐ la mangerei sempre · 👎 toglila dal menu</p></header>
    <ul>{ids.map((id) => <li key={id} className={prefs[id] ? 'voted' : ''}>
      {images[id] && <img src={images[id]} alt="" loading="lazy" onError={(event) => { event.currentTarget.hidden = true; }} />}
      <strong>{titles[id]}</strong>
      {thumbs(id, true)}
    </li>)}</ul>
    <footer><button type="button" className="cut-secondary" onClick={onLater}>Continuo dopo</button>
      <button type="button" className="cut-primary" onClick={onDone}>Ho finito</button></footer>
  </dialog>;
}
