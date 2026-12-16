import assert from 'node:assert/strict';
import {ferrariWheelMaterial,validateFerrariRoadWheels} from './f1-ferrari-road-wheel-scope.mjs';

export const audiRoadWheelMaterial='R26 Melbourne APP Tech rims and Pirelli tyres';

export function validateAudiMelbourneRoadWheels(before,after){
  const doc=structuredClone(after.doc);
  const material=doc.materials[before.doc.materials.length];
  assert.equal(material.name,audiRoadWheelMaterial);
  material.name=ferrariWheelMaterial;
  validateFerrariRoadWheels(before,{...after,doc});
}
