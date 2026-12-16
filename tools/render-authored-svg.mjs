// Rasterize code-native SVG artwork in a disposable local Chrome context.
// The SVG must have explicit width/height and no remote images/fonts/scripts.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {connect} from '../test/chrome-cdp.mjs';
const [input,output]=process.argv.slice(2);assert(input&&output,'Usage: node tools/render-authored-svg.mjs input.svg output.png');
const bytes=fs.readFileSync(input),svg=bytes.toString('utf8');assert(!/<(?:image|script|foreignObject)\b/i.test(svg),'Only self-contained authored vectors may be rendered by this helper');
assert(!/(?:href\s*=\s*["'](?:https?:|\/\/)|@import|@font-face)/i.test(svg),'External resources are not permitted');
const client=await connect();try{
 const data=await client.evaluate(`(async()=>{const text=new TextDecoder().decode(Uint8Array.from(atob('${bytes.toString('base64')}'),x=>x.charCodeAt(0))),doc=new DOMParser().parseFromString(text,'image/svg+xml');if(doc.querySelector('parsererror'))throw Error(doc.querySelector('parsererror').textContent);const svg=doc.documentElement,width=parseFloat(svg.getAttribute('width')),height=parseFloat(svg.getAttribute('height'));if(!(width>0&&height>0&&width<=8192&&height<=8192))throw Error('Explicit pixel dimensions required');const url=URL.createObjectURL(new Blob([text],{type:'image/svg+xml'}));try{const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('SVG decode failed'));image.src=url;});const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;canvas.getContext('2d').drawImage(image,0,0,width,height);return canvas.toDataURL('image/png');}finally{URL.revokeObjectURL(url);}})()`);
 assert(data?.startsWith('data:image/png;base64,'));const result=Buffer.from(data.split(',')[1],'base64');fs.writeFileSync(output,result);console.log(JSON.stringify({input,svgSha256:crypto.createHash('sha256').update(bytes).digest('hex'),output,pngSha256:crypto.createHash('sha256').update(result).digest('hex'),bytes:result.length,width:result.readUInt32BE(16),height:result.readUInt32BE(20)}));
}finally{await client.close();}
