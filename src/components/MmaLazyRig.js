import { lazy, useEffect } from 'react';

// Anche un modulo 3D non scaricabile deve lasciare utilizzabili le viste
// leggere della lezione, della camera e del replay.
function RigUnavailable({ onFallback }) {
  useEffect(onFallback, [onFallback]);
  return null;
}

export default lazy(() => import('./MmaRigView').catch(() => ({ default: RigUnavailable })));
