import React, { useState } from 'react';

const references = {
  riflessi: {
    title: 'Reazione a un segnale',
    groups: ['Debuttanti', 'Professionisti'],
    rows: [['Inizio del test', '244 ± 7', '249 ± 7'], ['Fine del test', '247 ± 7', '251 ± 8']],
    method: '33 debuttanti e 27 professionisti della boxe. Tempo medio in millisecondi ± deviazione standard, misurato al computer.',
    meaning: 'Nel test semplice i debuttanti hanno risposto in media 5 ms prima all’inizio e 4 ms prima alla fine. Nei compiti più complessi i gruppi hanno ottenuto risultati simili.',
    source: 'https://pubmed.ncbi.nlm.nih.gov/20048477/',
    label: 'Studio sui tempi di reazione',
  },
  braccio: {
    title: 'Rientro della mano dal sacco',
    groups: ['Meno di 3 anni', 'Da 3 anni'],
    rows: [['Jab', '212 ± 75', '262 ± 42'], ['Cross', '235 ± 79', '169 ± 41']],
    method: 'Gruppi per anni di boxe. Tempo medio in millisecondi ± deviazione standard, dal distacco del guanto al ritorno in posizione. Guanto con sensore a 1.000 Hz.',
    meaning: 'Nel jab il gruppo esperto ha impiegato in media 50 ms in più. Nel cross la differenza osservata resta incerta (p = 0,09). Il telefono stima il rientro dal picco del gesto, quindi i tempi si confrontano fra tue sedute.',
    source: 'https://www.mdpi.com/1424-8220/21/23/7882',
    label: 'Studio sul rientro della mano',
  },
};

export function MmaExperienceComparison() {
  const [topic, setTopic] = useState('riflessi');
  const ref = references[topic];
  return <section className="mma-reference" aria-label="Principianti e professionisti">
    <h3>Principianti e professionisti</h3>
    <div className="mma-reference-options" role="group" aria-label="Scegli il confronto">
      {[['riflessi', 'Riflessi'], ['braccio', 'Rientro'], ['sforzo', 'Sforzo']].map(([id, name]) =>
        <button type="button" key={id} aria-pressed={topic === id} onClick={() => setTopic(id)}>{name}</button>)}
    </div>
    {ref ? <>
      <table><caption>{ref.title}</caption><thead><tr><th scope="col">Prova</th>{ref.groups.map(g => <th scope="col" key={g}>{g}</th>)}</tr></thead>
        <tbody>{ref.rows.map(([name, a, b]) => <tr key={name}><th scope="row">{name}</th><td>{a}</td><td>{b}</td></tr>)}</tbody></table>
      <p>{ref.method}</p><p>{ref.meaning}</p><a href={ref.source} target="_blank" rel="noreferrer">{ref.label} ↗</a>
    </> : <>
      <h4>Quanto pesa lo stesso ritmo?</h4>
      <p>In sei prove da due minuti, sei pugili allenati e sei uomini attivi senza allenamento di boxe hanno riferito uno sforzo simile a parità di ritmo. Alle cadenze più alte lo sforzo percepito è aumentato.</p>
      <p>A fine seduta indica quanto ti è costata da 0 a 10. Ripetendo gli stessi round puoi osservare insieme la fatica e il tempo in cui mantieni alta la mano libera.</p>
      <a href="https://www.unm.edu/~lkravitz/Research%20Abstrs/trainuntrainboxers.html" target="_blank" rel="noreferrer">Studio sullo sforzo a ritmo controllato ↗</a>
    </>}
  </section>;
}

export function MmaEffortReview({ report, prior, onChange }) {
  const first = report.roundLog?.[0], last = report.roundLog?.at(-1);
  const showRounds = report.mode === 'camera' && Number.isFinite(first?.guard) && Number.isFinite(last?.guard) && first.round !== last.round;
  return <section className="mma-reference" aria-label="Sforzo della seduta">
    <h3>Quanto ti è costata questa seduta?</h3>
    <p>Indica lo sforzo complessivo da 0 (riposo) a 10 (massimo).</p>
    <div className="mma-effort-scale" role="group" aria-label="Sforzo percepito da 0 a 10">
      {Array.from({ length: 11 }, (_, n) => <button type="button" key={n} aria-pressed={report.effort === n} onClick={() => onChange(n)}>{n}</button>)}
    </div>
    <div aria-live="polite">
      {Number.isInteger(report.effort) && <p><b>Il tuo sforzo · {report.effort}/10</b></p>}
      {report.effort >= 8 && <p>Alla prossima seduta puoi scegliere la versione breve.</p>}
      {showRounds && <p>Mano libera alta durante il tempo misurabile. Round {first.round} <b>{first.guard}%</b> · Round {last.round} <b>{last.guard}%</b>.</p>}
      {Number.isInteger(report.effort) && (prior ?
        <p>Il {new Date(prior.date).toLocaleDateString('it-IT')} hai completato lo stesso programma con sforzo <b>{prior.effort}/10</b>.
          {Number.isFinite(prior.guard) && Number.isFinite(report.guard) && report.mode === 'camera' && <> Mano libera alta nel <b>{prior.guard}%</b> del tempo misurabile allora, <b>{report.guard}%</b> oggi.</>}</p> :
        <p>{report.completed < report.rounds ? 'Il confronto tra sedute richiede tutti i round completati.' : 'Il confronto apparirà quando avrai due sedute complete con lo stesso programma, modalità, guardia e un valore di sforzo registrato in entrambe.'}</p>)}
    </div>
  </section>;
}
