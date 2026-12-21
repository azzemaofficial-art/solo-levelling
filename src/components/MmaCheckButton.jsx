import React from 'react';
import { SkipForward, Undo2 } from 'lucide-react';

export default function MmaCheckButton({title, status, onChange}) {
  const label = status ? 'Annulla spunta' : 'Salta e completa';
  return <button type="button" className="mma-manual-check" aria-label={label+' · '+title}
    onClick={()=>onChange(status ? false : 'skipped')}>
    {status ? <Undo2 size={15}/> : <SkipForward size={15}/>}{label}
  </button>;
}
