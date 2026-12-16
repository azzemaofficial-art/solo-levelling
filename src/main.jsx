import React, { useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { startTrainingSync } from '../lib/mmaTrain.js'
import ProgressRecovery from './components/ProgressRecovery.jsx'
import PrivateBackup from './components/PrivateBackup.jsx'
import { startPrivateBackup } from './utils/privateBackup.js'
import { EMANUELE_CHAT_ID } from './utils/fuelPlan.js'
import { ownerKey } from './utils/progressRecovery.js'
import RootErrorBoundary from './components/RootErrorBoundary.jsx'
import './styles/tokens.css'
import './styles/globals.css'

function RecoveryEntry() {
  let owner = null;
  try { owner = localStorage.getItem(ownerKey); } catch { /* Browser storage is unavailable. */ }
  return <main className="solo-recovery-entry"><h1>Recupero dei progressi</h1>
    {!owner && <button className="cut-primary" onClick={()=>{localStorage.setItem(ownerKey,EMANUELE_CHAT_ID);location.reload();}}>Usa il profilo Emanuele</button>}
    <PrivateBackup/>
    <ProgressRecovery chatId={owner} onHelp={()=>location.assign('?backupCloud=1')}/>
    <a href="./">{owner ? 'Torna a Solo Levelling' : 'Apri Solo Levelling e scegli il tuo profilo'}</a></main>;
}
function Application() {
  useEffect(()=>startPrivateBackup(),[]);
  useEffect(()=>startTrainingSync(),[]);
  return new URLSearchParams(location.search).has('recupera') ? <RecoveryEntry/> : <App/>;
}

// Chiede al telefono di non cancellare i dati dell'app quando lo spazio scarseggia.
navigator.storage?.persist?.().catch(()=>{});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <RootErrorBoundary>
      <Application/>
    </RootErrorBoundary>
  </React.StrictMode>,
)
