import React from 'react';

export default function MmaDiaryStatus({ status }) {
  if (!status) return null;
  const failed=status==='failed';
  return <p role={failed?'alert':'status'} className={'mma-coverage'+(failed?' limited':'')}>
    {failed?'Non ho potuto confermare il salvataggio nel diario su questo dispositivo.':
      status==='saved'?'Allenamento salvato nel diario di questo dispositivo.':
        'Allenamento già presente nel diario di oggi. Il totale resta invariato.'}
  </p>;
}
