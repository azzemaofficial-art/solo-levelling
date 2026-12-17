import React, {lazy, Suspense, useState, useCallback} from 'react';
import MmaFigure from './MmaFigure';
import { poseGuide } from '../mma/poseGuide';

const Rig = lazy(()=>import('./MmaRigView'));

// Un solo orologio. La versione leggera resta disponibile se manca WebGL.
export default function MmaDemo({compact=false,...props}) {
  const [failed,setFailed]=useState(false);
  const fallback=useCallback(()=>setFailed(true),[]);
  const drawing=<MmaFigure {...props}/>;
  if (failed) {
    const guide=poseGuide(props.frame,props.stance);
    return <>{drawing}{!compact && <div className="mma-orbit-tip">{guide.feet} {guide.hips} {guide.upper}</div>}</>;
  }
  return <Suspense fallback={drawing}><Rig {...props} compact={compact} onFallback={fallback}/></Suspense>;
}
