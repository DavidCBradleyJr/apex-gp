import {validateFrontAeroScope} from './f1-front-aero-scope.mjs';

const ranges = {exterior:[[27111,30918]], cockpit:[[4812,8619]]};

export function validateCadillacFrontAero(before, after, kind) {
  validateFrontAeroScope(before, after, {
    label:'Cadillac front wing',
    body:kind === 'exterior' ? 'body' : 'MAC26_original_forward_body',
    prefix:'cadillac_mac26_front_',
    ranges:ranges[kind],
    removed:3807,
    addedMeshes:29,
    movers:['flap_middle_left','flap_middle_right','flap_upper_left','flap_upper_right'],
  });
}
