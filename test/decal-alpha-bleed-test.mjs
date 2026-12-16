import assert from 'node:assert/strict';
import {decodeRgba8Png,encodeRgba8Png,bleedTransparentRgb} from '../tools/lib/png-rgba.mjs';
// Two visible colors with fully transparent borders and an antialiased texel.
const p=Buffer.from([0,0,0,0,200,20,10,255,21,9,8,3,0,0,0,0,0,0,0,0,10,40,220,128,0,0,0,0,0,0,0,0]);
const result=bleedTransparentRgb(p,4,2),png=encodeRgba8Png({width:4,height:2,pixels:result.pixels}),decoded=decodeRgba8Png(png);
assert.equal(decoded.width,4);assert.equal(decoded.height,2);assert(decoded.pixels.equals(result.pixels));assert.deepEqual([...result.pixels.subarray(0,4)],[200,20,10,0]);assert.deepEqual([...result.pixels.subarray(24,28)],[10,40,220,0]);
for(let i=0;i<p.length;i+=4){assert.equal(result.pixels[i+3],p[i+3]);if(p[i+3]>0)assert(result.pixels.subarray(i,i+4).equals(p.subarray(i,i+4)));}
assert.throws(()=>bleedTransparentRgb(Buffer.alloc(16),2,2),/visible color seed/);const corrupt=Buffer.from(png);corrupt[corrupt.length-5]^=1;assert.throws(()=>decodeRgba8Png(corrupt),/CRC/);
console.log('Alpha bleed PASS: exact alpha/visible RGBA, deterministic edge-color fill, PNG round-trip/CRC rejection');
