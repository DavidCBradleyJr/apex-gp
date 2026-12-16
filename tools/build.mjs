/** Cross-platform static build: node tools/build.mjs. */
import fs from 'node:fs';
import path from 'node:path';
import { prepareF1Package, projectRoot as root } from './prepare-f1-package.mjs';
prepareF1Package(root);
const copy=(source,destination)=>{fs.mkdirSync(path.dirname(path.join(root,destination)),{recursive:true});fs.copyFileSync(path.join(root,source),path.join(root,destination));};
for(const file of ['index.html','game.js','rig.js','overlay.js','webhid-ffb.js'])copy('src/'+file,'docs/'+file);
for(const dest of ['docs','design/project']) {
  for(const file of fs.readdirSync(path.join(root,'vendor')).filter(f=>f.endsWith('.js')))copy('vendor/'+file,dest+'/vendor/'+file);
  for(const file of fs.readdirSync(path.join(root,'vendor/f1-models')).filter(f=>f.endsWith('.glb')))copy('vendor/f1-models/'+file,dest+'/vendor/f1-models/'+file);
  for(const file of fs.readdirSync(path.join(root,'src/audio')))if(fs.statSync(path.join(root,'src/audio',file)).isFile())copy('src/audio/'+file,dest+'/audio/'+file);
}
for(const file of ['game.js','overlay.js'])copy('src/'+file,'design/project/'+file);
fs.writeFileSync(path.join(root,'docs/.nojekyll'),'');console.log('docs/ and Design runtime copies built.');
