// Independent checks of the exported local derivative and preserved original.
const fs=require('fs'),path=require('path'),assert=require('assert'),crypto=require('crypto'),vm=require('vm');
const root=path.resolve(__dirname,'..'),directory=path.join(root,'assets/f1-2026/neutral-gloves');
const original=fs.readFileSync(path.join(root,'assets/driver-pov/derived/driver-left-glove.glb'));
const preserved=fs.readFileSync(path.join(directory,'source-original.glb')),neutral=fs.readFileSync(path.join(directory,'neutral-driver-hand.glb'));
const report=JSON.parse(fs.readFileSync(path.join(directory,'manifest.json'))),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
assert(original.equals(preserved),'Original glove source changed');assert.equal(sha(original),report.source.sha256);assert.equal(sha(neutral),report.derivative.sha256);
function parse(blob){
 const length=blob.readUInt32LE(12),doc=JSON.parse(blob.toString('utf8',20,20+length)),base=28+length;
 const accessor=index=>{const a=doc.accessors[index],v=doc.bufferViews[a.bufferView];return blob.subarray(base+(v.byteOffset||0)+(a.byteOffset||0),base+(v.byteOffset||0)+(a.byteOffset||0)+v.byteLength);};
 return{doc,accessor,p:doc.meshes[0].primitives[0]};
}
const a=parse(original),b=parse(neutral),p=a.accessor(a.p.attributes.POSITION),q=b.accessor(b.p.attributes.POSITION);
assert.equal(p.length,q.length);assert(!b.doc.images&&!b.doc.textures,'Neutral derivative retained Ferrari atlas');
assert(a.accessor(a.p.attributes.TEXCOORD_0).equals(b.accessor(b.p.attributes.TEXCOORD_0)),'UV layout changed');
assert(a.accessor(a.p.indices).equals(b.accessor(b.p.indices)),'Topology changed');
const inside=(point,polygon)=>{let value=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[i],b=polygon[j];if((a[1]>point[1])!==(b[1]>point[1])&&point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0])value=!value;}return value;};
let changed=0,maxMove=0;
for(let k=0;k<p.length;k+=12){
 const old=[0,1,2].map(j=>p.readFloatLE(k+j*4)),next=[0,1,2].map(j=>q.readFloatLE(k+j*4));
 assert(next.every(Number.isFinite));assert(p.subarray(k+4,k+12).equals(q.subarray(k+4,k+12)),'Y/Z moved');
 if(!p.subarray(k,k+4).equals(q.subarray(k,k+4))){
  changed++;assert(old[0]<-.012&&report.patches.some(patch=>inside([old[2],old[1]],patch.polygon_yz)),'Position moved outside documented dorsal masks');
  maxMove=Math.max(maxMove,Math.abs(old[0]-next[0]));
 }
}
assert(changed>1000&&changed<1500,'Correction mask unexpectedly broad or empty');assert(maxMove<.005,'Unexpected hand-scale displacement');
assert.equal(changed,report.checks.changed_positions);assert(report.checks.minimum_sampled_grip_clearance_mm>=1.4);
const normal=b.accessor(b.p.attributes.NORMAL);for(let k=0;k<normal.length;k+=12){const n=[0,1,2].map(j=>normal.readFloatLE(k+j*4));assert(n.every(Number.isFinite)&&Math.abs(Math.hypot(...n)-1)<1e-5,'Invalid local normal');}
const context={window:{}};vm.runInNewContext(fs.readFileSync(path.join(root,'vendor/neutral-driver-hands.js'),'utf8'),context);
assert(Buffer.from(context.window.NEUTRAL_DRIVER_HAND_GLB,'base64').equals(neutral),'Runtime derivative differs');
console.log('Neutral glove PASS:',changed,'dorsal-only X corrections; source, topology, UV and all other positions preserved; maximum',maxMove*1000,'mm.');
