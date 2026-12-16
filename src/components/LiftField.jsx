import React, { useState } from 'react';
import { Check, Pencil, Plus } from 'lucide-react';
import { formatLift, splitLift } from '../utils/liftMemory';

export default function LiftField({ name, lift, baseline, onSave, onRetry }) {
  const { kg, note, prior, recorded } = lift;
  const [draft, setDraft] = useState(null);
  const hasValue = Boolean(kg || note);
  const previous = prior?.week ? (recorded || draft ? 'Settimana ' : 'Dalla settimana ') + prior.week : 'Ultima volta';
  const reference = recorded || draft ? prior?.value : splitLift(prior?.value).note;
  const invalid = draft && formatLift(draft.kg, draft.note) === null;

  function change(values) {
    const next = { ...draft, ...values };
    setDraft(next);
    // Anche se il telefono chiude la pagina prima della spunta, il peso è già
    // nel piano. Una virgola o un campo vuoto durante la digitazione non lo azzerano.
    const text = formatLift(next.kg, next.note);
    if (text && (next.kg || !kg)) onSave(text);
  }

  function finish() {
    const text = formatLift(draft.kg, draft.note);
    if (text === null) return;
    if (text || recorded) onSave(text);
    setDraft(null);
  }

  return <section className="lift-field" aria-label={'Carico · ' + name}>
    {draft ? <form className="lift-edit" onSubmit={event => { event.preventDefault(); finish(); }}
      onBlur={event => {
        if (!onRetry && !invalid && !event.currentTarget.contains(event.relatedTarget)) setDraft(null);
      }}>
      <label className="lift-number">
        <input autoFocus inputMode="decimal" autoComplete="off" maxLength={8}
          aria-label={'Peso in kg · ' + name} placeholder="Peso" aria-invalid={Boolean(invalid)}
          value={draft.kg} onFocus={event => event.target.select()} onChange={event => change({ kg: event.target.value })} />
        kg
      </label>
      <button type="submit" className="lift-confirm" aria-label={'Conferma peso · ' + name}
        onMouseDown={event => event.preventDefault()} disabled={Boolean(invalid)}><Check size={20} /></button>
      {invalid && <span role="alert">Scrivi solo il numero, ad esempio 12,5.</span>}
      <input className="lift-note" aria-label={'Ripetizioni e note · ' + name} placeholder="Ripetizioni o note"
        value={draft.note} maxLength={40} onChange={event => change({ note: event.target.value })} />
    </form> : <button type="button" className="lift-display"
      aria-label={hasValue ? `Modifica peso · ${name} · ${formatLift(kg, note)}` : 'Segna peso · ' + name}
      onClick={() => setDraft({ kg, note })}>
      <span>{kg ? <>{kg} kg</> : note || 'Segna peso'}
        {kg && note && <span className="lift-detail">{note}</span>}
      </span>
      {hasValue ? <Pencil size={18} aria-hidden="true" /> : <Plus size={19} aria-hidden="true" />}
    </button>}
    {onRetry && <span role="alert">Peso non salvato sul dispositivo. <button type="button" onClick={onRetry}>Riprova</button></span>}
    {prior && <span className="lift-detail">{previous}{reference && ' · ' + reference}</span>}
    {baseline && baseline.week !== prior?.week &&
      <span className="lift-detail">Riferimento sett. {baseline.week} · {baseline.value}</span>}
  </section>;
}
