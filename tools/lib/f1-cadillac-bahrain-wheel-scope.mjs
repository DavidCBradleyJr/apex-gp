import assert from 'node:assert/strict';

export const wheelNames={spin:'MAC26_steering_wheel',face:'face_carbon_recessed',legends:'MAC26_bahrain_legends'};
const controls=['mfa','mode','pu'];
export const wheelShiftLamps=Array.from({length:16},(_,i)=>'MAC26_shift_lamp_'+i);
export const wheelTints=[4,5,6,11,13].map(i=>'MAC26_button_'+i);
export const wheelUpperCaps=[0,1,7,8];
export const wheelGrips=['MAC26_open_grip_-1','MAC26_open_grip_1'];
export const wheelRebuilt=['MAC26_lcd_bezel',...controls.flatMap(k=>['MAC26_'+k+'_knob','MAC26_'+k+'_pointer']),
  ...Array.from({length:14},(_,i)=>i).filter(i=>!wheelUpperCaps.includes(i)).map(i=>'MAC26_button_gasket_'+i),
  ...wheelShiftLamps.slice(0,-1)];
export const wheelAdded=['MAC26_lcd_silver_edge','MAC26_shift_escutcheon','MAC26_selector_backer',
  'MAC26_selector_artwork',wheelShiftLamps.at(-1)];
export const cadillacWheelPanelCount=14;

function binary({data}){
  const start=20+data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(start+4),0x004e4942);
  assert.equal(data.length,start+8+data.readUInt32LE(start));
  return data.subarray(start+8);
}

export function pruneCadillacWheelControls(source){
  assert(!source.skins&&!source.animations);
  const next=structuredClone(source),spin=source.nodes.find(n=>n.name===wheelNames.spin);
  const match=/^MAC26_(mfa|mode|pu)_(scale_\d+|housing)$/;
  const hiddenCaps=new Set(wheelUpperCaps.flatMap(i=>['MAC26_button_'+i,'MAC26_button_gasket_'+i]));
  const removed=new Set(spin.children.filter(i=>match.test(source.nodes[i].name)||hiddenCaps.has(source.nodes[i].name)));
  assert.equal(removed.size,33+hiddenCaps.size);
  const removedMeshes=new Set([...removed].map(i=>source.nodes[i].mesh));
  assert.equal(removedMeshes.size,removed.size);
  function remap(rows,drop){
    const map=new Map(),retained=rows.filter((_,i)=>!drop.has(i));
    let at=0;
    rows.forEach((_,i)=>{if(!drop.has(i))map.set(i,at++);});
    return [retained,map];
  }
  const [nodes,nodeMap]=remap(next.nodes,removed),[meshes,meshMap]=remap(next.meshes,removedMeshes);
  next.nodes=nodes;
  next.meshes=meshes;
  function children(list){return list.filter(i=>!removed.has(i)).map(i=>nodeMap.get(i));}
  for(const n of nodes){
    if(n.mesh!==undefined){assert(meshMap.has(n.mesh));n.mesh=meshMap.get(n.mesh);}
    if(n.children)n.children=children(n.children);
  }
  for(const scene of next.scenes)scene.nodes=children(scene.nodes);
  return next;
}

export function reviseCadillacWheelLegends(positions,indices){
  const near=(a,b)=>Math.abs(a-b)<1e-6,skip=new Set(),fit=[];
  let heads=0,split=0;
  for(const [i,[x,y,z]] of positions.entries()){
    if(near(x,.03015))skip.add(i);
    if(near(x,.0415)){
      skip.add(i);
      split++;
    }
    if(near(x,.0395)){
      fit.push(.0377,y+.008,z);
      heads++;
    }else fit.push(x,y,z);
  }
  assert.equal(heads,12);
  assert.equal(split,16);
  const retained=[];
  for(let i=0;i<indices.length;i+=3){
    const face=indices.slice(i,i+3),count=face.filter(id=>skip.has(id)).length;
    assert(count===0||count===3);
    if(count===0)retained.push(...face);
  }
  return {positions:fit.map(Math.fround),indices:retained};
}

function values(doc,data,accessor,dimensions){
  const a=doc.accessors[accessor],v=doc.bufferViews[a.bufferView];
  const read={5123:'readUInt16LE',5125:'readUInt32LE',5126:'readFloatLE'}[a.componentType],size=a.componentType===5123?2:4;
  assert(read&&v.buffer===0&&!a.sparse&&!a.normalized);
  const start=(v.byteOffset??0)+(a.byteOffset??0),step=v.byteStride??size*dimensions;
  return Array.from({length:a.count},(_,i)=>Array.from({length:dimensions},(_,j)=>data[read](start+i*step+j*size)));
}

export function validateCadillacBahrainWheel(before,after){
  const original=pruneCadillacWheelControls(before.doc),next=after.doc,base=binary(before),data=binary(after);
  assert(data.subarray(0,base.length).equals(base),'MAC-26 steering-wheel revision must retain the entire source BIN');
  const restored=structuredClone(next),firstAccessor=original.accessors.length,firstMaterial=original.materials.length;
  const used=new Set(),materials=new Set(),spinOf=d=>d.nodes.find(n=>n.name===wheelNames.spin);
  const originalNode=name=>{
    const id=original.nodes.findIndex(n=>n.name===name);
    assert(id>=0&&spinOf(original).children.includes(id),name);
    return id;
  };
  const binding=name=>{
    const id=originalNode(name),mesh=original.nodes[id].mesh;
    const old=original.meshes[mesh].primitives[0],active=next.meshes[mesh].primitives[0];
    assert.equal(next.meshes[mesh].primitives.length,1);
    restored.meshes[mesh].primitives[0]=old;
    return [old,active];
  };
  function added(accessor){
    assert(accessor>=firstAccessor&&accessor<next.accessors.length);
    used.add(accessor);
  }
  function material(index){
    assert(index>=firstMaterial&&index<next.materials.length);
    materials.add(index);
    return next.materials[index];
  }
  function rebuilt(primitive){
    const {POSITION:p,NORMAL:n,TEXCOORD_0:uv,...other}=primitive.attributes;
    assert.deepEqual(other,{});
    for(const i of [p,n,primitive.indices,...(uv===undefined?[]:[uv])])added(i);
    assert.equal(next.accessors[p].count,next.accessors[n].count);
    if(uv!==undefined)assert.equal(next.accessors[p].count,next.accessors[uv].count);
    assert(next.accessors[primitive.indices].count%3===0);
    material(primitive.material);
  }
  for(const name of wheelRebuilt){
    const [,primitive]=binding(name);
    rebuilt(primitive);
    if(wheelShiftLamps.includes(name)){
      const id=originalNode(name);
      assert.deepEqual(next.nodes[id],{...original.nodes[id],extras:{shiftLamp:wheelShiftLamps.indexOf(name)}});
      restored.nodes[id]=original.nodes[id];
    }
  }
  for(const name of wheelTints){
    const [old,primitive]=binding(name);
    material(primitive.material);
    assert.deepEqual(primitive,{...old,material:primitive.material});
  }
  const textureStart=original.textures.length;
  for(const name of [wheelNames.face,...wheelGrips]){
    const [old,primitive]=binding(name),uv=primitive.attributes.TEXCOORD_0;
    added(uv);
    assert.equal(next.accessors[uv].count,next.accessors[old.attributes.POSITION].count);
    const mode=name===wheelNames.face?0:2;
    assert.equal(material(primitive.material).pbrMetallicRoughness.baseColorTexture.index,textureStart+mode);
    assert.deepEqual(primitive,{...old,attributes:{...old.attributes,TEXCOORD_0:uv},material:primitive.material});
  }
  const [old,legends]=binding(wheelNames.legends),p=legends.attributes.POSITION;
  added(p);added(legends.indices);
  const filtered=reviseCadillacWheelLegends(values(original,base,old.attributes.POSITION,3),values(original,base,old.indices,1).flat());
  assert.deepEqual(values(next,data,p,3).flat(),filtered.positions);
  assert.deepEqual(values(next,data,legends.indices,1).flat(),filtered.indices);
  assert.deepEqual(legends,{...old,attributes:{...old.attributes,POSITION:p},indices:legends.indices});
  assert.deepEqual(spinOf(restored).children.splice(-wheelAdded.length),wheelAdded.map((_,i)=>original.nodes.length+i));
  for(const [i,name] of wheelAdded.entries()){
    const mesh=original.meshes.length+i;
    assert.deepEqual(next.nodes[original.nodes.length+i],{name,mesh,
      ...(name===wheelShiftLamps.at(-1)?{extras:{shiftLamp:15}}:{})});
    const addedMesh=next.meshes[mesh];
    assert.equal(addedMesh.name,name);
    assert.equal(addedMesh.primitives.length,1);
    rebuilt(addedMesh.primitives[0]);
    if(name==='MAC26_selector_artwork')assert.equal(material(addedMesh.primitives[0].material).pbrMetallicRoughness.baseColorTexture.index,textureStart+1);
  }
  for(const [key,count] of Object.entries({nodes:wheelAdded.length,meshes:wheelAdded.length,materials:materials.size,
    accessors:used.size,bufferViews:used.size+3,textures:3,images:3,samplers:3})){
    assert.equal(next[key].length,original[key].length+count,key);
    restored[key].length=original[key].length;
  }
  const images=next.images.slice(original.images.length).map((image,i)=>{
    assert.equal(image.mimeType,'image/png');
    assert.deepEqual(next.textures[textureStart+i],{source:original.images.length+i,sampler:original.samplers.length+i});
    const {byteOffset,byteLength}=next.bufferViews[image.bufferView],bytes=data.subarray(byteOffset,byteOffset+byteLength);
    assert.equal(bytes.toString('hex',0,8),'89504e470d0a1a0a');
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[[64,64],[1536,512],[1024,512]][i]);
    return bytes;
  });
  for(const view of next.bufferViews.slice(original.bufferViews.length))assert(view.byteOffset>=base.length);
  restored.buffers[0].byteLength=original.buffers[0].byteLength;
  assert.deepEqual(restored,original,'Every unmodified Cadillac part and live surface must remain exact after reindexing');
  return images;
}
