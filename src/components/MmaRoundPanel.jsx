import React from 'react';
import { privateBackupAllowed, privateBackupState } from '../utils/privateBackup';

export default function MmaRoundPanel({capture,setup=false}) {
  if (!privateBackupAllowed()) return null;
  if (setup) return <div className="mma-round-notice">
    <label><input type="checkbox" checked={capture.enabled} onChange={e=>capture.setEnabled(e.target.checked)}/> Registra i round interi</label>
    {capture.enabled && <small>Video senza audio e scheletro durante il lavoro con fotocamera. Ogni pausa separa due parti.
      {privateBackupState().paired ? ' Copia privata dopo la chiusura della camera.' : ' Solo su questo dispositivo finché non colleghi il Cloud personale.'}</small>}
  </div>;
  return capture.message ? <div className="mma-round-notice" role="status">{capture.message}</div> : null;
}
