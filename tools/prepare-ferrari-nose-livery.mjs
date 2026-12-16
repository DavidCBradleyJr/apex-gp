// Reference-led Ferrari exterior top-nose decal; verified output df79 remains identical.
import path from 'node:path';
import {projectTopLivery} from './lib/project-top-livery.mjs';
const report=projectTopLivery({root:path.resolve(import.meta.dirname,'..'),
  source:"assets/f1-2026/derivatives/ferrari-material-pilot.glb",
  sourcePin:"11a79dcd07eb97dc68e798d7d47676a5d27e52c3b087390f153b5c664148cd21",
  output:"assets/f1-2026/derivatives/ferrari-nose-livery-pilot.glb",
  evidence:"assets/f1-2026/evidence/ferrari-nose-livery"
});
console.log(JSON.stringify(report));
