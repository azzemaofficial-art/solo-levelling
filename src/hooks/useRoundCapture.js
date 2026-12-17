import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { packFrame, encodeReplayPhoto } from '../../lib/mmaReplay.js';
import { startCameraVideo } from '../../lib/mmaRoundRecording.js';
import { privateBackupAllowed } from '../utils/privateBackup';

// A pause ends a recording. The next part has its own video clock and keeps
// the round number and the elapsed work time. No paused footage enters storage.
export default function useRoundCapture(archive, camera, {round, elapsed, planned, mirrored}) {
  const [enabled,setEnabled] = useState(privateBackupAllowed);
  const [message,setMessage] = useState('');
  const current = useRef(null);
  const finish = useCallback(() => {
    const part = current.current;
    if (!part) return;
    current.current = null;
    archive.roundSink.current = null;
    const duration = Math.max(0, Math.round(performance.now()-part.first));
    const movie = part.recorder?.stop();
    if (!part.saved.length && !movie) {
      setMessage('Nessuna ripresa disponibile per questo tratto. Controlla la fotocamera.');
      return;
    }
    const write = archive.capture({
      ...part.options, aspect:part.aspect, first:part.first, movie,
      packed:part.saved, recording:{offset:part.offset,planned:part.planned,duration},
    });
    setMessage('Salvo il round sul dispositivo…');
    write.then(row=>{
      if (current.current) return;
      if (!row) setMessage('Round non salvato. Controlla lo spazio sul dispositivo.');
      else {
        const {video,gap,clear,incomplete} = row.recording;
        const text = video ? (incomplete ? 'Video interrotto.' : 'Video salvato sul dispositivo.') :
          'Video continuo non disponibile. Conservati i fotogrammi disponibili.';
        setMessage(text + (!clear ? ' Scheletro assente.' : gap>600 ? ' Lettura del corpo discontinua.' : ' Scheletro salvato.'));
      }
    });
    return write;
  },[archive.capture,archive.roundSink]);

  useLayoutEffect(()=>{
    if (!enabled || !round || !privateBackupAllowed()) return;
    const video = camera.videoRef.current;
    const recorder = startCameraVideo(video?.srcObject,()=>setMessage('Registrazione video interrotta. Verifica il replay.'));
    const first = recorder?.started ?? performance.now();
    const part = current.current = {
      first, recorder, saved:[], offset:Math.round(elapsed), planned,
      aspect:video?.videoWidth/video?.videoHeight || 1,
      options:{round,mirrored,title:'Round '+round+(elapsed>500?' · ripresa da '+Math.round(elapsed/1000)+' s':''),
        explanation:'Rivedi il lavoro del round. Le pause sono escluse.'},
    };
    setMessage(recorder ? '● Registro il round · video senza audio e scheletro' :
      'Video continuo non disponibile. Salvo fotogrammi e scheletro per tutto il round.');
    archive.roundSink.current = frame=>{
      if (frame.t < first || !Number.isFinite(frame.t)) return;
      const item = packFrame(frame,first);
      if (part.saved.length && part.saved.at(-1).t>=item.t) return;
      if (frame.aspect) part.aspect = frame.aspect;
      if (!recorder) item.photo = Promise.resolve(camera.photoAt(frame.t)).then(encodeReplayPhoto).catch(()=>null);
      part.saved.push(item);
    };
    const hide=()=>{if(document.hidden)finish();};
    document.addEventListener('visibilitychange',hide);
    window.addEventListener('pagehide',finish);
    return ()=>{
      document.removeEventListener('visibilitychange',hide);
      window.removeEventListener('pagehide',finish);
      finish();
    };
    // elapsed is a starting offset, not a reason to restart at every tick.
  },[enabled,round,mirrored,finish,camera.videoRef,camera.photoAt,archive.roundSink]);
  return {enabled,setEnabled,finish,message};
}
