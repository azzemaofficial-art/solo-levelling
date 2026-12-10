import React, { useEffect, useState } from 'react';
import { saveSummary } from '../utils/saveSummary.js';
import { backupEvent, privateBackupAllowed, privateBackupState } from '../utils/privateBackup.js';

export default function SaveStatus({ log, measures, votes, onOpen }) {
  const [cloud, setCloud] = useState(privateBackupState);
  useEffect(() => {
    const update = () => setCloud(privateBackupState());
    window.addEventListener(backupEvent, update);
    return () => window.removeEventListener(backupEvent, update);
  }, []);
  const s = saveSummary({ log, measures, votes, cloud: privateBackupAllowed() ? cloud : null });
  return <section className={`cut-section save-status ${s.cloud && !s.safe ? 'risk' : ''}`} aria-labelledby="save-status-title">
    <div className="cut-section-title"><span id="save-status-title">DOVE SONO I TUOI PROGRESSI</span></div>
    <p className="cut-rule"><strong>📱 Su questo telefono</strong> · {s.phone}</p>
    {s.cloud && <p className="cut-rule"><strong>☁️ Cloud personale</strong> · {s.cloud}</p>}
    {onOpen && <button type="button" className="cut-secondary" onClick={onOpen}>{s.cloud && !cloud.paired ? 'Collega il cloud' : 'Salvataggio e recupero'}</button>}
  </section>;
}
