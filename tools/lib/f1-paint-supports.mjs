// Explicit reviewed artwork supports, never inferred from transparent materials.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const keys=['modelSha256','nodes','policy','schema'];
const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
export function validatePaintSupportDeclaration(value,modelSha256,label='Paint supports'){
  assert(value&&typeof value==='object'&&!Array.isArray(value),label+' declaration object required');
  assert.deepEqual(Object.keys(value).sort(),keys,label+' exact declaration keys required');
  assert.equal(value.schema,1,label+' schema');
  assert.equal(value.policy,'paint-support-ghost-v1',label+' policy');
  assert(/^[a-f0-9]{64}$/.test(value.modelSha256),label+' model SHA-256 required');
  assert.equal(value.modelSha256,modelSha256,label+' final model SHA-256 differs');
  assert(Array.isArray(value.nodes)&&value.nodes.length>0&&value.nodes.length<=8,label+' requires 1..8 node names');
  assert(value.nodes.every(n=>typeof n==='string'&&n.length>0&&n.length<=160&&n.trim()===n),label+' invalid node name');
  assert.equal(new Set(value.nodes).size,value.nodes.length,label+' duplicate node names');
  return {schema:1,policy:'paint-support-ghost-v1',modelSha256:value.modelSha256,nodes:[...value.nodes].sort()};
}

export function applyPaintSupports({catalog,manifest,files}){
  for(const[id,car]of Object.entries(catalog)){
    const pin=manifest?.cars?.[id],declared=pin&&Object.hasOwn(pin,'paintSupports');
    if(!declared){assert(!Object.hasOwn(car,'paintSupports'),id+' undeclared paint supports');continue;}
    assert.equal(car.sha256,pin.sha256,id+' paint supports require the final manifest model');
    const value=validatePaintSupportDeclaration(pin.paintSupports,pin.sha256,id+' paint supports');
    if(Object.hasOwn(car,'paintSupports'))assert.deepEqual(validatePaintSupportDeclaration(car.paintSupports,car.sha256),value,id+' source declaration differs');
    const model=files.get(car.file);assert(model?.data&&model.doc,id+' final model required');
    assert.equal(sha(model.data),value.modelSha256,id+' actual final GLB SHA-256 differs');
    const doc=model.doc,parents=doc.nodes.map(()=>[]),wheelNodes=new Set();
    for(const[i,n]of doc.nodes.entries())for(const c of n.children||[])parents[c].push(i);
    function wheel(i){if(wheelNodes.has(i))return;wheelNodes.add(i);for(const c of doc.nodes[i].children||[])wheel(c);}
    for(const[i,n]of doc.nodes.entries())if(n.extras?.wheel!==undefined)wheel(i);
    const bodyMeshes=new Set(doc.nodes.filter(n=>n.name==='body').map(n=>n.mesh));
    for(const name of value.nodes){
      const matches=doc.nodes.flatMap((n,i)=>n.name===name?[i]:[]);assert.equal(matches.length,1,id+' paint support must resolve uniquely: '+name);
      const index=matches[0],node=doc.nodes[index],label=id+' paint support '+name;
      assert(name!=='body'&&name!==car.root,label+' cannot be main body/root');
      assert(Number.isInteger(node.mesh)&&doc.meshes[node.mesh],label+' mesh required');
      assert(!bodyMeshes.has(node.mesh),label+' cannot alias main body mesh');
      assert.strictEqual(node.extras?.carBody,true,label+' carBody tag required');
      assert(!wheelNodes.has(index),label+' cannot be a wheel descendant');
      assert(node.skin===undefined,label+' cannot be skinned');
      assert(node.weights===undefined||node.weights.length===0,label+' cannot have morph weights');
      assert(!(node.children?.length),label+' must be a mesh leaf');
      const lineage=new Set(),pending=[index];while(pending.length){const i=pending.pop();if(lineage.has(i))continue;lineage.add(i);pending.push(...parents[i]);}
      for(const i of lineage)assert(doc.nodes[i].skin===undefined,label+' cannot have skinned ancestry');
      for(const animation of doc.animations||[])for(const channel of animation.channels||[])assert(!lineage.has(channel.target?.node),label+' or its ancestor is animated');
      const mesh=doc.meshes[node.mesh];assert.equal(mesh.primitives?.length, 1, label+' requires one primitive to load as a named Mesh');
      assert(mesh.weights===undefined||mesh.weights.length===0,label+' cannot have mesh morph weights');
      for(const p of mesh.primitives){
        assert(p.targets===undefined||p.targets.length===0,label+' cannot have morph targets');
        assert(!Object.keys(p.attributes).some(k=>/^(JOINTS|WEIGHTS)_/.test(k)),label+' cannot carry skin streams');
        const material=doc.materials?.[p.material];assert(['MASK','BLEND'].includes(material?.alphaMode),label+' textured MASK/BLEND material required');
        if(material.alphaMode==='MASK')assert(Number.isFinite(material.alphaCutoff??.5)&&(material.alphaCutoff??.5)>0&&(material.alphaCutoff??.5)<=1,label+' MASK cutoff invalid');
        const map=material.pbrMetallicRoughness?.baseColorTexture,texture=doc.textures?.[map?.index],image=doc.images?.[texture?.source],view=doc.bufferViews?.[image?.bufferView];
        assert(Number.isInteger(map?.index)&&texture&&image&&view,label+' active base-colour image required');
        assert(image.uri===undefined&&view.buffer===0,label+' embedded base-colour image required');
        assert(p.attributes['TEXCOORD_'+(map.texCoord??0)]!==undefined,label+' active UV stream required');
      }
    }
    car.paintSupports=value;
  }
}

// Self-contained so the engine generator can embed this exact function without
// an import or a second policy implementation. Catalog metadata is authoritative;
// untrusted source extras.paintSupport never authorize hiding any mesh.
export function applyPaintSupportRuntime(model,entry,animations=[]){
  const fail=message=>{throw Error('Paint supports: '+message);};
  const meshes=[];model.traverse(o=>{if(o.isMesh){o.userData.paintSupport=false;meshes.push(o);}});
  if(!entry||!Object.hasOwn(entry,'paintSupports'))return [];
  const p=entry.paintSupports;
  if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).sort().join(',')!=='modelSha256,nodes,policy,schema')fail('exact declaration keys required');
  if(p.schema!==1||p.policy!=='paint-support-ghost-v1')fail('schema/policy');
  if(!/^[a-f0-9]{64}$/.test(p.modelSha256)||p.modelSha256!==entry.sha256||p.modelSha256!==model.userData.modelSha)fail('final model SHA-256 differs');
  if(!Array.isArray(p.nodes)||!p.nodes.length||p.nodes.length>8||p.nodes.some(n=>typeof n!=='string'||!n.length||n.length>160||n.trim()!==n)||new Set(p.nodes).size!==p.nodes.length)fail('1..8 unique node names required');
  const bodyGeometry=new Set(meshes.filter(o=>o.name==='body').map(o=>o.geometry)),selected=[];
  for(const name of p.nodes){
    const matches=meshes.filter(o=>o.name===name);if(matches.length!==1)fail('mesh must resolve uniquely: '+name);
    const mesh=matches[0];
    if(name==='body'||name===entry.root||bodyGeometry.has(mesh.geometry)||mesh.userData.carBody!==true||mesh.isSkinnedMesh||mesh.children.length||mesh.morphTargetInfluences?.length||Object.values(mesh.geometry.morphAttributes||{}).some(a=>a.length)||mesh.geometry.attributes.skinIndex||mesh.geometry.attributes.skinWeight)fail('static carBody mesh leaf required: '+name);
    const lineage=[];for(let o=mesh;o;o=o.parent){lineage.push(o);if(o.userData.wheel!==undefined||o.isSkinnedMesh)fail('wheel/skinned ancestry: '+name);}
    for(const clip of animations)for(const track of clip.tracks||[])if(lineage.some(o=>(o.name&&track.name.startsWith(o.name+'.'))||track.name.startsWith(o.uuid+'.')))fail('animated support/ancestor: '+name);
    const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
    if(!materials.length||materials.some(m=>!m?.map||(!m.transparent&&!(m.alphaTest>0))))fail('textured MASK/BLEND material required: '+name);
    selected.push(mesh);
  }
  // Preflight all leaves before authorizing any; clone(true) then deep-copies flags.
  for(const mesh of selected)mesh.userData.paintSupport=true;
  return selected.map(o=>o.name).sort();
}
