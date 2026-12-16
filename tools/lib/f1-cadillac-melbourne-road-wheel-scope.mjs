import assert from 'node:assert/strict';
import {ferrariWheelMaterial,validateFerrariRoadWheels} from './f1-ferrari-road-wheel-scope.mjs';

export const cadillacRoadWheelMaterial='MAC-26 Melbourne wheels and Pirelli tyres';

export function validateCadillacMelbourneRoadWheels(before,after){
  const doc=structuredClone(after.doc);
  const material=doc.materials[before.doc.materials.length];
  assert.equal(material.name,cadillacRoadWheelMaterial);
  material.name=ferrariWheelMaterial;
  validateFerrariRoadWheels(before,{...after,doc});
}
