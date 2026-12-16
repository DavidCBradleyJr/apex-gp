// Carry the same authored nose markings onto the dedicated Ferrari cockpit car; no driver/rig edit.
import path from 'node:path';
import {projectTopLivery} from './lib/project-top-livery.mjs';
const report=projectTopLivery({root:path.resolve(import.meta.dirname,'..'),
  source:"assets/f1-2026/source/ferrari-pov-car-original.glb",
  sourcePin:"aaa8a3dba4832a872d79315cef1b5fe2e98b8b82ad31f1b2455190bafed040ef",
  output:"assets/f1-2026/derivatives/ferrari-pov-nose-livery-pilot.glb",
  evidence:"assets/f1-2026/evidence/ferrari-pov-nose-livery",
  nodeName:"ferrari_pov_nose_vector_livery",
  materialName:"SF26_POV_NOSE_VECTOR_LIVERY",
  meshName:"SF26_POV_NOSE_PROJECTED_SURFACE"
});
console.log(JSON.stringify(report));
