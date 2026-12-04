import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import ProgressRecovery from './components/ProgressRecovery.jsx'
import { ownerKey } from './utils/progressRecovery.js'
import RootErrorBoundary from './components/RootErrorBoundary.jsx'
import './styles/tokens.css'
import './styles/globals.css'

function RecoveryEntry() {
  let owner = null;
  try { owner = localStorage.getItem(ownerKey); } catch { /* Browser storage is unavailable. */ }
  return <main className="solo-recovery-entry"><h1>Recupero dei progressi</h1>
    <ProgressRecovery chatId={owner} onHelp={()=>location.assign('?backupCloud=1')}/>
    <a href="./">{owner ? 'Torna a Solo Levelling' : 'Apri Solo Levelling e scegli il tuo profilo'}</a></main>;
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <RootErrorBoundary>
      {new URLSearchParams(location.search).has('recupera') ? <RecoveryEntry/> : <App />}
    </RootErrorBoundary>
  </React.StrictMode>,
)
