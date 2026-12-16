/* Apex GP — browser F1 sim. Classic script; needs global THREE (r147) + THREE.GLTFLoader + THREE.Sky.
   window.ApexGP.create(canvas, {onTelemetry}) -> game. Sim + track are pure and run in Node for tests. */
(function (root) {
'use strict';
const G = 9.81, RHO = 1.225, TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const ENGINE_URL = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';

const ARTICULATED_COCKPITS = {
  alpine: { presentation: 'a526-articulated-v1', prefix: 'A526', driver: 'Alpine A526 articulated steering', arms: 'gloves', shades: [0x22426f, 0xe9e6ed], sleeve: 0x245286 },
  racingbulls: { presentation: 'vcarb03-articulated-v1', prefix: 'VCARB03', driver: 'Racing Bulls VCARB 03 articulated steering', arms: 'gloves', shades: [0x303341, 0x181b25], sleeve: 0x35447c },
  haas: { presentation: 'vf26-articulated-v1', prefix: 'VF26', driver: 'Haas VF-26 articulated steering', arms: 'gloves', shades: [0x262728, 0x141416], sleeve: 0xd9d9d9 },
  williams: { presentation: 'fw48-articulated-v1', prefix: 'FW48', driver: 'Williams FW48 articulated steering', arms: 'gloves', shades: [0xefeeee, 0xb7c1ce], sleeve: 0xc6cbd6 },
  aston: { presentation: 'amr26-articulated-v1', prefix: 'AMR26', driver: 'Aston Martin AMR26 articulated steering', arms: 'gloves', shades: [0x244d46, 0x162b27] },
  cadillac: { presentation: 'mac26-articulated-v1', prefix: 'MAC26', driver: 'Cadillac MAC-26 articulated steering', arms: 'gloves', shades: [0x42454b, 0x242528] },
  mclaren: { presentation: 'mcl40-articulated-v1', prefix: 'MCL40', driver: 'McLaren articulated steering', arms: 'gloves' },
  audi: { presentation: 'r26-articulated-v1', prefix: 'R26', driver: 'Audi R26 articulated steering', arms: 'gloves', shades: [0x494943, 0x30322e] },
  redbull: { presentation: 'rb22-articulated-v1', prefix: 'RB22', driver: 'Red Bull RB22 articulated steering', arms: 'gloves', shades: [0x263760, 0x1a243c],
    // Red Bull-only race kit. Consumed by createDriver only when present; no extra geometry (material groups + vertex colour).
    sleeve: 0x121a3a,
    sleeveStyle: { roughness: .85, panel: 0x26356e },
    gloveStyle: { back: 0x1b2448, grip: 0x161b2e, gripRoughness: .75, red: 0xd4202c, yellow: 0xf2c230, cuffRoughness: .8 } },
};

// Generated from the verified MCL40 steering sources.
const mcl40Motion = (() => {
const ik = (() => {
const nominal=Object.freeze({upperArmM:.330,forearmToCuffM:.290,shoulderRig:[.800,.680,.190],
 elbowFlexionGuardDegrees:[10,130],eyeRig:[.720,.920,0],hipProxyRig:[.980,.370,0],
 status:'Authored adult nominal, not measured driver dimensions or a percentile; cuff is a geometric contact proxy.'});
const sub=(a,b)=>a.map((v,k)=>v-b[k]),add=(a,b)=>a.map((v,k)=>v+b[k]),mul=(a,s)=>a.map(v=>v*s),dot=(a,b)=>a.reduce((n,v,k)=>n+v*b[k],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>Math.hypot(...a),unit=a=>mul(a,1/len(a)),clamp=x=>Math.max(-1,Math.min(1,x));
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*t*(10-15*t+6*t*t);};
function solveTwoLink({shoulder,cuff,wristDirection,phi=0,poleOut=.3,L1=nominal.upperArmM,L2=nominal.forearmToCuffM}){
 const delta=sub(cuff,shoulder),distance=len(delta),axis=unit(delta),flexion=Math.acos(clamp((distance*distance-L1*L1-L2*L2)/(2*L1*L2)))*180/Math.PI;
 if(distance>L1+L2||distance<Math.abs(L1-L2))return{reachable:false,distance,overReachM:Math.max(0,distance-L1-L2),reason:'Target outside exact fixed-segment reach; no stretched output'};
 const along=(L1*L1-L2*L2+distance*distance)/(2*distance),radius=Math.sqrt(Math.max(0,L1*L1-along*along)),side=shoulder[2]<0?-1:1,pole=[0,-1,side*poleOut],u=unit(sub(pole,mul(axis,dot(pole,axis)))),v=unit(cross(axis,u));
 const elbow=add(add(shoulder,mul(axis,along)),mul(add(mul(u,Math.cos(phi)),mul(v,Math.sin(phi))),radius)),upper=unit(sub(elbow,shoulder)),forearm=unit(sub(cuff,elbow));
 return{reachable:true,shoulder,cuff,elbow,distance,phi,elbowCircleRadiusM:radius,upperLengthM:len(sub(elbow,shoulder)),forearmLengthM:len(sub(cuff,elbow)),elbowFlexionDegrees:flexion,
  elbowGuard: flexion>=nominal.elbowFlexionGuardDegrees[0]&&flexion<=nominal.elbowFlexionGuardDegrees[1],wristAxisDeflectionDegrees:Math.acos(clamp(dot(forearm,unit(wristDirection))))*180/Math.PI,upperDirection:upper,forearmDirection:forearm};
}
return { smooth, solveTwoLink };
})();

const rails = (() => {
const gripRadius = .018;
const gripSpine = [
  [.010, .058, .080], [.010, .072, .122], [.010, .040, .152],
  [.010, -.040, .152], [.010, -.084, .125], [.010, -.076, .066],
];
return { gripRadius, gripSpine };
})();

const glove = (() => {
const { gripRadius, gripSpine } = rails;
const radialGap = .0008;
const fingerSpecs = [
  { name: 'index', offset: -.023, width: .0146, length: .050 },
  { name: 'middle', offset: -.0075, width: .0148, length: .056 },
  { name: 'ring', offset: .008, width: .0145, length: .052 },
  { name: 'pinky', offset: .023, width: .0127, length: .045 },
];

function lattice(T, columns, rows, vertex) {
  const positions = [], indices = [];
  const stride = columns + 1;
  const layer = stride * (rows + 1);
  for (let depth = 0; depth < 2; depth++) {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) positions.push(...vertex(i / columns, j / rows, depth).toArray());
    }
  }
  const quad = (a, b, c, d) => indices.push(a, b, c, a, c, d);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const a = j * stride + i;
      quad(a, a + stride, a + stride + 1, a + 1);
      quad(a + layer, a + layer + 1, a + layer + stride + 1, a + layer + stride);
    }
  }
  for (let i = 0; i < columns; i++) {
    const b = rows * stride + i;
    quad(i, i + 1, i + 1 + layer, i + layer);
    quad(b, b + layer, b + 1 + layer, b + 1);
  }
  for (let j = 0; j < rows; j++) {
    const l = j * stride, r = l + columns;
    quad(l, l + layer, l + stride + layer, l + stride);
    quad(r, r + stride, r + stride + layer, r + layer);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  // The source rail and finger order can be mirrored. Orient each closed part outward.
  const vector = new T.Vector3(), cross = new T.Vector3();
  let signedVolume = 0;
  for (let i = 0; i < indices.length; i += 3) {
    vector.fromArray(positions, indices[i] * 3);
    cross.crossVectors(new T.Vector3().fromArray(positions, indices[i + 1] * 3),
      new T.Vector3().fromArray(positions, indices[i + 2] * 3));
    signedVolume += vector.dot(cross);
  }
  if (signedVolume < 0) {
    for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
    geometry.setIndex(indices);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return { geometry, innerVertexCount: layer };
}

function gripFrame(T, rail) {
  const curve = new T.CatmullRomCurve3(gripSpine.map(([x, y, z]) => new T.Vector3(x, y, rail * z)));
  const length = curve.getLength();
  const back = new T.Vector3(-1, 0, 0);
  const section = unit => {
    const c = curve.getPointAt(unit);
    const axial = curve.getTangentAt(unit).normalize();
    const out = new T.Vector3(0, 0, rail);
    out.addScaledVector(axial, -out.dot(axial)).normalize();
    return { c, axial, out };
  };
  return { curve, length, back, section };
}

function makeGlove(T, rail, station, handedness, openAmount = 0, roll = 0) {
  const spine = gripFrame(T, rail);
  const orientation = rail === handedness ? 1 : -1;
  const point = (offset, angle, radius) => {
    const { c, out } = spine.section(station + orientation * offset / spine.length);
    return c.addScaledVector(spine.back, Math.cos(angle + roll) * radius).addScaledVector(out, Math.sin(angle + roll) * radius);
  };
  const base = gripRadius + radialGap;
  const palm = lattice(T, 10, 10, (s, u, outer) => {
    const offset = (s - .5) * .069 * (.88 + .12 * Math.sin(Math.PI * u));
    const radius = base + .0015 * (2 * s - 1) ** 4 +
      outer * (.008 + .010 * Math.sin(Math.PI * u) * Math.sin(Math.PI * s));
    return point(offset, -.16 + .98 * u, radius);
  });
  function digit(spec, start, direction) {
    const thickness = spec.name === 'thumb' ? .0065 : .006;
    const nominal = base + thickness;
    const startAngle = start + roll;
    const curvature = (1 - .81 * openAmount) / nominal;
    return lattice(T, 5, 14, (s, u, outer) => {
      const taper = 1 - .52 * Math.pow(u, 5) - .11 * Math.pow(1 - u, 3);
      const offset = spec.offset + (s - .5) * spec.width * taper;
      const { c, out } = spine.section(station + orientation * offset / spine.length);
      const radial = spine.back.clone().multiplyScalar(Math.cos(startAngle)).addScaledVector(out, Math.sin(startAngle));
      const along = spine.back.clone().multiplyScalar(-Math.sin(startAngle) * direction)
        .addScaledVector(out, Math.cos(startAngle) * direction);
      const turn = curvature * spec.length * u;
      const center = c.addScaledVector(radial, nominal - (1 - Math.cos(turn)) / curvature)
        .addScaledVector(along, Math.sin(turn) / curvature);
      const normal = radial.multiplyScalar(Math.cos(turn)).addScaledVector(along, Math.sin(turn));
      const width = thickness * (.8 + .2 * Math.sin(Math.PI * s)) * (1 - .33 * u ** 4);
      return center.addScaledVector(normal, outer ? width : -width);
    });
  }
  const parts = [{ name: 'palm', ...palm }, ...fingerSpecs.map(spec => ({ name: spec.name, ...digit(spec, .70, 1) }))];
  parts.push({ name: 'thumb', ...digit({ name: 'thumb', offset: -.031, width: .015, length: .033 }, -.09, -1) });
  const { c, axial, out } = spine.section(station);
  axial.multiplyScalar(orientation);
  // Rotate the glove registration about the actual curved rail cross section.
  const palmBack = spine.back.clone().multiplyScalar(Math.cos(roll)).addScaledVector(out, Math.sin(roll));
  const palmOut = out.clone().multiplyScalar(Math.cos(roll)).addScaledVector(spine.back, -Math.sin(roll));
  const wrist = c.clone().addScaledVector(palmBack, .067).addScaledVector(axial, .049).addScaledVector(palmOut, .021);
  const cuff = wrist.clone().addScaledVector(palmBack, .045).addScaledVector(axial, .015).addScaledVector(palmOut, .009);
  const palmRoot = point(.011, .16, base + .012);
  const cuffPath = new T.CubicBezierCurve3(palmRoot,
    palmRoot.clone().addScaledVector(palmBack, .028), wrist.clone().addScaledVector(axial, -.009), cuff);
  const junction = new T.TubeGeometry(cuffPath, 17, .0215, 16);
  junction.computeBoundingBox();
  parts.push({ name: 'wrist-and-cuff', geometry: junction, innerVertexCount: 0 });
  return { parts, wrist, cuff, rail, station, handedness, openAmount };
}
return { handAt: makeGlove, gripFrame };
})();

const bone = (() => {
const { solveTwoLink } = ik;
function segment(T, curve, a, b) {
  return {
    getPoint(t, out = new T.Vector3()) {
      return out.copy(curve.getPoint(a + (b - a) * t));
    },
    getTangent(t, out = new T.Vector3()) {
      const k = a + (b - a) * t;
      const before = curve.getPoint(Math.max(0, k - .00025));
      const after = curve.getPoint(Math.min(1, k + .00025));
      return out.copy(after).sub(before).normalize();
    },
  };
}

function boneSweep(T, shoulder, wrist, cuff, side, pole, elbowBlend = .053, cuffTurn = .047, garmentYaw = 0) {
  const desired = wrist.clone().sub(cuff).normalize();
  const solved = solveTwoLink({
    shoulder: shoulder.toArray(), cuff: wrist.toArray(), wristDirection: desired.toArray(),
    phi: side * pole, poleOut: .15, L1: .330, L2: .270,
  });
  if (!solved.reachable) return null;

  desired.applyAxisAngle(new T.Vector3(0,1,0),side * garmentYaw);
  const elbow = new T.Vector3(...solved.elbow);
  const upper = elbow.clone().sub(shoulder).normalize();
  const fore = cuff.clone().sub(elbow).normalize();
  const upperEnd = elbow.clone().addScaledVector(upper, -elbowBlend);
  const foreStart = elbow.clone().addScaledVector(fore, elbowBlend);
  const foreEnd = cuff.clone().addScaledVector(fore, -cuffTurn);
  const path = new T.CurvePath();
  path.add(new T.LineCurve3(shoulder, upperEnd));
  path.add(new T.CubicBezierCurve3(
    upperEnd, elbow.clone().addScaledVector(upper, -elbowBlend * .32),
    elbow.clone().addScaledVector(fore, elbowBlend * .32), foreStart,
  ));
  path.add(new T.LineCurve3(foreStart, foreEnd));
  path.add(new T.CubicBezierCurve3(
    foreEnd, foreEnd.clone().addScaledVector(fore, cuffTurn * .44),
    cuff.clone().addScaledVector(desired, -cuffTurn * .31), cuff,
  ));

  return {
    solved, cuff, shoulder, wrist, elbow, desired,
    curves: [segment(T, path, 0, .5), segment(T, path, .5, 1)],
    garmentBlend: 1,
  };
}
return { boneSweep };
})();

const first = (() => {
const { handAt: makeGlove } = glove;
const { smooth } = ik;
const toRadians = Math.PI / 180;
const release = 74;
const parked = release + 21;
const neutralStation = .31;
const inwardRoll = -54 * toRadians;

function wheelFrame(T, angle) {
  return new T.Matrix4().makeRotationZ(-.28).setPosition(.520, .758, 0)
    .multiply(new T.Matrix4().makeRotationX(angle));
}
function transportGlove(glove, matrix) {
  for (const part of glove.parts) part.geometry.applyMatrix4(matrix);
  glove.wrist.applyMatrix4(matrix);
  glove.cuff.applyMatrix4(matrix);
  return glove;
}
function seated(T, rail, station, side) {
  return { ...makeGlove(T, rail, station, side, 0, inwardRoll), seat: { rail, station }, transfer: 'seated grip' };
}
function withdrawal(T, angle, side, time) {
  const opening = .5 * smooth(0, 2, time) + .5 * smooth(3, 4, time);
  const rear = -.015 * smooth(2, 3, time) - .010 * smooth(4, 5, time)
    - .010 * smooth(6, 7, time) - .025 * smooth(11, 14, time);
  const glove = makeGlove(T, side, neutralStation, side, opening, inwardRoll);
  const orientation = new T.Matrix3().setFromMatrix4(wheelFrame(T, angle).invert());
  const shift = new T.Vector3(rear, 0, 0).applyMatrix3(orientation);
  return { ...transportGlove(glove, new T.Matrix4().makeTranslation(shift.x, shift.y, shift.z)),
    seat: null, transfer: time <= 4 ? 'opening fingers' : 'releasing rearward' };
}
function park(T, angle, side, degrees) {
  const end = release + 14;
  const leaving = Math.sign(angle) * end * toRadians;
  const atExit = wheelFrame(T, leaving);
  const start = withdrawal(T, leaving, side, 14).wrist.applyMatrix4(atExit);
  const stop = new T.Vector3(.34, .63, side * .10);
  const path = new T.CubicBezierCurve3(start, start.clone().add(new T.Vector3(-.015, 0, 0)),
    new T.Vector3(.345, .655, side * .092), stop);
  const t = smooth(end, parked, degrees);
  const rotation = new T.Quaternion().setFromRotationMatrix(atExit).slerp(new T.Quaternion(), t);
  const glove = makeGlove(T, side, neutralStation + (.44 - neutralStation) * t,
    side, 1 - .68 * t, inwardRoll * (1 - t));
  const atWrist = new T.Matrix4().makeRotationFromQuaternion(rotation).setPosition(path.getPoint(t));
  const fromWrist = new T.Matrix4().makeTranslation(-glove.wrist.x, -glove.wrist.y, -glove.wrist.z);
  const matrix = wheelFrame(T, angle).invert().multiply(atWrist).multiply(fromWrist);
  return { ...transportGlove(glove, matrix), seat: null, transfer: t < 1 ? 'settling below wheel' : 'low stow' };
}

function handAt(T, angle, side) {
  const degrees = Math.abs(angle) / toRadians;
  if (degrees <= release) return seated(T, side, neutralStation, side);
  if (angle * side < 0) {
    const slide = .12 * smooth(96, 112, degrees);
    return seated(T, side, neutralStation + slide, side);
  }
  if (degrees <= release + 14) return withdrawal(T, angle, side, degrees - release);
  return park(T, angle, side, degrees);
}
return { handAt, wheelFrame, toRadians };
})();

const motion = (() => {
const { gripFrame, handAt: makeGlove } = glove;
const { smooth } = ik;
const { boneSweep } = bone;
const { handAt: firstMotion, wheelFrame, toRadians: rad } = first;
const inward = -54 * rad;
const otherRoll = -36 * rad;
const supportStation = .59;
const pickup = 96;
const arrive = 111;
const latch = arrive + 6;
const secondRelease = 121;
const secondPark = secondRelease + 20;

function transformed(glove, matrix) {
  glove.parts.forEach(part => part.geometry.applyMatrix4(matrix));
  glove.wrist.applyMatrix4(matrix);
  glove.cuff.applyMatrix4(matrix);
  return glove;
}
function moveBack(T, glove, angle, x) {
  const local = new T.Vector3(x, 0, 0)
    .applyMatrix3(new T.Matrix3().setFromMatrix4(wheelFrame(T, angle).invert()));
  return transformed(glove, new T.Matrix4().makeTranslation(local.x, local.y, local.z));
}
function registration(T, rail, station, side) {
  const frame = gripFrame(T, rail);
  const axial = frame.section(station).axial.multiplyScalar(rail === side ? 1 : -1);
  const cross = new T.Vector3().crossVectors(frame.back, axial).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(frame.back, axial, cross));
}
function entering(T, angle, side, degrees) {
  const a = makeGlove(T, side, .44, side, .32);
  const b = makeGlove(T, -side, .30, side, 1, otherRoll);
  const sign = Math.sign(angle);
  const endpoint = wheelFrame(T, sign * arrive * rad);
  const start = new T.Vector3(.34, .63, side * .10);
  const finish = b.wrist.clone().applyMatrix4(endpoint).add(new T.Vector3(-.060, 0, 0));
  const curve = new T.CubicBezierCurve3(start, new T.Vector3(.345, .73, side * .125),
    new T.Vector3(.385, .81, side * .13), finish);
  const t = smooth(pickup, arrive, degrees);
  const first = registration(T, side, .44, side);
  const last = registration(T, -side, .30, side);
  const orientation = first.clone().slerp(new T.Quaternion().setFromRotationMatrix(endpoint).multiply(last), t);
  const sourceInverse = first.invert(), targetInverse = last.invert();
  const inverse = wheelFrame(T, angle).invert();
  const wristCar = curve.getPoint(t);
  const interpolate = (s, goal) => s.sub(a.wrist).applyQuaternion(sourceInverse)
    .lerp(goal.sub(b.wrist).applyQuaternion(targetInverse), t)
    .applyQuaternion(orientation).add(wristCar).applyMatrix4(inverse);
  const va = new T.Vector3(), vb = new T.Vector3();
  const parts = a.parts.map((part, i) => {
    const geometry = part.geometry.clone();
    const position = geometry.attributes.position;
    const other = b.parts[i].geometry.attributes.position;
    for (let j = 0; j < position.count; j++) {
      const v = interpolate(va.fromBufferAttribute(position, j), vb.fromBufferAttribute(other, j));
      position.setXYZ(j, v.x, v.y, v.z);
    }
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    return { ...part, geometry };
  });
  return { parts, wrist: wristCar.clone().applyMatrix4(inverse),
    cuff: interpolate(a.cuff.clone(), b.cuff.clone()), seat: null, transfer: 'approaching upper rail' };
}
function secondExit(T, angle, side, degrees) {
  const dr = degrees - secondRelease;
  const rear = -.015 * smooth(2, 3, dr) - .065 * smooth(4, 10, dr);
  const opening = .5 * smooth(0, 2, dr) + .5 * smooth(3, 4, dr);
  if (dr <= 10) {
    const released = makeGlove(T, side, supportStation, side, opening, inward);
    return { ...moveBack(T, released, angle, rear), seat: null, transfer: 'upper grip release' };
  }
  const exitAngle = Math.sign(angle) * (secondRelease + 10) * rad;
  const exitFrame = wheelFrame(T, exitAngle);
  const anchor = makeGlove(T, side, supportStation, side, 1, inward).wrist
    .applyMatrix4(exitFrame).add(new T.Vector3(-.08, 0, 0));
  const path = new T.CubicBezierCurve3(anchor, anchor.clone().add(new T.Vector3(-.035, -.020, side * .127)),
    new T.Vector3(.34, .67, side * .142), new T.Vector3(.34, .63, side * .10));
  const t = smooth(secondRelease + 10, secondPark, degrees);
  const orientation = new T.Quaternion().setFromRotationMatrix(exitFrame).slerp(new T.Quaternion(), t);
  const g = makeGlove(T, side, supportStation + (.44 - supportStation) * t, side, 1 - .68 * t, inward * (1 - t));
  const relative = new T.Matrix4().makeTranslation(-g.wrist.x, -g.wrist.y, -g.wrist.z);
  const world = new T.Matrix4().makeRotationFromQuaternion(orientation).setPosition(path.getPoint(t));
  return { ...transformed(g, wheelFrame(T, angle).invert().multiply(world).multiply(relative)),
    seat: null, transfer: t < 1 ? 'lowering released glove' : 'low stow' };
}

function handAt(T, angle, side) {
  const d = Math.abs(angle) / rad, rising = angle * side < 0;
  if (d <= 74 || (!rising && d <= pickup)) return firstMotion(T, angle, side);
  if (rising) {
    if (d > secondRelease) return secondExit(T, angle, side, d);
    const station = .31 + .28 * smooth(87, 106, d);
    return { ...makeGlove(T, side, station, side, 0, inward), seat: { rail: side, station }, transfer: 'supporting original rail' };
  }
  if (d < arrive) return entering(T, angle, side, d);
  if (d < latch) {
    const open = 1 - smooth(arrive + 4, latch, d);
    const shift = -.06 * (1 - smooth(arrive, arrive + 4, d));
    const glove = makeGlove(T, -side, .30, side, open, otherRoll);
    return { ...moveBack(T, glove, angle, shift), seat: null, transfer: 'closing on upper rail' };
  }
  const station = .30 + .30 * smooth(130, 153, d);
  const roll = otherRoll + (inward - otherRoll) * smooth(130, 148, d);
  return { ...makeGlove(T, -side, station, side, 0, roll), seat: { rail: -side, station }, transfer: 'regrasped' };
}

function fitHandRoute(T, angle, side, wrist, cuff, _stock, rigDelta, risingElbowDegrees = 0) {
  const degrees = Math.abs(angle) / rad;
  const rising = angle * side < 0;
  const departure = 1.25 * Math.min(31, Math.max(0, degrees - 59)) * smooth(59, 66, degrees);
  const pole = rising ? (30 - departure - 1.25 * smooth(90, 108, degrees) +
    -8 * smooth(128, 130, degrees) + 48 * smooth(132.2, 137.5, degrees)) :
    30 - 10 * smooth(pickup, arrive, degrees) + 10 * smooth(arrive, latch + 3, degrees) +
    7 * smooth(131, 135, degrees) * (1 - smooth(138, 143, degrees));
  const shoulder = new T.Vector3(.085, .670, side * .169).sub(rigDelta);
  const correction = rising ? risingElbowDegrees * smooth(44, 55, degrees) * (1 - smooth(68, 80, degrees)) : 0;
  return boneSweep(T, shoulder, wrist, cuff, side, (pole + correction) * rad, .057, .043, 0);
}
return { handAt, fitHandRoute };
})();

const sleeve = (() => {
const fit = Object.freeze({
  shoulderCar: [.085, .670, .169],
  upperM: .330,
  forearmM: .270,
  poleOut: .15,
  parkedWristHub: [-.122, -.142, .152],
  rings: 25,
  ringSegments: 24,
});

function writeSleeve(T, geometry, path) {
  const centers = [], radii = [];
  const positions = geometry.attributes.position;
  const center = new T.Vector3(), axis = new T.Vector3();
  const reference = new T.Vector3(), across = new T.Vector3(), up = new T.Vector3(), surface = new T.Vector3();
  for (let i = 0; i < fit.rings; i++) {
    const t = i / (fit.rings - 1);
    const curve = path.curves[i <= 12 ? 0 : 1];
    const local = i <= 12 ? t * 2 : (t - .5) * 2;
    curve.getPoint(local, center);
    curve.getTangent(local, axis);
    reference.set(0, Math.abs(axis.z) > .9 ? 1 : 0, Math.abs(axis.z) > .9 ? 0 : 1);
    across.crossVectors(axis, reference).normalize();
    up.crossVectors(axis, across);
    centers.push(center.toArray());
    let radius = 0;
    for (let j = 0; j <= fit.ringSegments; j++) {
      const angle = j / fit.ringSegments * 2 * Math.PI;
      const base = .045 - .023 * t + .004 * Math.sin(t * Math.PI) +
        .0018 * Math.sin(t * 38 + angle * 3) * Math.sin(t * Math.PI);
      surface.copy(center).addScaledVector(across, Math.cos(angle) * base)
        .addScaledVector(up, Math.sin(angle) * base * .86);
      positions.setXYZ(i * (fit.ringSegments + 1) + j, surface.x, surface.y, surface.z);
      radius = Math.max(radius, center.distanceTo(surface));
    }
    radii.push(radius);
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return { centers, radii };
}
return { fit, writeSleeve };
})();

const { wheelFrame } = first;
const { handAt, fitHandRoute } = motion;
const { fit, writeSleeve } = sleeve;

// Closes the open far end of a TubeGeometry with a flat disc (own vertices, so the rim stays crisp): +radial triangles.
function capTubeEnd(T, tube, tubular, radial) {
  const stride = radial + 1, first = tubular * stride;
  const pos = tube.attributes.position, nrm = tube.attributes.normal, uv = tube.attributes.uv;
  const center = new T.Vector3(), before = new T.Vector3(), v = new T.Vector3();
  for (let k = 0; k < radial; k++) {
    center.add(v.fromBufferAttribute(pos, first + k));
    before.add(v.fromBufferAttribute(pos, first - stride + k));
  }
  center.multiplyScalar(1 / radial); before.multiplyScalar(1 / radial);
  const axis = center.clone().sub(before).normalize();
  const n = pos.count;
  const positions = new Float32Array((n + stride + 1) * 3), normals = new Float32Array((n + stride + 1) * 3), uvs = new Float32Array((n + stride + 1) * 2);
  positions.set(pos.array); normals.set(nrm.array); uvs.set(uv.array);
  for (let k = 0; k < stride; k++) {
    v.fromBufferAttribute(pos, first + k).toArray(positions, (n + k) * 3);
    axis.toArray(normals, (n + k) * 3);
  }
  center.toArray(positions, (n + stride) * 3); axis.toArray(normals, (n + stride) * 3);
  const index = Array.from(tube.index.array);
  const a = new T.Vector3().fromArray(positions, n * 3).sub(center), b = new T.Vector3().fromArray(positions, (n + 1) * 3).sub(center);
  const flip = a.cross(b).dot(axis) < 0;
  for (let k = 0; k < radial; k++) index.push(n + stride, flip ? n + k + 1 : n + k, flip ? n + k : n + k + 1);
  const capped = new T.BufferGeometry();
  capped.setAttribute('position', new T.BufferAttribute(positions, 3));
  capped.setAttribute('normal', new T.BufferAttribute(normals, 3));
  capped.setAttribute('uv', new T.BufferAttribute(uvs, 2));
  capped.setIndex(index);
  capped.computeBoundingBox();
  tube.dispose();
  return capped;
}

// Tripo race glove (vendor/cockpit-gloves.js): parsed once, geometry and textures shared by every cockpit; each cockpit tints its own material.
// Local frame: +Y grip axis (towards the cuff), +Z radial direction to the cuff, +X = Y x Z; a right hand (the left glove is mirrored with scale.x = -1).
let cockpitGloveAsset = null;
const TRIPO_GLOVE_STATION = .5; // fraction along the side grip; the procedural seat is .31
function loadCockpitGlove(T) {
  if (cockpitGloveAsset) return cockpitGloveAsset;
  const data = root.COCKPIT_GLOVE_GLB, info = root.COCKPIT_GLOVE_INFO;
  if (!data || !info || !T.GLTFLoader) return null;
  cockpitGloveAsset = new Promise(resolve => {
    try {
      const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
      new T.GLTFLoader().parse(bytes.buffer, '', gltf => {
        let mesh = null;
        gltf.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
        resolve(mesh ? { geometry: mesh.geometry, map: mesh.material.map, normalMap: mesh.material.normalMap, info } : null);
      }, () => resolve(null));
    } catch (error) { resolve(null); }
  });
  return cockpitGloveAsset;
}

const TRIPO_GLOVE_RIGHT_SIDE = -1; // the side whose glove is unmirrored: the Tripo right-hand model reads correctly from the driver's view on the -1 rail (the +1 rail takes scale.x = -1)
function createDriver(T, group, spin, stockDashboard, suitMaterial, gloveShades = [0x161a1e, 0x20232a], risingElbowDegrees = 0, sleeveShade, gloveStyle, sleeveStyle, armsMode, tripoGlove = true) {
  const gripFrameOf = glove.gripFrame;
  // armsMode 'gloves': no sleeves; the gloves stay seated on their grips at every steering angle (built once, then they just turn with the wheel).
  const glovesOnly = armsMode === 'gloves';
  const seatedHands = new Map();
  const sleeveMaterial = suitMaterial.clone();
  if (sleeveShade !== undefined) sleeveMaterial.color.setHex(sleeveShade).convertSRGBToLinear();
  // Optional per-team race-kit look; every branch below is skipped when the style objects are absent (other teams unchanged).
  let panelRatio = null;
  if (sleeveStyle) {
    if (sleeveStyle.roughness !== undefined) sleeveMaterial.roughness = sleeveStyle.roughness;
    if (sleeveStyle.panel !== undefined) {
      const base = sleeveMaterial.color, panel = new T.Color(sleeveStyle.panel).convertSRGBToLinear();
      panelRatio = [panel.r / base.r, panel.g / base.g, panel.b / base.b];
      sleeveMaterial.vertexColors = true;
    }
  }
  const gloveMaterials = gloveShades.map(shade =>
    new T.MeshStandardMaterial({ color: new T.Color(shade).convertSRGBToLinear(), roughness: .92,
      envMapIntensity: .22 }));
  let cuffMaterials = null;
  if (gloveStyle) {
    const make = (hex, roughness) => new T.MeshStandardMaterial({ color: new T.Color(hex).convertSRGBToLinear(), roughness, envMapIntensity: .22 });
    gloveMaterials[0].color.setHex(gloveStyle.back).convertSRGBToLinear();
    gloveMaterials[1].color.setHex(gloveStyle.grip).convertSRGBToLinear();
    gloveMaterials[1].roughness = gloveStyle.gripRoughness;
    cuffMaterials = [make(gloveStyle.red, gloveStyle.cuffRoughness), make(gloveStyle.yellow, gloveStyle.cuffRoughness)];
  }
  const frameOffset = new T.Vector3();
  const arms = [-1, 1].map(side => {
    const label = side < 0 ? 'left' : 'right';
    if (glovesOnly) {
      const glove = new T.Group();
      glove.name = 'MCL40_glove_' + label;
      spin.add(glove);
      return { side, sleeve: null, glove };
    }
    const geometry = new T.BufferGeometry();
    const stride = fit.ringSegments + 1;
    const positions = new T.Float32BufferAttribute(new Float32Array(fit.rings * stride * 3), 3)
      .setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position', positions);
    const indices = [], uv = [];
    for (let j = 0; j < fit.rings; j++) for (let i = 0; i < stride; i++) {
      uv.push(i / fit.ringSegments, j / (fit.rings - 1));
      if (j + 1 === fit.rings || i + 1 === stride) continue;
      const a = j * stride + i;
      indices.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
    }
    geometry.setIndex(indices);
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    if (panelRatio) geometry.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(fit.rings * stride * 3).fill(1), 3).setUsage(T.DynamicDrawUsage));
    const sleeve = new T.Mesh(geometry, sleeveMaterial);
    sleeve.name = 'MCL40_sleeve_' + label;
    group.add(sleeve);
    const glove = new T.Group();
    glove.name = 'MCL40_glove_' + label;
    spin.add(glove);
    return { side, sleeve, glove };
  });
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 266;
  const ctx = canvas.getContext('2d');
  const dashboard = new T.CanvasTexture(canvas);
  dashboard.encoding = T.sRGBEncoding;
  dashboard.flipY = false;
  dashboard.anisotropy = 4;
  let dashboardVersion = -1;
  function refreshDisplay() {
    if (dashboardVersion === stockDashboard.version) return;
    dashboardVersion = stockDashboard.version;
    ctx.fillStyle = '#050708';
    ctx.fillRect(0, 0, 512, 266);
    ctx.drawImage(stockDashboard.image, 64, 5);
    ctx.fillStyle = '#549b49';
    ctx.fillRect(61, 1, 368, 4);
    ctx.fillStyle = '#85d3b4';
    ctx.fillRect(461, 34, 7, 195);
    dashboard.needsUpdate = true;
  }
  function updatePose(angle) {
    const frame = wheelFrame(T, angle).scale(spin.scale);
    for (const { side, sleeve, glove } of arms) {
      let hand;
      if (glovesOnly) {
        // Locked on the grip at every angle: the pose is constant in wheel space, so only the first call builds geometry.
        hand = seatedHands.get(side);
        if (!hand) seatedHands.set(side, hand = first.handAt(T, 0, side));
        else hand = { ...hand, parts: [] };
      } else hand = handAt(T, angle, side);
      const wrist = hand.wrist.clone().applyMatrix4(frame);
      const cuff = hand.cuff.clone().applyMatrix4(frame);
      if (!glovesOnly) writeSleeve(T, sleeve.geometry, fitHandRoute(T, angle, side, wrist, cuff, null, frameOffset, risingElbowDegrees));
      if (panelRatio && !glovesOnly) {
        // Lighter panel on the upward-facing side of the forearm (soft edge), from the freshly computed normals.
        const normal = sleeve.geometry.attributes.normal, color = sleeve.geometry.attributes.color;
        for (let v = 0; v < color.count; v++) {
          const t = clamp((normal.getY(v) - .8) / .08, 0, 1), mask = t * t * (3 - 2 * t);
          color.setXYZ(v, 1 + (panelRatio[0] - 1) * mask, 1 + (panelRatio[1] - 1) * mask, 1 + (panelRatio[2] - 1) * mask);
        }
        color.needsUpdate = true;
      }
      glove.userData.seat = hand.seat;
      glove.userData.transfer = hand.transfer;
      glove.userData.cuff = cuff.toArray();
      for (const [i, part] of hand.parts.entries()) {
        const existing = glove.children[i];
        if (!existing) {
          for (const attribute of [part.geometry.index, part.geometry.attributes.position, part.geometry.attributes.normal]) {
            attribute.setUsage(T.DynamicDrawUsage);
          }
          let material = gloveMaterials[part.name === 'palm' ? 0 : 1];
          const bodyIndexCount = part.geometry.index.count;
          if (glovesOnly && part.name === 'wrist-and-cuff') part.geometry = capTubeEnd(T, part.geometry, 17, 16);
          if (cuffMaterials && part.name === 'wrist-and-cuff') {
            // Same triangles, split along the tube length: navy glove body, red band, thin yellow stripe, red end band.
            const perSegment = bodyIndexCount / 17;
            // Gloves only: the open end faces the driver, so keep it navy (thin red band and yellow stripe mid-cuff, navy cap).
            (glovesOnly ? [[0, 12, 0], [12, 2, 1], [14, 1, 2], [15, 2, 0]] : [[0, 11, 0], [11, 4, 1], [15, 1, 2], [16, 1, 1]])
              .forEach(([from, count, slot]) => part.geometry.addGroup(from * perSegment, count * perSegment, slot));
            if (glovesOnly) part.geometry.addGroup(bodyIndexCount, part.geometry.index.count - bodyIndexCount, 0);
            material = [gloveMaterials[0], ...cuffMaterials];
          }
          const mesh = new T.Mesh(part.geometry, material);
          mesh.name = part.name;
          mesh.frustumCulled = false;
          glove.add(mesh);
          continue;
        }
        for (const key of ['position', 'normal']) {
          const attribute = existing.geometry.attributes[key];
          attribute.array.set(part.geometry.attributes[key].array);
          attribute.needsUpdate = true;
        }
        existing.geometry.index.array.set(part.geometry.index.array);
        existing.geometry.index.needsUpdate = true;
        part.geometry.dispose();
      }
    }
  }
  // Swap the procedural gloves for the Tripo glove once it has parsed (the procedural gloves stay if the asset is missing).
  let tripoMaterial = null, disposed = false;
  const tripoPromise = glovesOnly && tripoGlove ? loadCockpitGlove(T) : null;
  if (tripoPromise) tripoPromise.then(asset => {
    if (!asset || disposed) return;
    const { info } = asset;
    // Sized to the hand, not the bar: matching the bar to the grip made the hand look oversized, so the fingers close a little tighter than the grip.
    const scale = .8 * (rails.gripRadius + .0008) / info.barRadius;
    tripoMaterial = new T.MeshStandardMaterial({ map: asset.map, normalMap: asset.normalMap, roughness: .9, envMapIntensity: .22,
      color: new T.Color(gloveStyle ? gloveStyle.back : gloveShades[0]).convertSRGBToLinear().multiplyScalar(1.7) }); // the grey detail texture averages about 0.5, so lift the team tint to keep its apparent shade
    for (const { side, glove: group } of arms) {
      const hand = seatedHands.get(side);
      if (!hand || !hand.seat) continue;
      // The Tripo glove holds the middle of each side grip, lower than the procedural seat; keep the wrist direction from the seat.
      const frame = gripFrameOf(T, hand.seat.rail), seat = frame.section(hand.seat.station), section = frame.section(TRIPO_GLOVE_STATION);
      const y = section.axial.clone().normalize();
      const toCuff = hand.wrist.clone().sub(seat.c);
      const z = toCuff.addScaledVector(y, -toCuff.dot(y)).normalize();
      const x = new T.Vector3().crossVectors(y, z);
      const mesh = new T.Mesh(asset.geometry, tripoMaterial);
      mesh.name = 'tripo-glove';
      mesh.frustumCulled = false;
      mesh.position.copy(section.c);
      mesh.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
      mesh.scale.set(side === TRIPO_GLOVE_RIGHT_SIDE ? scale : -scale, scale, scale);
      for (const part of group.children.slice()) { group.remove(part); part.geometry.dispose(); }
      group.add(mesh);
      group.userData.model = 'tripo';
    }
  });
  function dispose() {
    disposed = true;
    tripoMaterial?.dispose();
    dashboard.dispose();
    for (const { sleeve, glove } of arms) {
      if (sleeve) { sleeve.removeFromParent(); sleeve.geometry.dispose(); }
      glove.removeFromParent();
      for (const part of glove.children) if (part.name !== 'tripo-glove') part.geometry.dispose();
    }
    sleeveMaterial.dispose();
    gloveMaterials.forEach(material => material.dispose());
    cuffMaterials?.forEach(material => material.dispose());
  }
  refreshDisplay();
  updatePose(0);
  return { dashboard, refreshDisplay, updatePose, dispose };
}
return { createDriver };
})();


// ---------------- Tracks: three fictional, three real layouts ----------------
// Control points of a closed centripetal Catmull-Rom, clockwise, in metres. Every layout shares the same start straight
// (z = 0, x from -500 to 450, entered through [-640,45],[-600,-5] so it comes out straight) so the pit building, grandstands and gantry fit; keep other track 120 m clear of it and
// keep unrelated sections at least 80 m apart (test/sim-test.js checks the straight and that facing barriers never meet).
// The real layouts are flat copies of the centre lines in the TUM racetrack database (LGPL-3.0, from OpenStreetMap), made by
// tools/import-track.js: start line at [-500,0] heading +x like the rest, but with their own, shorter start straights.
const TRACKS = [
  { id: 'kestrel', name: 'Kestrel Valley Circuit', note: 'Flowing mid-speed layout', world: 'alpine',
    pts: [[-500,0],[0,0],[450,0],[570,40],[605,160],[585,320],[650,450],[780,500],[860,620],[810,760],[650,825],[450,805],[100,820],[-180,830],[-320,800],[-355,690],[-350,570],[-318,500],[-388,430],[-360,360],[-400,250],[-560,130],[-640,45],[-600,-5]] },
  { id: 'virel', name: 'Virel Park Autodrome', note: 'Power circuit: long straights, big stops', world: 'park', city: { kind: 'skyline', x: 2100, z: -700, r: 520 },
    pts: [[-500,0],[0,0],[450,0],[720,10],[850,90],[870,230],[800,330],[560,380],[470,440],[480,530],[560,580],[800,620],[870,720],[820,830],[680,870],[200,850],[-150,830],[-250,770],[-230,690],[-310,630],[-480,640],[-620,570],[-690,420],[-660,250],[-680,130],[-640,45],[-600,-5]] },
  { id: 'callow', name: 'Callow Heath', note: 'Tight and technical: hairpins and esses', world: 'heath',
    pts: [[-500,0],[0,0],[450,0],[540,30],[560,110],[500,170],[380,180],[330,250],[400,330],[520,340],[600,420],[580,540],[480,600],[330,580],[250,480],[160,440],[80,500],[90,620],[0,700],[-140,690],[-220,600],[-200,480],[-280,400],[-420,420],[-520,360],[-560,240],[-600,130],[-640,45],[-600,-5]] },
  // the circuit lies in a walled royal park with the town against its southern edge (south is -x here) and the Alps to the north
  { id: 'monza', name: 'Autodromo Nazionale Monza', short: 'Monza', note: 'Real layout, 5.79 km: flat out between three chicanes', world: 'park', peaks: { at: 0, arc: 1.5 }, city: { kind: 'town', x: -1900, z: 420, r: 640 },
    pts: [[-500,0],[-385,0.2],[-270.1,0.6],[-155.2,1],[-40.2,0.6],[74.7,-0.5],[189.7,-1.9],[304.6,-3.1],[379.6,-3.9],[394.5,-4.1],[404.5,-4.2],[419.2,-3.5],[430.2,2.3],[434.2,14.7],[438.2,27.9],[448.6,35.2],[462.3,34.5],[481.2,28.2],[556.5,1.5],[635.5,-9.5],[740.4,-11.5],[809.8,-5.1],[871.1,16.1],[926.4,49.8],[991.5,118.5],[1035.8,202],[1066.7,312.5],[1086.7,425.7],[1106.6,538.9],[1117.1,613],[1119.1,627.9],[1120.6,637.8],[1122.3,647.8],[1126.4,661.7],[1135.3,671.6],[1149,676.7],[1162.5,681.6],[1171.6,691.5],[1176.4,705.3],[1206.3,784.7],[1253.4,889.5],[1275.6,939.8],[1285,962.9],[1290.9,987],[1288.8,1011.5],[1281.3,1029.7],[1269.2,1045.5],[1253.4,1057.2],[1230.1,1065.3],[1151.7,1081],[1043.7,1101.7],[1024.1,1105.4],[1009.3,1108.1],[994.5,1109.3],[980.4,1106.4],[968.2,1098.7],[955.6,1083.4],[910,1017.7],[844.5,923.3],[779,828.8],[704.5,741.6],[620.6,663],[536.9,584.2],[453.1,505.5],[369.3,426.8],[300.2,361.8],[285.6,348.1],[274.5,338],[262.5,329.6],[248.8,325.9],[234.1,327.2],[199.7,333.3],[165.1,331.5],[132.7,319],[116.6,307.5],[105.8,297.1],[95.1,286.6],[82.9,279.1],[68.7,275.9],[38.6,274.1],[-76.2,271.4],[-191.2,269.5],[-306.1,269.1],[-421.1,268.7],[-536,268.1],[-651,267.6],[-765.9,267.2],[-850.9,266.9],[-875.9,266.5],[-900.6,264.4],[-923.7,255.7],[-942.9,240.2],[-957.1,219.9],[-964.9,196.5],[-964.8,171.9],[-955,138.5],[-928.2,96.7],[-886.3,61.5],[-827.3,35.1],[-734,18.1],[-619.7,5.9],[-505,0]] },
  // a wartime airfield in open Northamptonshire farmland; the village is a kilometre to the north (north is +x, -z here)
  { id: 'silverstone', name: 'Silverstone Circuit', short: 'Silverstone', note: 'Real layout, 5.89 km: fast sweepers all lap', world: 'farmland', city: { kind: 'village', x: 1180, z: -820, r: 230 },
    pts: [[-500,0],[-390,0],[-280,-0.1],[-240,-0.3],[-220,-0.4],[-200.3,1.2],[-182.6,9.2],[-163.6,25.2],[-139.5,56.9],[-98.6,119.7],[-70.7,161],[-45.5,185.1],[-15.1,202],[42.3,219.1],[134.7,241.2],[154.2,245.8],[168.7,249.5],[182.4,255],[192.9,264.3],[196.9,277.5],[193.9,291.3],[186.5,304.1],[160.3,340.8],[151.6,352.9],[143.2,365.3],[136.7,378.5],[136.2,391.8],[144.5,401.4],[158.3,405.4],[173,405.3],[197.2,399.6],[266.3,371],[283.5,360.7],[295.8,352.3],[307.2,342.6],[315.9,330.9],[320.8,317.1],[324.8,287.4],[334.1,177.8],[343.2,68.2],[352.5,-41.4],[361.7,-151],[370.2,-260.7],[373,-295.6],[374.2,-320.5],[370.3,-344.9],[362.1,-362.9],[353.6,-375.1],[342.9,-385.3],[330,-392.3],[315.7,-394.6],[301.4,-392],[283.7,-383.2],[258.3,-367.3],[241,-357.2],[222.7,-349.6],[203.3,-347.4],[188.8,-350.3],[175.7,-356.8],[165.2,-366.9],[158.4,-379.8],[155.6,-399.1],[159.6,-418.2],[169.8,-435],[185.1,-447.2],[203.6,-454.1],[247.6,-463.1],[311.4,-475.9],[360.8,-482],[410.5,-477],[440,-471.4],[467.7,-461],[508.2,-432.1],[567.7,-371.4],[646.2,-287.4],[720.4,-206.1],[763.5,-157.5],[786.5,-131.1],[802.7,-100.5],[811,-71.8],[813.3,-47],[809.3,-22.7],[798,-0.6],[754.5,60.4],[678.8,146.9],[597.1,220.5],[528,278.1],[491.1,311.7],[463.5,353.1],[453.7,376],[445.9,394.3],[434,410],[417.8,421.1],[389.7,431.5],[342.2,446.8],[314.6,458.4],[289.8,475],[271.3,498.1],[260.4,525.9],[254,550],[243.6,572.4],[226.5,590.2],[204.5,600.9],[179.9,603.7],[150.6,598.2],[104.1,580.3],[76.1,570],[46.7,565.9],[12,569.8],[-101.6,587.7],[-210.2,605.2],[-318.9,622.3],[-427.6,639.5],[-541,658],[-655.6,666.9],[-695.6,669.2],[-720.5,669.2],[-744.8,664.4],[-766.6,652.8],[-784.8,635.9],[-798.2,615.1],[-804.3,591.2],[-802.4,561.6],[-791.5,533.9],[-752.2,447.6],[-726.3,335.8],[-710.4,252.3],[-707,237.7],[-704.7,227.9],[-701.9,213.3],[-702.6,199.4],[-710.4,188.1],[-723.1,181.4],[-737.5,177.7],[-751.5,173.1],[-763.6,165.1],[-771.4,153.2],[-773.5,139],[-770.8,119.3],[-753,67.5],[-734.9,37.6],[-725.7,25.8],[-715.5,14.9],[-703.6,6.2],[-689.8,1.5],[-670,0.1],[-565,0]] },
  // desert at Sakhir; Manama's towers are to the north-east (really 25 km off, brought in to where the haze still shows them)
  { id: 'bahrain', name: 'Bahrain International Circuit', short: 'Bahrain', note: 'Real layout, 5.41 km: long straights into hairpins', world: 'desert', city: { kind: 'skyline', x: 1250, z: 2150, r: 480 },
    pts: [[-500,0],[-390,0],[-280,-0.1],[-170,-0.1],[-60,-0.1],[50.1,-0.2],[160.1,-0.9],[185.1,-1.1],[195.1,-1.2],[205.1,-1.3],[219.8,-0.7],[231.5,4.5],[234.1,15.8],[227.5,27.9],[214.4,43],[204.5,54.2],[194.5,65.4],[185.7,77.3],[181.8,90.7],[184.1,104.9],[192.5,128.4],[204.7,161.2],[213.9,189.6],[215.1,219.3],[206.7,278.7],[190.4,387.5],[174.1,496.3],[157.7,605.1],[142.9,704],[140.6,718.8],[138.4,733.6],[135.4,748.1],[128.7,760],[116.3,765.8],[101.7,766.7],[87.1,764.7],[74.4,758.3],[63.8,748.1],[20.4,699.7],[-42.3,635.3],[-77.6,607.6],[-109,592.3],[-123,586.9],[-136.6,581],[-148.4,572.5],[-157.1,560.8],[-163.3,542.2],[-164.3,517.4],[-162.6,492.5],[-161.6,467.6],[-167,443.7],[-180.4,423],[-203.1,403.8],[-292.5,339.5],[-312.7,324.9],[-320.9,319.1],[-332.9,310.1],[-342.5,299.7],[-345.7,286.5],[-342.2,273],[-332.5,264.1],[-318.5,261.5],[-298.7,262.8],[-184.4,275.9],[-75.1,288.4],[-40.3,291.9],[-10.6,290.6],[13.3,283.6],[34.2,270.6],[47.9,256.3],[57.1,244.4],[64.7,231.9],[65.7,219.6],[56.5,211.5],[42.3,208.4],[-2.5,204.4],[-117.1,196.5],[-227.2,196.5],[-337.2,196.5],[-447.2,196.8],[-557.2,197.1],[-592.2,197.2],[-607.1,197.2],[-622.1,197.7],[-635.9,201.1],[-645.4,210.7],[-650.8,224.3],[-654.3,248.8],[-649.9,288.3],[-637.8,321],[-617.2,348.8],[-589.3,369.7],[-543.5,389.2],[-510.3,400.3],[-482.7,411.8],[-459.1,430],[-439.2,452.3],[-424.9,478.3],[-418.6,507.4],[-421.5,547],[-436.3,589.3],[-455.9,635.3],[-463.7,653.7],[-473,671.2],[-490.2,688.7],[-502.6,697.1],[-515.5,704.5],[-529.4,709.5],[-543.8,710],[-557.2,705],[-568.7,695.8],[-584.3,676.4],[-614.7,624.7],[-672.5,531.1],[-730.3,437.5],[-788.3,344],[-846.1,250.5],[-904.4,157.2],[-940.2,97],[-947.7,84],[-955.2,71],[-961.4,57.9],[-961.2,44.5],[-952.9,33.9],[-940.1,26.6],[-917.5,16.1],[-894.5,6.5],[-865,2.8],[-755,1],[-645,0],[-535,0]] },
];
for (const t of TRACKS) { t.halfW = 6.5; t.kerbW = 1.2; }
const CIRCUIT = TRACKS[0];
const trackDef = (id) => TRACKS.find(t => t.id === id) || CIRCUIT;

// What surrounds a circuit. ground / mow: the land and the mown verge. relief: how much the land rolls. forest: 0 open … 1 wooded.
// trees: kinds and their shares. bush: scrub along the fences [amount, hue, saturation, lightness]. rocks: boulders.
// fields: a patchwork of crops. peaks: the ring of far mountains [how many, lowest, highest, colour, snow caps]; a circuit's own
// `peaks: { at, arc }` keeps them to one side.
const WORLDS = {
  alpine:   { ground: '#4d6b2c', mow: ['#577a30', '#4a6828'], relief: 1,    forest: 0.6,  trees: { conifer: 1 }, bush: [0.5, 0.27, 0.45, 0.1], peaks: [30, 160, 420, 0x5f7350, true] },
  park:     { ground: '#486a2a', mow: ['#56792f', '#496727'], relief: 0.22, forest: 0.86, trees: { broadleaf: 0.88, conifer: 0.12 }, bush: [0.7, 0.28, 0.5, 0.1], peaks: [22, 380, 760, 0x66758a, true] },
  farmland: { ground: '#5e8236', mow: ['#638a38', '#58792f'], relief: 0.16, forest: 0.2,  trees: { broadleaf: 1 }, bush: [1, 0.26, 0.5, 0.1], fields: true },
  heath:    { ground: '#66773a', mow: ['#6c7f3c', '#5e6f33'], relief: 0.55, forest: 0.3,  trees: { conifer: 0.55, broadleaf: 0.45 }, bush: [1.6, 0.16, 0.65, 0.17], peaks: [18, 60, 150, 0x6c7a4a, false] },
  desert:   { ground: '#c9ae79', mow: ['#cfb580', '#c4a871'], relief: 0.32, forest: 0.07, trees: { palm: 1 }, bush: [0.9, 0.15, 0.35, 0.2], rocks: 420, peaks: [14, 50, 130, 0xb39a70, false] },
};
const RUNOFF = [21, 56]; // barrier distance from the centre line: along the straights, and on the outside of corners
function buildTrack(def = CIRCUIT) {
  const c = new THREE.CatmullRomCurve3(def.pts.map(p => new THREE.Vector3(p[0], 0, p[1])), true, 'centripetal');
  c.arcLengthDivisions = 4000; // the default 200 left the '2 m' samples up to 40% unevenly spaced, which skewed distances
  const L = c.getLength(), N = Math.round(L / 2), ds = L / N;
  const sp = c.getSpacedPoints(N);
  const px = new Float32Array(N), pz = new Float32Array(N), tx = new Float32Array(N), tz = new Float32Array(N);
  for (let i = 0; i < N; i++) { px[i] = sp[i].x; pz[i] = sp[i].z; }
  for (let i = 0; i < N; i++) {
    const a = (i + 1) % N, b = (i - 1 + N) % N, dx = px[a] - px[b], dz = pz[a] - pz[b], l = Math.hypot(dx, dz);
    tx[i] = dx / l; tz[i] = dz / l;
  }
  // signed curvature (+: turns toward +n, n = (-tz, tx) = driver's right)
  let k = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = (i - 3 + N) % N, b = (i + 3) % N;
    const cr = tx[a] * tz[b] - tz[a] * tx[b];
    k[i] = Math.asin(clamp(cr, -1, 1)) / (6 * ds);
  }
  const smooth = (arr, w) => { const o = new Float32Array(N); for (let i = 0; i < N; i++) { let s = 0; for (let j = -w; j <= w; j++) s += arr[(i + j + N) % N]; o[i] = s / (2 * w + 1); } return o; };
  k = smooth(k, 6);
  const corner = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (Math.abs(k[i]) > 1 / 280) for (let j = -10; j <= 10; j++) corner[(i + j + N) % N] = 1;
  // runoff: a grass verge along the straights, and on the outside of corners a deep trap before the barrier
  let wallP = new Float32Array(N), wallM = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const big = Math.abs(k[i]) > 1 / 250;
    wallP[i] = big && k[i] < 0 ? RUNOFF[1] : RUNOFF[0];   // outside of a left-hander is +n
    wallM[i] = big && k[i] > 0 ? RUNOFF[1] : RUNOFF[0];
  }
  wallP = smooth(wallP, 30); wallM = smooth(wallM, 30);
  // where another part of the circuit runs alongside, the two share the ground between them: each barrier stops 4 m short of halfway
  for (let i = 0; i < N; i++) for (let j = i + 16; j < N; j++) {
    if (N - j + i < 16) break;
    const dx = px[j] - px[i], dz = pz[j] - pz[i], d2 = dx * dx + dz * dz; if (d2 > 4 * RUNOFF[1] * RUNOFF[1]) continue;
    const cap = Math.max(Math.sqrt(d2) / 2 - 4, 9), sI = dz * tx[i] - dx * tz[i], sJ = dx * tz[j] - dz * tx[j]; // which side of each the other lies on
    // only when the other really is abeam (more to the side than ahead or behind), not just further round the same bend
    if (Math.abs(sI) > Math.abs(dx * tx[i] + dz * tz[i])) { if (sI > 0) wallP[i] = Math.min(wallP[i], cap); else wallM[i] = Math.min(wallM[i], cap); }
    if (Math.abs(sJ) > Math.abs(dx * tx[j] + dz * tz[j])) { if (sJ > 0) wallP[j] = Math.min(wallP[j], cap); else wallM[j] = Math.min(wallM[j], cap); }
  }
  // traps: 1 gravel on the outside of quick corners, 2 sand at the slow ones (hairpins and chicanes)
  const gravP = new Uint8Array(N), gravM = new Uint8Array(N);
  let slow = new Float32Array(N); for (let i = 0; i < N; i++) slow[i] = Math.abs(k[i]) > 1 / 45 ? 1 : 0;
  slow = smooth(slow, 40);
  for (let i = 0; i < N; i++) {
    const kind = slow[i] > 0.12 ? 2 : 1;
    gravP[i] = wallP[i] > RUNOFF[0] + 9 ? kind : 0; gravM[i] = wallM[i] > RUNOFF[0] + 9 ? kind : 0;
    // never let an offset curve fold over itself on the inside of a tight corner
    const r = 1 / Math.max(Math.abs(k[i]), 1e-6);
    if (k[i] > 0) wallP[i] = Math.min(wallP[i], 0.8 * r); else wallM[i] = Math.min(wallM[i], 0.8 * r);
  }
  // those limits leave steps in the barrier line: round them off, only ever moving the barrier inwards
  for (const w of [wallP, wallM]) for (let n = 0; n < 4; n++) { const sm = smooth(w, 5); for (let i = 0; i < N; i++) w[i] = Math.min(w[i], sm[i]); }
  if (def.id === 'monza') {
    // shortcut: photo-matched corridor widths on the existing flat centreline; replace with surveyed cross-sections when available.
    const widths = [[0,8.8,11],[450,9,11],[700,13,14],[900,24,60],[1030,45,30],[1200,18,16],
      [1800,13,17],[2070,50,55],[2220,40,24],[2440,18,45],[2580,13,50],[2710,15,24],
      [2860,13,50],[3000,12,18],[3350,11,12],[3650,13,16],[3880,50,55],[4080,23,50],
      [4260,16,21],[4800,14,16],[5100,22,60],[5300,14,60],[5490,12,35],[L-80,8.8,11],[L,8.8,11]];
    for (let i = 0, j = 0; i < N; i++) {
      const s = i * ds;
      while (j < widths.length - 2 && s > widths[j + 1][0]) j++;
      const a = widths[j], b = widths[j + 1], f = (s - a[0]) / (b[0] - a[0]);
      wallP[i] = Math.min(wallP[i], lerp(a[1], b[1], f)); wallM[i] = Math.min(wallM[i], lerp(a[2], b[2], f));
      // Monza's chicanes have gravel and paved escape lanes, rather than desert sand traps.
      if (gravP[i]) gravP[i] = 1; if (gravM[i]) gravM[i] = 1;
      if ((s>2440 && s<2660) || (s>2760 && s<3020) || (s>5030 && s<5530)) gravM[i] = wallM[i]>def.halfW+10 ? 1 : 0;
    }
  }
  // DRS zones: the two longest straights (from 60 m after corner exit to 80 m before next corner)
  const runs = [];
  for (let i = 0; i < N; i++) {
    if (corner[i] || !corner[(i - 1 + N) % N]) continue;
    let j = i; while (!corner[j % N] && j - i < N) j++;
    runs.push([i, j - i]);
  }
  runs.sort((a, b) => b[1] - a[1]);
  const drs = runs.slice(0, 2).filter(r => r[1] > 150).map(([i, n]) => [((i + 30) % N) * ds, ((i + n - 40) % N) * ds]);
  // turns: stretches of real cornering (tighter than 150 m radius), split where the direction changes
  let turns = 0;
  for (let i = 0, was = 0; i < N; i++) { const now = Math.abs(k[i]) > 1 / 150 ? Math.sign(k[i]) : 0; if (now && now !== was) turns++; was = now; }
  const tr = { id: def.id, name: def.name, world: def.world, city: def.city, peaks: def.peaks, turns, N, L, ds, px, pz, tx, tz, k, corner, wallP, wallM, gravP, gravM, halfW: def.halfW, kerbW: def.kerbW, drs, sectors: [L / 3, 2 * L / 3] };
  tr.rubber = new Float32Array(N).fill(RUBBER0);
  tr.locate = (x, z, hint) => locate(tr, x, z, hint);
  tr.line = racingLine(tr);
  speedProfile(tr, DEFAULT_SETUP);
  return tr;
}

// Racing line: the least-bent path inside the track limits (minimum curvature: outside-apex-outside). Each point moves to
// where the bend through its four neighbours is smallest; coarse strides first so whole corners open up, then finer ones.
const LINE_STRIDES = [24, 12, 6, 3, 1], LINE_ITERS = 160;
function racingLine(tr) {
  const { N, px, pz, tx, tz } = tr, lim = tr.halfW - 1.1;
  const off = new Float32Array(N), x = new Float32Array(N), z = new Float32Array(N);
  const upd = (i) => { x[i] = px[i] - tz[i] * off[i]; z[i] = pz[i] + tx[i] * off[i]; };
  for (let i = 0; i < N; i++) upd(i);
  for (const k of LINE_STRIDES) for (let it = 0; it < LINE_ITERS; it++) {
    for (let i = 0; i < N; i++) {
      const a = (i - k + N) % N, b = (i + k) % N, a2 = (i - 2 * k + 2 * N) % N, b2 = (i + 2 * k) % N;
      const mx = (4 * (x[a] + x[b]) - x[a2] - x[b2]) / 6 - px[i], mz = (4 * (z[a] + z[b]) - z[a2] - z[b2]) / 6 - pz[i];
      const t = -mx * tz[i] + mz * tx[i];
      off[i] = clamp(off[i] + 0.6 * (t - off[i]), -lim, lim); upd(i);
    }
  }
  const ds = new Float32Array(N), k = new Float32Array(N);
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; ds[i] = Math.hypot(x[j] - x[i], z[j] - z[i]); }
  for (let i = 0; i < N; i++) {
    const a = (i - 3 + N) % N, b = (i + 3) % N;
    const ax = x[i] - x[a], az = z[i] - z[a], bx = x[b] - x[i], bz = z[b] - z[i];
    const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
    k[i] = Math.asin(clamp((ax * bz - az * bx) / (la * lb), -1, 1)) / ((la + lb) / 2);
  }
  // where the line runs along a track limit it copies every wobble of the edge; a car cannot follow 2 m features anyway
  const ks = k.slice(); for (let i = 0; i < N; i++) k[i] = (ks[(i - 2 + N) % N] + ks[(i - 1 + N) % N] + ks[i] + ks[(i + 1) % N] + ks[(i + 2) % N]) / 5;
  return { off, x, z, ds, k, v: new Float32Array(N), vb: new Float32Array(N) };
}

const compoundK = (set) => (COMPOUNDS[set.compound] || COMPOUNDS.soft).mu / COMPOUNDS.soft.mu;
function aeroCoeffs(set, drs) {
  const fw = set.frontWing, rw = set.rearWing;
  return { clF: 1.80 + 0.11 * fw, clR: (2.20 + 0.13 * rw) * (drs ? 0.72 : 1), cdA: 1.02 + 0.018 * fw + 0.032 * rw - (drs ? 0.21 : 0) };
}
// Calibration, all in one place.
//  lat, brk: how much of the tyres the speed profile (racing line colours, autopilot, AI) asks for. The car itself holds about
//            1.75 laterally at low speed; lk loads the profile's tyre the way the outside wheels are loaded in a corner.
//  look:     autopilot look-ahead, seconds of travel.    kw, vmax: power and top speed the profile assumes on the straights.
//  heat, fheat: tyre heating per watt of sliding, and the front tyres' share (they are smaller, and have no drive to warm them).
//  ls: tyre load sensitivity.    pow: engine torque scale (1.2 puts engine + ERS at about 720 kW, a current F1 car).
const TUNE = { lat: 1.65, brk: 1.5, lk: 1.5, look: 0.3, kw: 690, vmax: 100, heat: 0.14, fheat: 1.3, ls: 0.075, pow: 1.2 };
const loadSens = (Fz) => clamp(1 - TUNE.ls * (Fz / 4500 - 1), 0.75, 1.1); // tyres grip a little less per newton as they are loaded up
// Peak deceleration the car can hold at speed v (grip incl. downforce, plus drag), with a little margin. `used` is the share
// of the grip already spent on cornering; drag is not tyre grip, so it always counts in full. The trade is linear, which is
// gentler than the tyres' friction circle: braking hard at full cornering load unloads the rear tyres and spins the car.
function brakeDecel(set, v, used = 0) {
  const a = aeroCoeffs(set, false);
  const m = carMass(set);
  return TUNE.brk * compoundK(set) * (G + 0.5 * RHO * (a.clF + a.clR) * v * v / m) * (1 - used) + 0.5 * RHO * a.cdA * v * v / m;
}
// Fastest speed at every point of the racing line: corner limit, then an acceleration pass and a braking pass.
function speedProfile(tr, set) {
  const L = tr.line, N = tr.N, m = carMass(set), a = aeroCoeffs(set, false);
  const mu = TUNE.lat * compoundK(set), kD = 0.5 * RHO * (a.clF + a.clR) / m, kDrag = 0.5 * RHO * a.cdA / m;
  const v = L.v, vb = L.vb;
  const aLat = (u) => mu * (G + kD * u * u) * loadSens(TUNE.lk * m * (G + kD * u * u) / 4); // cornering limit at speed u
  const used = (i, u) => Math.min(1, u * u * Math.abs(L.k[i]) / aLat(u)); // share of the grip the corner takes at speed u
  for (let i = 0; i < N; i++) {
    let u = Math.sqrt(mu * G / Math.max(Math.abs(L.k[i]) - mu * kD, 1e-5));
    for (let n = 0; n < 4 && u < 200; n++) u = Math.sqrt(aLat(u) / Math.max(Math.abs(L.k[i]), 1e-5)); // settle on the load-sensitive limit
    vb[i] = Math.min(115, u); v[i] = Math.min(TUNE.vmax, vb[i]);
  }
  for (let n = 1; n < 2 * N; n++) {
    const i = n % N, p = (n - 1) % N, vp = Math.max(v[p], 3);
    const u = used(p, vp), acc = Math.min(mu * (0.54 * G + 0.55 * kD * vp * vp) * Math.sqrt(1 - u * u), TUNE.kw * 1000 / (m * vp)) - kDrag * vp * vp;
    v[i] = Math.min(v[i], Math.sqrt(vp * vp + 2 * Math.max(acc, 0) * L.ds[p]));
  }
  for (let n = 2 * N - 1; n >= 0; n--) {
    const i = n % N, q = (n + 1) % N, vq = v[q];
    v[i] = Math.min(v[i], Math.sqrt(vq * vq + 2 * brakeDecel(set, vq, used(q, vq)) * L.ds[i]));
    const wq = vb[q]; vb[i] = Math.min(vb[i], Math.sqrt(wq * wq + 2 * brakeDecel(set, wq, used(q, wq)) * L.ds[i]));
  }
}

function locate(tr, x, z, hint) {
  const { N, px, pz } = tr;
  let best = 1e18, bi = 0;
  const scan = (i) => { const dx = x - px[i], dz = z - pz[i], d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } };
  if (hint >= 0) for (let j = -40; j <= 40; j++) scan((hint + j + N) % N);
  if (hint < 0 || best > 900) for (let i = 0; i < N; i++) scan(i);
  const dx = x - tr.px[bi], dz = z - tr.pz[bi];
  const along = dx * tr.tx[bi] + dz * tr.tz[bi];
  const d = -dx * tr.tz[bi] + dz * tr.tx[bi];
  let s = bi * tr.ds + along; s = ((s % tr.L) + tr.L) % tr.L;
  return { i: bi, d, s };
}

const RUBBER0 = 0.4; // how rubbered-in the line is when a session starts (0 green … 1 fully rubbered)
const SURF = {
  asphalt: { mu: 1.0, drag: 0.012 },
  kerb:    { mu: 0.92, drag: 0.016 },
  // Off the road. dragV: the faster a wheel ploughs through a loose surface the harder it is held back, so a trap stops a
  // car arriving at speed but lets one crawl out again. bump: how much the wheel loads jump about.
  grass:   { mu: 0.55, drag: 0.06, dragV: 0,     bump: 0.12 },
  gravel:  { mu: 0.50, drag: 0.13, dragV: 0.012, bump: 0.2 },
  sand:    { mu: 0.44, drag: 0.16, dragV: 0.007, bump: 0.1 },
};
const LOOSE = { grass: 1, gravel: 1, sand: 1 };
function surfaceAt(tr, i, d) {
  const ad = Math.abs(d), plus = d > 0;
  if (ad <= tr.halfW) return 'asphalt';
  if (tr.corner[i] && ad <= tr.halfW + tr.kerbW) return 'kerb';
  const trap = plus ? tr.gravP[i] : tr.gravM[i];
  if (trap && ad > tr.halfW + 3) return trap === 2 ? 'sand' : 'gravel';
  return 'grass';
}

// The same world-anchored surface ripple drives wheel loads and steering texture.
function surfaceRipple(sim, wheel) {
  const name = sim.surf[wheel];
  if (name === 'kerb') return 0.22 * Math.sin(sim.s * TAU / 1.5 + wheel);
  if (LOOSE[name]) return SURF[name].bump * Math.sin(sim.x * 1.9 + wheel * 2.1) * Math.sin(sim.z * 2.3 + wheel);
  if (name !== 'asphalt') return 0;
  const cf = Math.cos(sim.psi), sf = Math.sin(sim.psi);
  const x = sim.x + cf * XW[wheel] - sf * YW[wheel], z = sim.z + sf * XW[wheel] + cf * YW[wheel];
  const patch = 0.7 + 0.3 * Math.sin(x * 0.025 + z * 0.017);
  return 0.018 * patch * (0.65 * Math.sin(x * 2.7 + z * 0.31) + 0.35 * Math.sin(x * 9.1 - z * 4.7));
}

// ---------------- Car ----------------
const CAR = {
  m: 850, Iz: 1150, wb: 3.6, b: 0.46 * 3.6, a: 0.54 * 3.6, h: 0.3, tw: 1.6, R: 0.36,
  ratios: [24.24, 16.15, 12.12, 9.98, 8.28, 6.92, 5.85, 4.92],
  idle: 4000, limiter: 12800, maxLock: 0.32, brakeMax: 46000,
  ersPower: 120000, ersOvertake: 60000, ersCap: 4e6,
};
const BASE_FUEL = 10, FUEL_FLOW = 100 / 3600; // kg in CAR.m; kg/s burned at full throttle
const carMass = (set) => CAR.m - BASE_FUEL + (set.fuel === undefined ? BASE_FUEL : set.fuel);
const TQ_RPM = [0, 4000, 6000, 8000, 10000, 11000, 12000, 12500, 13000];
const TQ_NM  = [200, 260, 380, 470, 520, 515, 480, 440, 300];
function engineTorque(rpm) {
  for (let i = 1; i < TQ_RPM.length; i++) if (rpm <= TQ_RPM[i]) return lerp(TQ_NM[i - 1], TQ_NM[i], (rpm - TQ_RPM[i - 1]) / (TQ_RPM[i] - TQ_RPM[i - 1]));
  return 300;
}
const COMPOUNDS = {
  soft:   { mu: 1.80, opt: 95,  win: 70, wear: 3.0e-8, label: 'SOFT' },
  medium: { mu: 1.72, opt: 100, win: 80, wear: 1.9e-8, label: 'MEDIUM' },
  hard:   { mu: 1.65, opt: 105, win: 92, wear: 1.2e-8, label: 'HARD' },
  wet:    { mu: 1.36, opt: 62,  win: 62, wear: 2.4e-8, label: 'WET' }, // grooved: the only tyre that works on a wet track
};
const DEFAULT_SETUP = { compound: 'soft', frontWing: 6, rearWing: 6, brakeBias: 57, tc: true, abs: true, autoGear: true, ambient: 26, fuel: BASE_FUEL, engineEra: 'v6' };
const REAR_GRIP = 1.12; // rear grip margin over the fronts. At 1.0 the car is neutral at the limit, so any lift, brake or throttle mid-corner spun it; with the margin it pushes wide instead.
const XW = [CAR.a, CAR.a, -CAR.b, -CAR.b], YW = [CAR.tw / 2, -CAR.tw / 2, CAR.tw / 2, -CAR.tw / 2];

// Lap recorder: one sample per REC_DS metres of lap distance. Drives the live delta, the ghost car and the telemetry screen.
const REC_DS = 4, REC_KEYS = ['t', 'x', 'z', 'psi', 'v', 'thr', 'brk'];
function newRec(track) {
  const n = Math.floor(track.L / REC_DS) + 1, r = { n };
  for (const k of REC_KEYS) r[k] = new Float32Array(n);
  r.t.fill(-1);
  return r;
}
// Where a recorded lap was `lapT` seconds after crossing the line (loops, so a ghost keeps lapping). Writes x, z, psi into out.
function ghostPose(rec, lapT, out) {
  const n = rec.n, T = rec.lapTime, t = ((lapT % T) + T) % T;
  let lo = 0, hi = n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (rec.t[m] <= t) lo = m; else hi = m - 1; }
  const b = (lo + 1) % n, t0 = rec.t[lo], t1 = b ? rec.t[b] : T + rec.t[0]; // sample 0 is taken a step after the line, not on it
  const f = t1 > t0 ? clamp((t - t0) / (t1 - t0), 0, 1) : 0;
  let dp = (rec.psi[b] - rec.psi[lo]) % TAU; if (dp > Math.PI) dp -= TAU; else if (dp < -Math.PI) dp += TAU;
  out.x = lerp(rec.x[lo], rec.x[b], f); out.z = lerp(rec.z[lo], rec.z[b], f); out.psi = rec.psi[lo] + dp * f; out.v = lerp(rec.v[lo], rec.v[b], f);
  return out;
}

// Carbon-carbon disc friction against temperature (°C): barely bites cold, works from about 400, fades past 1000.
const brakeMu = (T) => { const x = clamp((T - 20) / 430, 0, 1); return 0.5 + 0.5 * x * x * (3 - 2 * x) - 0.4 * clamp((T - 1000) / 400, 0, 1); };
const ABS_LOSS = 0.88; // share of the threshold-braking force ABS holds when it intervenes

function pacejka(alpha) { const x = 16 * alpha; return Math.sin(1.6 * Math.atan(x)); }

class Sim {
  constructor(track, setup) { this.track = track; this.setup = Object.assign({}, DEFAULT_SETUP, setup); this.resetSession(); }
  resetSession() {
    this.placeAt(this.track.L - 16, -2.5); // grid slot behind the gantry
    const blanket = 80;
    this.tyreT = [blanket, blanket, blanket, blanket]; this.wear = [0, 0, 0, 0];
    this.brakeT = [350, 350, 350, 350]; this.fuel = this.setup.fuel;
    this.ers = CAR.ersCap; this.t = 0; this.lap = 0; this.lapStart = 0; this.lastLap = null; this.bestLap = null;
    this.sectorTimes = [null, null, null]; this.bestSectors = [null, null, null]; this.lastSectors = [null, null, null];
    this.invalid = false; this.rec = newRec(this.track); this.bestRec = null; this.lastRec = null; this.refRec = null;
    this.message = ''; this.messageT = 0; this.lapsDone = [];
  }
  placeAt(s, d) {
    const tr = this.track, i = Math.round(s / tr.ds) % tr.N;
    this.x = tr.px[i] - tr.tz[i] * d; this.z = tr.pz[i] + tr.tx[i] * d; this.psi = Math.atan2(tr.tz[i], tr.tx[i]);
    this.vx = 0; this.vz = 0; this.r = 0; this.gear = 1; this.rpm = CAR.idle; this.shiftT = 0;
    this.thr = 0; this.brk = 0; this.steer = 0; this.aligningTorque = 0; this.roadFeedback = 0; this.roadFilter = 0; this.alpha = [0, 0, 0, 0]; this.ax = 0; this.ay = 0; this.engPhase = 0; this.engineFeedback = 0;
    this.idx = i; this.s = s; this.d = d; this.drsOpen = false; this.overtake = false;
    this.lock = [0, 0, 0, 0]; this.spin = [0, 0, 0, 0]; this.surf = ['asphalt', 'asphalt', 'asphalt', 'asphalt'];
    this.tcActive = false; this.absActive = false; this.slipMax = 0; this.revT = 0; this.impact = 0; this.speed = 0; this.Fz = [0, 0, 0, 0]; this.tow = 0; this.gripK = 1;
  }
  flash(msg, t = 3) { this.message = msg; this.messageT = t; }
  inDrsZone() { const s = this.s; return this.track.drs.some(([a, b]) => a < b ? s > a && s < b : s > a || s < b); }
  shift(dir) {
    if (this.shiftT > 0) return;
    if (dir > 0 && this.gear >= 1 && this.gear < 8) { this.gear++; this.shiftT = 0.045; this.shifted = 1; }
    else if (dir > 0 && this.gear <= 0) { this.gear = 1; this.shiftT = 0.1; }
    else if (dir < 0 && this.gear > 1) {
      const nr = this.rpm * CAR.ratios[this.gear - 2] / CAR.ratios[this.gear - 1];
      if (nr < 13300) { this.gear--; this.shiftT = 0.06; this.shifted = -1; }
    }
  }
  step(dt, inp) {
    const c = CAR, set = this.setup, tr = this.track, cmp = COMPOUNDS[set.compound] || COMPOUNDS.soft;
    const cf = Math.cos(this.psi), sf = Math.sin(this.psi);
    let vx = this.vx * cf + this.vz * sf, vy = -this.vx * sf + this.vz * cf;
    const v = Math.hypot(this.vx, this.vz);
    this.speed = v;

    // --- inputs (keyboard is digital: ramp it; pads come in analogue) ---
    const rate = inp.analog ? 30 : 7;
    this.thr += clamp(inp.throttle - this.thr, -rate * dt * 1.6, rate * dt);
    this.brk += clamp(inp.brake - this.brk, -rate * dt * 2, rate * dt * 1.4);
    const sRate = inp.analog ? 12 : (Math.sign(inp.steer) !== Math.sign(this.steer) || inp.steer === 0 ? 5 : 2.6);
    this.steer = inp.wheel ? clamp(inp.steer, -1, 1) : this.steer + clamp(inp.steer - this.steer, -sRate * dt, sRate * dt);
    // A key is all or nothing, so a full press asks for the lock that just saturates the front tyres at this speed: the
    // angle of the tightest arc the grip allows, plus the slip the tyres need to get there. A pad's stick is scaled by speed.
    const aero0 = aeroCoeffs(set, false), kDf = 0.5 * RHO * (aero0.clF + aero0.clR) / c.m;
    const lock = inp.wheel ? c.maxLock : inp.analog ? c.maxLock * Math.max(1 / (1 + v * v / 4900), 0.08) : Math.min(c.maxLock, c.wb * 1.75 * (G / Math.max(v * v, 1) + kDf) + 0.02);
    const delta = this.steer * lock;
    this.roadAngle = delta;
    let thr = this.thr, brk = this.brk;

    // reverse: hold brake at standstill
    if (this.gear !== -1 && v < 0.8 && brk > 0.6 && thr < 0.05) { this.revT += dt; if (this.revT > 0.6) { this.gear = -1; this.revT = 0; } } else this.revT = 0;
    if (this.gear === -1) { if (thr > 0.1 && v < 1) this.gear = 1; else { const t = thr; thr = brk; brk = t; } }

    // --- gearbox ---
    if (this.shiftT > 0) this.shiftT -= dt;
    const gi = Math.max(this.gear, 1) - 1;
    const wheelRpm = Math.abs(vx) / c.R * 60 / TAU;
    let rpm = wheelRpm * c.ratios[gi];
    if (this.gear >= 1 && rpm < 5500) rpm = Math.max(rpm, c.idle + thr * 6500); // clutch slip at launch
    if (this.gear === -1) rpm = c.idle + thr * 3000;
    this.rpm = lerp(this.rpm, rpm, Math.min(1, dt * 30));
    // engine shake for the wheel: a sub-harmonic of the firing rate (8-27 Hz) that a frame-rate FFB update can carry, harder with revs and load
    this.engPhase = (this.engPhase + dt * this.rpm / 480) % 1;
    this.engineFeedback = this.fuel > 0 ? Math.sin(TAU * this.engPhase) * (0.4 + 0.6 * thr) * (0.5 + 0.5 * clamp(this.rpm / c.limiter, 0, 1)) : 0;
    if (set.autoGear && this.gear >= 1 && this.shiftT <= 0) {
      if (this.rpm > 12150 && this.gear < 8) this.shift(1);
      else if (this.gear > 1 && wheelRpm * c.ratios[gi] < 7600) this.shift(-1);
    }

    // --- aero ---
    const { clF, clR, cdA } = aeroCoeffs(set, this.drsOpen);
    const q = 0.5 * RHO * v * v;
    let offFloor = 0; for (let w = 0; w < 4; w++) if (LOOSE[this.surf[w]]) offFloor++;
    const floorK = 1 - offFloor * 0.05;
    // slipstream: a car in another's wake has less drag, and less downforce (most of it off the front wing)
    const tow = this.tow;
    const dfF = q * clF * floorK * (1 - 0.14 * tow), dfR = q * clR * floorK * (1 - 0.07 * tow), drag = q * cdA * (1 - 0.3 * tow);

    // --- loads ---
    const Fz = this.Fz; let roadInput = 0;
    const m = c.m - BASE_FUEL + this.fuel;
    const lonT = m * this.ax * c.h / c.wb, latT = m * this.ay * c.h / c.tw;
    for (let w = 0; w < 4; w++) {
      const front = w < 2;
      let f = m * G * (front ? c.b : c.a) / c.wb / 2 + (front ? dfF : dfR) / 2 + (front ? -lonT : lonT) / 2;
      f += (YW[w] > 0 ? -1 : 1) * latT * (front ? 0.5 : 0.5);
      f = Math.max(f, 0);
      const ripple = f * surfaceRipple(this, w);
      if (front) roadInput += (w === 0 ? 1 : -1) * ripple;
      Fz[w] = Math.max(f + ripple, 0);
    }
    // Two adjustable poles; the default retains the original 12 Hz road filter.
    const smoothMs=Number.isFinite(this.roadSmoothing)?clamp(this.roadSmoothing,0,50):1000/(TAU*12);
    const roadTarget = clamp(roadInput / 300, -1.5, 1.5) * Math.min(v / 6, 1), roadBlend = smoothMs>0?1-Math.exp(-dt*1000/smoothMs):1;
    this.roadFilter += (roadTarget - this.roadFilter) * roadBlend;
    this.roadFeedback += (this.roadFilter - this.roadFeedback) * roadBlend;

    // --- engine/ERS drive force ---
    let drive = 0;
    this.tcActive = false; this.absActive = false;
    if (this.gear >= 1) {
      let T = engineTorque(this.rpm) * TUNE.pow * thr;
      if (this.rpm > c.limiter || this.fuel <= 0) T = 0;
      if (this.inRace) this.fuel = Math.max(0, this.fuel - FUEL_FLOW * thr * (this.rpm / 12000) * dt); // time trial runs at a fixed load
      if (thr < 0.05) T = -(25 + this.rpm * 0.0035) * (1 - brk * 0.5);
      drive = T * c.ratios[gi] * 0.92 / c.R;
      if (this.shiftT > 0) drive *= 0.55;
      if (thr > 0.85 && this.ers > 0 && v > 8 && this.gear >= 2) {
        const P = c.ersPower + (this.overtake ? c.ersOvertake : 0);
        drive += Math.min(P / v, 9000); this.ers = Math.max(0, this.ers - P * dt);
      }
    } else if (this.gear === -1) drive = -thr * 5000;
    if (brk > 0 && v > 5) this.ers = Math.min(c.ersCap, this.ers + c.ersPower * brk * dt);
    if (this.ers <= 0) this.overtake = false;

    // --- tyres ---
    this.aligningTorque = 0;
    let Fx = 0, Fy = 0, Mz = 0, heatAll = 0, slipMax = 0, gripK = 1;
    const loc = tr.locate(this.x, this.z, this.idx);
    const ti = loc.i, ntx = -tr.tz[ti], ntz = tr.tx[ti];
    const bias = set.brakeBias / 100, Fb = brk * c.brakeMax;
    // track evolution: rubber on the racing line adds grip, the marbles thrown off it cost grip
    const rub = tr.rubber[ti], offLine = Math.abs(loc.d - tr.line.off[ti]);
    const rubK = set.wet ? 1 : offLine < 1.6 ? 1 + 0.035 * (rub - RUBBER0) : offLine > 2.6 ? 1 - 0.03 * rub : 1;
    if (ti !== this.rubI && offLine < 1.6 && v > 20 && !set.wet) tr.rubber[ti] = Math.min(1, rub + 0.012);
    this.rubI = ti;
    const vsign = vx / (Math.abs(vx) + 0.4);
    for (let w = 0; w < 4; w++) {
      const front = w < 2;
      const owx = cf * XW[w] - sf * YW[w], owz = sf * XW[w] + cf * YW[w];
      const dw = loc.d + owx * ntx + owz * ntz;
      const sname = surfaceAt(tr, ti, dw); this.surf[w] = sname;
      const surf = SURF[sname];
      const T = this.tyreT[w];
      const tempF = clamp(1 - ((T - cmp.opt) / cmp.win) ** 2, 0.7, 1);
      const loadS = loadSens(Fz[w]);
      gripK = Math.min(gripK, (T > cmp.opt ? tempF : 1) * (1 - 0.2 * this.wear[w])); // overheated or worn (cold tyres warm up by being pushed)
      // rain: slicks aquaplane, and paint and kerbs turn to ice for everyone
      const wetK = set.wet ? (cmp === COMPOUNDS.wet ? 1 : 0.5) * (sname === 'kerb' ? 0.72 : 1) : 1;
      const Fmax = cmp.mu * tempF * (1 - 0.2 * this.wear[w]) * surf.mu * wetK * (sname === 'asphalt' ? rubK : 1) * loadS * Fz[w] * (front ? 1 : REAR_GRIP);

      // wheel-frame velocities
      const vxw = vx - this.r * YW[w], vyw = vy + this.r * XW[w];
      const st = front ? delta : 0, cs = Math.cos(st), sn = Math.sin(st);
      const lx = vxw * cs + vyw * sn, ly = -vxw * sn + vyw * cs;
      const aRaw = Math.atan2(ly, Math.max(Math.abs(lx), 3));
      this.alpha[w] += (aRaw - this.alpha[w]) * Math.min(1, (Math.abs(lx) + 2) * dt / 0.35);

      // longitudinal demand
      const bT = this.brakeT[w], bEff = brakeMu(bT);
      const fbw = (front ? Fb * bias : Fb * (1 - bias)) / 2 * bEff;
      let fxd = -vsign * fbw;
      if (!front) fxd += drive / 2;
      const braking = brk > 0.02 || (!front && drive < 0);
      let fx = fxd, latK = 1, ratio = Fmax > 1 ? Math.abs(fxd) / Fmax : 0;
      this.lock[w] = 0; this.spin[w] = 0;
      // assists keep the tyre inside its friction circle with cornering taking priority (that is what makes them stabilising)
      const assist = braking ? set.abs : set.tc;
      const usage = Math.min(1, Math.abs(pacejka(this.alpha[w])));
      const pastPeak = Math.abs(this.alpha[w]) > 0.085;
      let cap = assist && Math.abs(vx) > 2 ? (pastPeak && !braking ? 0.05 : Math.max(0.3, Math.sqrt(1 - usage * usage)) * 0.97) : 1;
      if (ratio > cap) {
        // ABS cycles the pressure around lock-up, so it gives away grip: a driver holding the pedal just under the
        // threshold stops shorter than one standing on it. (TC stays exact: it trims torque, it does not pulse.)
        if (assist && Math.abs(vx) > 2) { if (braking) cap *= ABS_LOSS; fx = Math.sign(fxd) * Fmax * cap; ratio = cap; latK = Math.sqrt(1 - cap * cap); if (braking) this.absActive = true; else this.tcActive = true; }
        else if (braking && Math.abs(vx) > 2) { fx = Math.sign(fxd) * Fmax * 0.78; latK = 0.12; this.lock[w] = 1; this.wear[w] += dt * 0.004; }
        else if (!braking && Math.abs(vx) > 0.5) { fx = Math.sign(fxd) * Fmax * 0.8; latK = 0.22; this.spin[w] = 1; }
        else { fx = Math.sign(fxd) * Fmax; latK = 0; }
      } else latK = Math.sqrt(1 - ratio * ratio);
      fx -= Math.sign(vx) * Math.min(Math.abs(vx), 1) * Math.min(surf.drag + (surf.dragV || 0) * Math.abs(vx), 0.6) * Fz[w];
      const fy = -pacejka(this.alpha[w]) * Fmax * latK;
      // Approximate pneumatic trail falls with slip, so understeer lightens the wheel.
      if (front) this.aligningTorque -= fy * 0.055 * Math.exp(-((this.alpha[w] / 0.16) ** 2)) * Math.min(1, v / 3);
      slipMax = Math.max(slipMax, Math.abs(this.alpha[w]) / 0.09, this.lock[w] * 1.5, this.spin[w] * 1.5);

      const cx = fx * cs - fy * sn, cy = fx * sn + fy * cs;
      Fx += cx; Fy += cy; Mz += XW[w] * cy - YW[w] * cx;

      // thermals & wear
      const bPow = brk > 0.02 ? Math.min(fbw, Math.abs(fx)) * Math.abs(vx) : 0; // W into the disc
      this.brakeT[w] += (bPow / 2000 - (bT - set.ambient) * (0.010 + 0.0003 * v)) * dt; // ~1.1 kg carbon disc, airflow cooling
      const slipPow = Math.abs(fy * ly) + Math.abs(fx) * Math.abs(vx) * (this.lock[w] || this.spin[w] ? 0.25 : 0.03);
      heatAll += slipPow;
      this.tyreT[w] += (TUNE.heat * (front ? TUNE.fheat : 1) * slipPow - (set.wet ? 9 : 6) * (T - set.ambient) * (1 + v / 25)) / 2500 * dt; // standing water cools the tread
      this.wear[w] = Math.min(1, this.wear[w] + slipPow * dt * cmp.wear);
    }
    this.slipMax = slipMax; this.gripK = gripK;

    // aero drag
    if (v > 0.1) { Fx -= drag * vx / v; Fy -= drag * vy / v; }

    // integrate (world frame)
    const wx = Fx * cf - Fy * sf, wz = Fx * sf + Fy * cf;
    this.vx += wx / m * dt; this.vz += wz / m * dt;
    this.r += Mz / c.Iz * dt;
    this.psi += this.r * dt;
    this.ax += (Fx / m - this.ax) * Math.min(1, dt * 15);
    this.ay += (Fy / m - this.ay) * Math.min(1, dt * 15);
    // standstill clamp so brakes/drag don't push the car backwards
    const nv = Math.hypot(this.vx, this.vz);
    if (nv < 0.5 && thr < 0.05 && this.gear !== -1 && (brk > 0.05 || nv < 0.15)) { this.vx = 0; this.vz = 0; this.r *= 0.8; }
    this.x += this.vx * dt; this.z += this.vz * dt;

    // --- barriers ---
    const l2 = tr.locate(this.x, this.z, ti);
    this.idx = l2.i; this.d = l2.d;
    const lim = l2.d > 0 ? tr.wallP[l2.i] - 1.1 : -(tr.wallM[l2.i] - 1.1);
    if (Math.abs(l2.d) > Math.abs(lim)) {
      const nx = -tr.tz[l2.i] * Math.sign(l2.d), nz = tr.tx[l2.i] * Math.sign(l2.d);
      const vn = this.vx * nx + this.vz * nz;
      const pen = Math.abs(l2.d) - Math.abs(lim);
      this.x -= nx * pen; this.z -= nz * pen;
      if (vn > 0) {
        this.vx -= 1.25 * vn * nx; this.vz -= 1.25 * vn * nz;
        this.vx *= 0.8; this.vz *= 0.8; this.r *= 0.3;
        this.impact = Math.max(this.impact, vn);
        if (vn > 6) this.flash('IMPACT  ' + Math.round(vn * 3.6) + ' km/h');
      }
    }

    // --- DRS ---
    if (this.drsOpen && (brk > 0.08 || !this.inDrsZone())) this.drsOpen = false;

    // --- timing ---
    this.t += dt;
    const prevS = this.s; this.s = l2.s;
    const L = tr.L, lapT = this.t - this.lapStart;
    if (Math.abs(l2.d) - 0.8 > tr.halfW && !this.invalid && v > 5) { this.invalid = true; this.flash('TRACK LIMITS · LAP DELETED'); }
    const R = this.rec, rb = Math.min(R.n - 1, Math.floor(this.s / REC_DS));
    if (R.t[rb] < 0 && this.s - prevS < 50 && this.s - prevS > -1) {
      R.t[rb] = lapT; R.x[rb] = this.x; R.z[rb] = this.z; R.psi[rb] = this.psi; R.v[rb] = v; R.thr[rb] = this.thr; R.brk[rb] = this.brk;
    }
    for (let k = 0; k < 2; k++) {
      const b = tr.sectors[k];
      if (prevS < b && this.s >= b && this.s - prevS < 50 && this.sectorTimes[k] === null && (k === 0 || this.sectorTimes[0] !== null))
        this.sectorTimes[k] = k === 0 ? lapT : lapT - this.sectorTimes[0];
    }
    if (prevS > L - 60 && this.s < 60) this.completeLap(lapT);
    else if (prevS < 60 && this.s > L - 60) { this.invalid = true; }
    if (this.messageT > 0) this.messageT -= dt;
  }
  completeLap(lapT) {
    if (this.lap === 0) { // standing start reaches the line: the flying lap begins
      this.lap = 1; this.lapStart = this.t; this.invalid = false; this.sectorTimes = [null, null, null]; this.rec = newRec(this.track);
      this.flash(this.inRace ? 'LAP 1' : 'FLYING LAP', 2); return;
    }
    const st = this.sectorTimes;
    if (st[0] !== null && st[1] !== null) st[2] = lapT - st[0] - st[1];
    const valid = !this.invalid && st[0] !== null && st[1] !== null;
    this.lastLap = lapT; this.lastSectors = st.slice(); this.lastValid = valid;
    this.lapsDone.push({ lap: this.lap, time: lapT, valid, sectors: st.slice() });
    // close the recording: bins skipped by a recover-to-track copy their predecessor so every lap is a complete trace
    const rec = this.rec; rec.lapTime = lapT; rec.valid = valid; rec.lap = this.lap; rec.sectors = st.slice();
    if (rec.t[0] < 0) { rec.t[0] = 0; rec.x[0] = this.x; rec.z[0] = this.z; rec.psi[0] = this.psi; rec.v[0] = this.speed; }
    for (let i = 1; i < rec.n; i++) if (rec.t[i] < 0) for (const k of REC_KEYS) rec[k][i] = rec[k][i - 1];
    this.lastRec = rec; this.refRec = this.bestRec; this.rec = newRec(this.track);
    if (valid) {
      for (let k = 0; k < 3; k++) if (this.bestSectors[k] === null || st[k] < this.bestSectors[k]) this.bestSectors[k] = st[k];
      if (this.bestLap === null || lapT < this.bestLap) { this.bestLap = lapT; this.bestRec = rec; this.flash('PERSONAL BEST  ' + fmtTime(lapT), 4); }
      else this.flash('LAP ' + this.lap + '  ' + fmtTime(lapT), 3);
    } else this.flash('LAP ' + this.lap + '  ' + fmtTime(lapT) + '  · INVALID', 3);
    this.lap++; this.lapStart = this.t; this.invalid = false;
    this.sectorTimes = [null, null, null];
  }
  delta() {
    if (!this.bestRec || this.lap < 1) return null;
    const b = Math.min(this.rec.n - 1, Math.floor(this.s / REC_DS));
    return this.rec.t[b] >= 0 ? this.rec.t[b] - this.bestRec.t[b] : null;
  }
}

// On-track gap to the player: ds wraps to +-L/2 (positive = ahead); lapDiff +1 = a lap up on the player. Speed floor keeps the gap finite when slow.
function relGap(L, sCar, sMe, progCar, progMe, speed) {
  const ds = ((sCar - sMe) % L + 1.5 * L) % L - 0.5 * L;
  return { rel: ds / Math.max(speed, 30), lapDiff: Math.round((progCar - progMe - ds) / L) };
}
function fmtTime(t) {
  if (t === null || t === undefined) return '--:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3);
}

// ---------------- Autopilot (used by tests and the menu attract loop) ----------------
function autopilot(sim, look = 8, pace = 1, off = 0, vCap = 1e9) {
  const tr = sim.track, L = tr.line, v = sim.speed;
  const j = (sim.idx + Math.round((look + v * TUNE.look) / tr.ds)) % tr.N;
  const o = clamp(L.off[j] + off, -(tr.halfW - 1.1), tr.halfW - 1.1) - L.off[j]; // offset from the racing line, kept on the road
  const dx = L.x[j] - tr.tz[j] * o - sim.x, dz = L.z[j] + tr.tx[j] * o - sim.z;
  const cf = Math.cos(sim.psi), sf = Math.sin(sim.psi);
  const lx = dx * cf + dz * sf, ly = -dx * sf + dz * cf;
  let steerAngle = Math.atan(2 * ly / (lx * lx + ly * ly) * CAR.wb);
  const af = Math.abs(sim.alpha[0]); if (af > 0.085) steerAngle *= 0.085 / af; // stay under the front tyre's peak slip
  // drive to the tyres: cold, cooked or worn rubber means lower corner speeds and earlier braking
  // In corners follow the full profile (it limits how hard the car accelerates out). On straights only the braking
  // limit applies, so a car carrying extra speed from a tow or DRS keeps its foot in until it has to brake.
  const i3 = (sim.idx + 3) % tr.N, straight = clamp(1 - Math.abs(L.k[i3]) * 150, 0, 1);
  const target = Math.min(L.vb[i3], L.v[i3] + 40 * straight) * pace * Math.min(1, Math.sqrt(sim.gripK / 0.92));
  if (target > vCap) return { analog: true, steer: clamp(steerAngle / (CAR.maxLock * Math.max(1 / (1 + v * v / 4900), 0.08)), -1, 1), throttle: v < vCap - 0.5 ? 1 : 0, brake: v > vCap + 0.5 ? clamp((v - vCap) / 4, 0.15, 1) : 0 };
  const sens = 1 / (1 + v * v / 4900);
  return {
    analog: true,
    steer: clamp(steerAngle / (CAR.maxLock * Math.max(sens, 0.08)), -1, 1),
    throttle: v < target - 0.5 ? 1 : 0,
    brake: v > target + 0.5 ? clamp((v - target) / 4, 0.15, 1) : 0,
  };
}

// Teams: id, name, UI/cockpit body colour and accent. Real teams load distinct reference-led exterior models;
// 'apex' retains the original navy/orange car. Every team's physics is the same.
const TEAMS = [
  ['apex', 'Apex GP', 0x1b2a6b, 0xff6a14], ['mclaren', 'McLaren', 0xff8000, 0x17181b], ['ferrari', 'Ferrari', 0xd40000, 0xf4f4f0],
  ['redbull', 'Red Bull', 0x15224f, 0xe8112d], ['mercedes', 'Mercedes', 0xb9bfc4, 0x00d7b6], ['aston', 'Aston Martin', 0x00594f, 0xcedc00],
  ['alpine', 'Alpine', 0x0a62d8, 0xff87bc], ['williams', 'Williams', 0x0b2f8f, 0x64c4ff], ['racingbulls', 'Racing Bulls', 0xf2f4fa, 0x1e41ff],
  ['haas', 'Haas', 0xf0f0f0, 0xe6002b], ['audi', 'Audi', 0x9a9da1, 0xe00a1e], ['cadillac', 'Cadillac', 0x18181b, 0xf2f2f2],
];
const teamDef = (id) => TEAMS.find(t => t[0] === id) || TEAMS[0];
// Presentation palettes for the shared cockpit, not measured team cockpit or race-suit specifications.
// Ferrari alone has a separate reference-led POV trial in the asset catalog.
const COCKPIT_STYLES = {
  apex: [0x101823, 0x14171d], mclaren: [0x5e2809, 0x17191c], ferrari: [0x961b13, 0x961b13],
  redbull: [0x10162e, 0x151923], mercedes: [0x101d1c, 0x131b1b], aston: [0x082c26, 0x101e1a],
  alpine: [0x102b4b, 0x151a24], williams: [0x0c1c43, 0x121827], racingbulls: [0x18254b, 0x171a24],
  haas: [0x242429, 0x1a1b20], audi: [0x25262a, 0x1b1c20], cadillac: [0x151519, 0x18191d],
};
// a team's colour for timing screens: the body colour, or the accent when the body is too dark to read on a dark panel
const teamColor = (id) => { const [, , body, acc] = teamDef(id), lum = (c) => 0.3 * (c >> 16) + 0.59 * (c >> 8 & 255) + 0.11 * (c & 255); return '#' + (lum(body) > 70 ? body : lum(acc) > 70 ? acc : 0x8f9bb3).toString(16).padStart(6, '0'); };

// ---------------- Race: the player plus AI cars on one track ----------------
const DRIVERS = [ // fictional grid: code, name, livery hue shift (degrees) for the renderer
  ['VOS', 'M. Voss', 140], ['KAI', 'T. Kaine', 285], ['RYD', 'A. Ryder', 60], ['TAN', 'S. Tanaro', 200], ['MIL', 'J. Milano', 330],
];
const SKILL = { rookie: [0.8, 0.84], pro: [0.9, 1], elite: [0.975, 1] }; // [corner pace, throttle cap] ≈ 1:13 / 1:06 / 1:03 laps of Kestrel
function wrapGap(tr, a, b) { let g = a - b; if (g > tr.L / 2) g -= tr.L; else if (g < -tr.L / 2) g += tr.L; return g; }

class Race {
  // playerSim is reused (and reset onto the grid); AI cars get their own Sim on the same track
  constructor(track, playerSim, opts = {}) {
    this.track = track; this.laps = opts.laps || 3; this.t = 0; this.over = false; this.finishers = 0;
    const [base, power] = SKILL[opts.skill] || SKILL.pro, n = Math.min(opts.opponents === undefined ? 5 : opts.opponents, DRIVERS.length);
    const rnd = opts.rnd || Math.random;
    const mine = teamDef(opts.team)[0], others = TEAMS.filter(t => t[0] !== 'apex' && t[0] !== mine); // the AI cars take the other teams
    this.cars = [];
    for (let k = 0; k < n; k++) {
      const [code, name, hue] = DRIVERS[k];
      // quickest AI at the front; each has its own pace and reaction time
      this.cars.push({ code, name, hue, team: others[k % others.length][0], ai: true, sim: new Sim(track, Object.assign({}, playerSim.setup, { tc: true, abs: true, autoGear: true })), pace: base * (1 - 0.012 * k) * (0.995 + rnd() * 0.01), power, react: 0.18 + rnd() * 0.25, off: 0 });
    }
    this.player = { code: 'YOU', name: 'You', hue: 0, team: mine, ai: false, sim: playerSim, off: 0, pace: 0.9, power: 1 }; // pace is for its cool-down lap
    this.cars.push(this.player); // the player starts last
    track.rubber.fill(RUBBER0);
    this.cars.forEach((c, k) => {
      c.sim.setup.fuel = 2 + 1.6 * this.laps; /* ~1.45 kg a lap at full pace, plus a margin */ c.sim.resetSession(); c.sim.inRace = true; c.sim.placeAt(track.L - 16 - 9 * k, k % 2 ? 2.6 : -2.6);
      c.finished = false; c.finishT = null; c.curPace = c.pace; c.pos = k + 1; c.progress = 0; c.gap = 0;
    });
    speedProfile(track, playerSim.setup); // braking points for the race fuel load
    this.order = this.cars.slice();
  }
  // AI decision: where to sit relative to the racing line, and how fast the car ahead lets us go
  drive(me) {
    const sim = me.sim, tr = this.track, corner = tr.corner[sim.idx];
    let wantD = null, vCap = 1e9, paceCap = 9;
    for (const o of this.cars) {
      if (o === me) continue;
      const gap = wrapGap(tr, o.sim.s, sim.s), lat = o.sim.d - sim.d, closing = sim.speed - o.sim.speed;
      if (gap <= -8 || gap >= 45 || Math.abs(lat) > 3.4) continue;
      // pass on the side we are already on, else the side with more road
      const side = Math.abs(lat) > 0.5 ? -Math.sign(lat) : o.sim.d > 0 ? -1 : 1;
      // in our path: carry only as much extra speed as the gap lets us shed again
      if (gap > 0 && Math.abs(lat) < 2.2) {
        vCap = Math.min(vCap, o.sim.speed + Math.sqrt(12 * Math.max(gap - 8, 0)) - (gap < 7 ? 2 : 0));
        // both cars brake at the limit, so closing speed cannot be shed in a braking zone: brake where the car ahead brakes
        // (a human ahead is assumed to brake early)
        paceCap = Math.min(paceCap, (o.ai || o.finished ? o.curPace : 0.8) + Math.max(gap - 8, 0) / 100);
      }
      if (gap > 6) { if (!corner && gap < 35 && (closing > 1 || (Math.abs(lat) > 1.5 && closing > -1))) wantD = o.sim.d + side * 3.3; } // quicker on a straight: pull out
      else if (Math.abs(lat) > 1.2) wantD = o.sim.d + side * 3.3; // alongside: hold station next to it, through the corner too
    }
    // the autopilot applies the offset at its look-ahead point, so measure it against the line there
    const j = (sim.idx + Math.round((8 + sim.speed * TUNE.look) / tr.ds)) % tr.N;
    const want = wantD === null ? 0 : clamp(wantD, -(tr.halfW - 1.3), tr.halfW - 1.3) - tr.line.off[j];
    me.off += clamp(want - me.off, -4.5 / 240, 4.5 / 240);
    const pace = me.curPace = Math.min(paceCap, me.pace * (corner ? 1 - 0.03 * Math.min(Math.abs(me.off), 4) : 1) * (me.finished ? 0.75 : 1)); // off-line in a corner means a tighter, slower arc
    const inp = autopilot(sim, 8, pace, me.off, vCap);
    if (inp.throttle && !sim.drsOpen && sim.inDrsZone() && sim.speed > 40) sim.drsOpen = true;
    inp.throttle *= me.power;
    return inp;
  }
  step(dt, playerInput) {
    const cars = this.cars, tr = this.track;
    this.t += dt;
    for (const c of cars) {
      // tow from the nearest car ahead in line: strongest close behind, gone by 60 m or 2 m of lateral offset
      const s = c.sim, cf = Math.cos(s.psi), sf = Math.sin(s.psi); let tow = 0;
      if (s.speed > 25) for (const o of cars) {
        if (o === c) continue;
        const dx = o.sim.x - s.x, dz = o.sim.z - s.z, along = dx * cf + dz * sf, lat = -dx * sf + dz * cf;
        if (along > 3 && along < 60) tow = Math.max(tow, (1 - along / 60) * clamp(1 - Math.abs(lat) / (1.4 + along * 0.02), 0, 1) * clamp(o.sim.speed / 50, 0, 1));
      }
      s.tow = tow;
    }
    for (const c of cars) {
      const hold = c.ai && this.t < c.react;
      const inp = c.ai || c.finished ? (hold ? IDLE : this.drive(c)) : playerInput; // finished cars cruise a cool-down lap
      c.sim.step(dt, inp);
      // an AI car that has been punted into a wall or parked for 2.5 s is put back on the racing line where it stopped
      if (c.ai && !hold && !c.finished) {
        c.stuckT = c.sim.speed < 3 && inp.throttle > 0.5 ? (c.stuckT || 0) + dt : 0; // flooring it and going nowhere
        if (c.stuckT > 2.5) { c.sim.placeAt(c.sim.s, tr.line.off[c.sim.idx]); c.off = 0; c.stuckT = 0; c.recovered = (c.recovered || 0) + 1; }
      }
    }
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) collide(cars[i].sim, cars[j].sim);
    for (const c of cars) {
      const s = c.sim;
      c.progress = (s.lap - 1) * tr.L + s.s;
      if (!c.finished && s.lapsDone.length >= this.laps) { c.finished = true; c.finishT = s.t; c.finishN = ++this.finishers; s.inRace = false; if (!c.ai) this.over = true; } // inRace off: no fuel burn on the cool-down lap
    }
    this.order.sort((a, b) => (a.finished || b.finished) ? (a.finished && b.finished ? a.finishN - b.finishN : a.finished ? -1 : 1) : b.progress - a.progress);
    this.order.forEach((c, k) => { c.pos = k + 1; });
  }
}
const IDLE = { analog: true, steer: 0, throttle: 0, brake: 0 };
// Car-to-car contact: two circles per car (front and rear), pushed apart with a mostly inelastic bounce.
function collide(a, b) {
  const dx0 = b.x - a.x, dz0 = b.z - a.z;
  if (dx0 * dx0 + dz0 * dz0 > 49) return;
  const R = 1.0, O = [1.6, -1.6];
  for (const oa of O) for (const ob of O) {
    const ax = a.x + Math.cos(a.psi) * oa, az = a.z + Math.sin(a.psi) * oa, bx = b.x + Math.cos(b.psi) * ob, bz = b.z + Math.sin(b.psi) * ob;
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
    if (d >= 2 * R || d < 1e-6) continue;
    const nx = dx / d, nz = dz / d, pen = (2 * R - d) / 2;
    a.x -= nx * pen; a.z -= nz * pen; b.x += nx * pen; b.z += nz * pen;
    const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    if (vn < 0) {
      const j = -1.2 * vn / 2;
      a.vx -= j * nx; a.vz -= j * nz; b.vx += j * nx; b.vz += j * nz;
      // the hit lands off-centre, so it also turns each car a little
      a.r -= (Math.cos(a.psi) * nz - Math.sin(a.psi) * nx) * oa * j * 0.06; b.r += (Math.cos(b.psi) * nz - Math.sin(b.psi) * nx) * ob * j * 0.06;
      a.impact = Math.max(a.impact, -vn); b.impact = Math.max(b.impact, -vn);
    }
  }
}

// ---------------- Rendering / game shell (browser only) ----------------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  return t;
}
function noise(ctx, w, h, base, spread, n, size = 1) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const v = (Math.random() - 0.5) * spread;
    ctx.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v)})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, size, size);
  }
}

function ribbon(tr, inner, outer, y, uvLen, include, yTop) {
  // inner/outer: (i)=>lateral offset. yTop: vertical wall from y to yTop at offset inner (outer ignored)
  const pos = [], uv = [], idx = [];
  let vcount = 0, prevOk = false, sAcc = 0;
  for (let ii = 0; ii <= tr.N; ii++) {
    const i = ii % tr.N, ok = include ? include(i) : true;
    sAcc = ii * tr.ds;
    if (!ok) { prevOk = false; continue; }
    const nx = -tr.tz[i], nz = tr.tx[i];
    let a = inner(i), b = yTop !== undefined ? a : outer(i);
    // Both sides of a horizontal ribbon must face up, including negative lateral offsets.
    if (yTop === undefined && a > b) [a,b] = [b,a];
    pos.push(tr.px[i] + nx * a, y, tr.pz[i] + nz * a, tr.px[i] + nx * b, yTop !== undefined ? yTop : y, tr.pz[i] + nz * b);
    uv.push(0, sAcc / uvLen, 1, sAcc / uvLen);
    if (prevOk) { const k = vcount; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    vcount += 2; prevOk = true;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// shortcut: only the V12 upper revs use recordings; other ranges/eras need licensed multi-RPM sources.
const ENGINE_ERAS = [
  { id: 'v6', label: 'V6 turbo hybrid · 2014–present', note: 'Deep exhaust, turbo whistle and electric whine.', cylinders: 6, idle: 3800, redline: 12500, cutoff: 4200, bank: 0.38, intake: 0.18, drive: 2.1, turbo: true, harmonics: [0, 1, 0.62, 0.32, 0.21, 0.12, 0.08, 0.035, 0.025] },
  { id: 'v8', label: 'V8 · 2006–2013', note: 'Hard-edged rasp rising to an 18,000 rpm scream.', cylinders: 8, idle: 4000, redline: 18000, cutoff: 7200, bank: 0.28, intake: 0.26, drive: 2.4, turbo: false, harmonics: [0, 1, 0.5, 0.36, 0.24, 0.18, 0.12, 0.09, 0.05, 0.03] },
  { id: 'v10', label: 'V10 · late 1990s–2005', note: 'Bright, piercing induction howl up to 19,000 rpm.', cylinders: 10, idle: 4000, redline: 19000, cutoff: 9000, bank: 0.18, intake: 0.22, drive: 1.8, turbo: false, harmonics: [0, 1, 0.78, 0.31, 0.26, 0.12, 0.11, 0.045, 0.03] },
  { id: 'v12', label: 'V12 · early 1990s', note: 'Ferrari F93A recorded acceleration; synthesized low revs and coasting.', cylinders: 12, idle: 3500, redline: 15500, cutoff: 7800, bank: 0.32, intake: 0.24, drive: 1.6, turbo: false, harmonics: [0, 1, 0.3, 0.44, 0.16, 0.11, 0.06, 0.04, 0.02] },
];

// Procedural trackside impulse response: sparse early reflections off the grandstands, then a short
// dark noise tail (~0.7 s, -45 dB). Stereo-decorrelated; synthesized so OfflineAudioContext needs no assets.
function tracksideIR(ac) {
  const len = Math.floor(ac.sampleRate * 0.7), buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < 10; i++) { // 10 discrete taps over 8–70 ms, jittered and different per ear
      const at = Math.floor((0.008 + i * 0.006 + Math.random() * 0.004) * ac.sampleRate);
      d[at] += (Math.random() * 2 - 1) * 0.5 * Math.exp(-i / 5);
    }
    let prev = 0;
    for (let i = Math.floor(ac.sampleRate * 0.06); i < len; i++) { // smooth tail, one-pole darkened so it reads as stands, not hiss
      prev = prev * 0.55 + (Math.random() * 2 - 1) * 0.45;
      d[i] += prev * 0.5 * Math.exp(-(i / ac.sampleRate - 0.06) / 0.13);
    }
  }
  return buf;
}

class Audio {
  init(context) {
    const A = window.AudioContext || window.webkitAudioContext; if (!context && !A) return;
    const ac = this.ac = context || new A();
    this.master = ac.createGain(); this.master.gain.value = 0;
    const compressor = ac.createDynamicsCompressor(); compressor.threshold.value = -12; compressor.knee.value = 12;
    compressor.ratio.value = 4; compressor.attack.value = 0.003; compressor.release.value = 0.12;
    this.master.connect(compressor); compressor.connect(ac.destination);
    const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noiseSrc = () => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
    // Exhaust pulses and the lower bank order replace the generic saw/square buzz.
    this.eg = ac.createGain(); this.eg.gain.value = 0;
    const shaper = this.shaper = ac.createWaveShaper(); shaper.oversample = '2x';
    this.voices = ENGINE_ERAS.map(era => {
      const curve = new Float32Array(1024);
      for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(era.drive * (i / (curve.length - 1) * 2 - 1));
      return { wave: ac.createPeriodicWave(new Float32Array(era.harmonics.length), new Float32Array(era.harmonics)), curve };
    });
    const bankWave = ac.createPeriodicWave(new Float32Array(8), new Float32Array([0, 1, 0.14, 0.36, 0.05, 0.15, 0.03, 0.07]));
    this.lp = ac.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.7;
    this.oscs = [[1, 0.7], [0.5, 0.3]].map(([mul, g]) => {
      const o = ac.createOscillator(), gg = ac.createGain(); gg.gain.value = g; o.setPeriodicWave(bankWave);
      o.connect(gg); gg.connect(shaper); o.start(); return [o, mul, gg];
    });
    this.synthG = ac.createGain();
    shaper.connect(this.synthG); this.synthG.connect(this.lp); this.lp.connect(this.eg);
    // Rev-limiter ignition cut: an audio-rate square gate after eg, modulated around its base gain.
    this.gate = ac.createGain(); this.gate.gain.value = 1;
    this.cutO = ac.createOscillator(); this.cutO.type = 'square';
    this.cutG = ac.createGain(); this.cutG.gain.value = 0;
    this.cutO.connect(this.cutG); this.cutG.connect(this.gate.gain); this.cutO.start();
    this.eg.connect(this.gate); this.gate.connect(this.master);
    // Trackside ambience: one shared convolver send, returned quietly under the dry mix. Send level is camera-distance driven.
    this.verb = ac.createConvolver(); this.verb.buffer = tracksideIR(ac); // normalize stays on: wet loudness tracks send gain, not IR energy
    this.verbG = ac.createGain(); this.verbG.gain.value = 0.5;
    this.send = ac.createGain(); this.send.gain.value = 0;
    this.send.connect(this.verb); this.verb.connect(this.verbG); this.verbG.connect(this.master);
    this.gate.connect(this.send);
    this.intakeF = ac.createBiquadFilter(); this.intakeF.type = 'bandpass'; this.intakeF.Q.value = 0.65;
    this.intakeG = ac.createGain(); this.intakeG.gain.value = 0;
    noiseSrc().connect(this.intakeF); this.intakeF.connect(this.intakeG); this.intakeG.connect(shaper);
    const turbo = ac.createOscillator(); turbo.type = 'sine'; this.turbo = turbo; this.tg = ac.createGain(); this.tg.gain.value = 0;
    turbo.connect(this.tg); this.tg.connect(this.master); turbo.start();
    const mk = (type, f, q) => { const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ac.createGain(); g.gain.value = 0; noiseSrc().connect(fl); fl.connect(g); g.connect(this.master); g.f = fl; return g; };
    this.wind = mk('lowpass', 420, 0.5); this.rumble = mk('lowpass', 110, 1); this.gravel = mk('bandpass', 2500, 0.7);
    this.turboAir = mk('bandpass', 4000, 9); // air-rush layer of the turbo whistle; the high-Q band tracks the sine body
    this.bov = mk('bandpass', 2800, 0.7); // blow-off valve: short noise burst when the throttle slams shut under boost
    this.grass = mk('lowpass', 550, 0.7); // soft low swish, apart from the sharp gravel/sand band
    // Serrated kerbs strike at speed/spacing: an audio-rate square gate chops the rumble gain,
    // the same oscillator-modulates-gain pattern as the limiter gate (per-frame booleans would alias).
    this.strikeO = ac.createOscillator(); this.strikeO.type = 'square';
    this.strikeG = ac.createGain(); this.strikeG.gain.value = 0;
    this.strikeO.connect(this.strikeG); this.strikeG.connect(this.rumble.gain); this.strikeO.start();
    this.hit = mk('lowpass', 300, 0.7);
    this.scrape = mk('highpass', 1800, 0.7); // impact metal-scrape layer over the thud
    this.pop = mk('bandpass', 1500, 1.2); // gear-change crack and overrun crackle
    this.drs = mk('bandpass', 2400, 1.5); // DRS flap clack on open and close (pop is busy with shift cracks)
    // ABS/TC intervention buzzes: bandpassed noise chopped by audio-rate square gates (the
    // limiter/kerb pattern; per-frame booleans would alias). ABS pumps slow and dull under
    // braking, TC buzzes faster and brighter under throttle; peaks stay well under the engine.
    this.absBuzz = mk('bandpass', 550, 1.5); this.tcBuzz = mk('bandpass', 1500, 2);
    this.absO = ac.createOscillator(); this.absO.type = 'square'; this.absO.frequency.value = 12;
    this.absG = ac.createGain(); this.absG.gain.value = 0;
    this.absO.connect(this.absG); this.absG.connect(this.absBuzz.gain); this.absO.start();
    this.tcO = ac.createOscillator(); this.tcO.type = 'square'; this.tcO.frequency.value = 27;
    this.tcG = ac.createGain(); this.tcG.gain.value = 0;
    this.tcO.connect(this.tcG); this.tcG.connect(this.tcBuzz.gain); this.tcO.start();
    // Start lights: one triangle voice — a pip per new light, a higher/longer tone on lights-out.
    this.lightO = ac.createOscillator(); this.lightO.type = 'triangle'; this.lightO.frequency.value = 880;
    this.lightG = ac.createGain(); this.lightG.gain.value = 0;
    this.lightO.connect(this.lightG); this.lightG.connect(this.master); this.lightO.start();
    // Overrun burble: dark exhaust noise chopped at the firing order by an audio-rate square gate
    // (same pattern as the limiter/kerb gates; per-frame booleans would alias). Feeds synthG so the
    // V12 blend, shift cut, limiter gate and trackside send all apply to it like the rest of the exhaust.
    const burbleF = ac.createBiquadFilter(); burbleF.type = 'lowpass'; burbleF.frequency.value = 320; burbleF.Q.value = 0.7;
    this.burble = ac.createGain(); this.burble.gain.value = 0; this.burble.f = burbleF;
    noiseSrc().connect(burbleF); burbleF.connect(this.burble); this.burble.connect(this.synthG);
    this.burbleO = ac.createOscillator(); this.burbleO.type = 'square';
    this.burbleG = ac.createGain(); this.burbleG.gain.value = 0;
    this.burbleO.connect(this.burbleG); this.burbleG.connect(this.burble.gain); this.burbleO.start();
    this.rain = mk('highpass', 1600, 0.7); this.spray = mk('bandpass', 3200, 1); // wet-session rain hiss and speed-scaled tyre spray
    // Trackside taps: kerb strikes and loose-surface spray reflect off the circuit; wind is the
    // listener's own airflow, so it stays dry.
    for (const g of [this.hit, this.scrape, this.pop, this.drs, this.absBuzz, this.tcBuzz, this.rain, this.spray, this.rumble, this.gravel, this.grass]) g.connect(this.send);
    // Tyre squeal: one voice per wheel (YW order: FR, FL, RR, RL), panned to its side of the car.
    const mkSqueal = pan => {
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 950; f.Q.value = 4;
      const g = ac.createGain(); g.gain.value = 0; noiseSrc().connect(f); f.connect(g);
      const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
      if (p) { p.pan.value = pan; g.connect(p); p.connect(this.master); } else g.connect(this.master);
      (p || g).connect(this.send);
      return { f, g, pan: p };
    };
    this.squeals = YW.map(y => mkSqueal(Math.sign(y) * 0.45));
    // ERS: a motor whine that climbs with road speed while deploying and falls away while harvesting.
    // A small harmonic series (2nd at 0.35) replaces the bare triangle: the even harmonic gives the
    // electric whine its switching-edge character; normalized peak keeps the level near the triangle's.
    this.ersO = ac.createOscillator();
    this.ersO.setPeriodicWave(ac.createPeriodicWave(new Float32Array(5), new Float32Array([0, 1, 0.35, 0.12, 0.06])));
    this.ersG = ac.createGain(); this.ersG.gain.value = 0;
    this.ersO.connect(this.ersG); this.ersG.connect(this.master); this.ersO.start();
    // The three nearest rivals share the selected exhaust voice, doppler-shifted and panned.
    const mkOpp = () => {
      const g = ac.createGain(); g.gain.value = 0;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7;
      const oscs = [[1, 0.7], [0.5, 0.25]].map(([mul, og]) => { const o = ac.createOscillator(); o.setPeriodicWave(bankWave); const gg = ac.createGain(); gg.gain.value = og; o.connect(gg); gg.connect(lp); o.start(); return [o, mul]; });
      lp.connect(g);
      const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
      if (pan) { g.connect(pan); pan.connect(this.master); } else g.connect(this.master);
      (pan || g).connect(this.send);
      return { oscs, lp, g, pan };
    };
    this.opps = [mkOpp(), mkOpp(), mkOpp()];
    const opp0 = this.opps[0]; // voice 0 keeps the original node names
    this.oppO = opp0.oscs; this.oppLP = opp0.lp; this.oppG = opp0.g; this.oppPan = opp0.pan;
    this.lastGear = 1; this.blipT = 0; this.active = false; this.bovArmed = true; this.volume = 1;
  }
  loadV12() {
    if (this.v12Loading) return this.v12Loading;
    const ac = this.ac;
    this.v12Loading = Promise.all(['mid', 'high'].map(async band => {
      const response = await fetch(new URL('audio/v12-' + band + '.wav?v=f93a-2', ENGINE_URL || document.baseURI));
      if (!response.ok) throw Error('V12 recording: HTTP ' + response.status);
      return ac.decodeAudioData(await response.arrayBuffer());
    })).then(buffers => {
      if (ac.state === 'closed') return false;
      this.v12Loops = buffers.map((buffer, i) => {
        const source = ac.createBufferSource(), gain = ac.createGain();
        source.buffer = buffer; source.loop = true; gain.gain.value = 0;
        source.connect(gain); gain.connect(this.lp); source.start();
        return { source, gain, rpm: i ? 14000 : 11000 };
      });
      return true;
    }).catch(error => { console.warn('V12 recording unavailable; using synthesis.', error); return false; });
    return this.v12Loading;
  }
  resume() { if (!this.ac) this.init(); if (this.ac && this.ac.state !== 'running') this.ac.resume(); }
  // Crackle/overrun threshold: era-relative point in each era's audible rev range. The turbo-hybrid V6
  // crackles readily on lift (hot turbine/downpipe, modern overrun character) so it engages at 40% of its
  // range; the high-rev NA eras need to be worked harder at 55%. Through the linear soundRpm map that
  // gives distinct physical triggers: ~7,520 rpm drivetrain for the V6 vs ~8,840 for the NA eras.
  crackleRpm(era) { return era.idle + (era.turbo ? 0.4 : 0.55) * (era.redline - era.idle); }
  update(sim, on, near, inside, dist = 0, lights = 0) { // inside: heard from in the helmet (cockpit view). dist: camera-to-car metres (chase 7.4, onboard 0). near: up to 3 nearest rivals, nearest first, each { rpm, dist, closing (m/s towards the listener), pan }. lights: start-light count 0..5 (0 outside the lights phase)
    if (!this.ac) return;
    const t = this.ac.currentTime, dt = clamp(t - (this.lastTime === undefined ? t : this.lastTime), 0, 0.1), set = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k);
    this.lastTime = t;
    const era = ENGINE_ERAS.find(e => e.id === sim.setup.engineEra) || ENGINE_ERAS[0];
    if (this.era !== era) {
      const voice = this.voices[ENGINE_ERAS.indexOf(era)];
      this.oscs[0][0].setPeriodicWave(voice.wave); for (const v of this.opps) v.oscs[0][0].setPeriodicWave(voice.wave); this.shaper.curve = voice.curve;
      this.oscs[1][2].gain.value = era.bank; this.era = era;
    }
    if (!on) { set(this.master.gain, 0, 0.1); this.active = false; return; }
    if (era.id === 'v12') this.loadV12();
    if (!this.active) {
      this.lastGear = sim.gear; this.blipT = 0; this.active = true;
      this.lastDrs = !!sim.drsOpen; this.lastLights = lights; // no stale edges across sessions/pauses
      this.pop.gain.cancelScheduledValues(t); this.pop.gain.setValueAtTime(0, t);
    }
    set(this.master.gain, this.muted ? 0 : 0.5 * clamp(this.volume, 0, 1), 0.1);
    // DRS flap: a short mechanical clack on both the open and the close edge.
    const drs = !!sim.drsOpen;
    if (drs !== this.lastDrs) {
      const g = this.drs.gain;
      g.cancelScheduledValues(t); g.setValueAtTime(drs ? 0.16 : 0.12, t); g.setTargetAtTime(0, t, 0.02);
      this.lastDrs = drs;
    }
    // Start lights: a short pip on each new light; all five out (5→0) is the higher, longer go tone.
    if (lights !== this.lastLights) {
      const g = this.lightG.gain;
      g.cancelScheduledValues(t);
      if (this.lastLights === 5 && lights === 0) { this.lightO.frequency.setValueAtTime(1318, t); g.setValueAtTime(0.22, t); g.setTargetAtTime(0, t, 0.12); }
      else if (lights > this.lastLights) { this.lightO.frequency.setValueAtTime(880, t); g.setValueAtTime(0.14, t); g.setTargetAtTime(0, t, 0.03); }
      this.lastLights = lights;
    }
    // Chase sits 7.4 m back: more trackside reflection, a touch less level and top end. Onboard (dist 0) is untouched,
    // and the helmet mix never depends on where the camera is.
    const far = inside ? 0 : clamp(dist / 7.4, 0, 1);
    set(this.send.gain, 0.02 + 0.3 * far, 0.1);
    // Map the same drivetrain rev fraction onto each era's audible rev range; handling stays identical.
    const soundRpm = rpm => era.idle + clamp((rpm - CAR.idle) / (CAR.limiter - CAR.idle), 0, 1.08) * (era.redline - era.idle);
    // gear changes: a crack on every shift, and on downshifts a 120 ms throttle blip
    if (sim.gear !== this.lastGear) {
      const down = sim.gear < this.lastGear && sim.gear >= 1, g = this.pop.gain;
      g.cancelScheduledValues(t); g.setValueAtTime(down ? 0.45 : 0.25, t); g.setTargetAtTime(0, t, down ? 0.045 : 0.016);
      if (down) this.blipT = t + 0.12;
      this.lastGear = sim.gear;
    } else if (t >= this.blipT && sim.thr < 0.05 && soundRpm(sim.rpm) > this.crackleRpm(era) && Math.random() < 1 - Math.exp(-dt * (era.turbo ? 3 : 8))) {
      const g = this.pop.gain; g.cancelScheduledValues(t); g.setValueAtTime(0.04 + Math.random() * 0.1, t); g.setTargetAtTime(0, t, 0.02);
    }
    const blip = t < this.blipT, thr = Math.max(sim.thr, blip ? 0.8 : 0), rpm = soundRpm(sim.rpm), f = rpm / 60 * era.cylinders / 2 * (blip ? 1.07 : 1);
    // Overrun: coasting in the era's upper rev range turns the exhaust hollow — a firing-order burble
    // under a deeper lowpass. Gated on the real throttle and !blip so the downshift blip stays clean.
    const crackle = this.crackleRpm(era);
    const over = !blip && sim.thr < 0.05 ? clamp((rpm - crackle) / (era.redline - crackle), 0, 1) : 0;
    // Turbo spool: boost chases throttle with turbo inertia (~0.55 s to spool, ~0.18 s to fall on lift).
    // The first update seeds it at the current throttle — a running engine's turbo is already spinning.
    if (this.boost === undefined) this.boost = thr;
    // The pass-by supplied loaded upper-rev loops; idle/coasting retain synthesis. Pitch-shifting
    // drags the recorded formants with it, so each loop only plays where its demanded rate is mild:
    // full level inside 0.88–1.12, smoothstep fade to silence at the 0.85/1.15 rate clamp. Synthesis
    // covers exactly what the fades give up (including over-rev past both windows) and is silent
    // under a fully covered blend, so the two sources never beat/comb against each other.
    const recorded = this.v12Loops && era.id === 'v12' ? clamp((rpm - 8500) / 2000, 0, 1) * thr : 0;
    let covered = 0;
    if (this.v12Loops) {
      const blend = clamp((rpm - 11000) / 3000, 0, 1);
      this.v12Loops.forEach((loop, i) => {
        const rate = rpm / loop.rpm * (blip ? 1.07 : 1);
        const edge = clamp(Math.min(rate - 0.85, 1.15 - rate) / 0.03, 0, 1);
        const fade = edge * edge * (3 - 2 * edge);
        covered = Math.max(covered, fade);
        set(loop.source.playbackRate, clamp(rate, 0.85, 1.15), 0.015);
        set(loop.gain.gain, 2.8 * recorded * fade * Math.sqrt(i ? blend : 1 - blend), 0.06);
      });
    }
    set(this.synthG.gain, 1 - recorded * covered, 0.06);
    for (const [o, mul] of this.oscs) set(o.frequency, f * mul, 0.015);
    // Helmet cut no longer tracks the recording level. The synth eras keep 0.7; the band-limited V12
    // recording only measurably softens with a deeper constant cut — a 0.7 cut actually brightens it
    // (the lowpass phase response reshapes its harmonic-rich waveform), so it uses 0.4.
    set(this.lp.frequency, (900 + thr * era.cutoff + rpm * 0.1) * (1 - 0.5 * over) * (inside ? (era.id === 'v12' ? 0.4 : 0.7) : 1 - 0.3 * far), 0.03);
    set(this.intakeF.frequency, 650 + f * 1.6, 0.04); set(this.intakeG.gain, era.intake * thr * thr, 0.025);
    // Ignition cut at the limiter: one cut cycle per three firings, so the buzz is f/3 — locked to
    // the firing order like the engine oscs, never wall clock. Gate swings between 1 and 0.25.
    const cutDepth = sim.rpm >= CAR.limiter ? 0.75 : 0;
    set(this.cutO.frequency, f / 3, 0.015);
    set(this.cutG.gain, cutDepth / 2, 0.02); set(this.gate.gain, 1 - cutDepth / 2, 0.02);
    set(this.eg.gain, (sim.shiftT > 0 && !blip ? 0.045 : 0.14 + 0.24 * thr) * (1 - 0.25 * far), 0.008);
    // Burble level rises with rpm; the square gate swings it between 0 and that level (50% duty).
    const burble = over * 2.4 * rpm / era.redline;
    set(this.burbleO.frequency, f, 0.015);
    set(this.burbleG.gain, burble / 2, 0.02); set(this.burble.gain, burble / 2, 0.02);
    const deploy = sim.thr > 0.85 && sim.ers > 0 && sim.gear >= 2 && sim.speed > 8, harvest = sim.brk > 0.05 && sim.speed > 5;
    set(this.ersO.frequency, 700 + sim.speed * (deploy ? 42 : 30), 0.06);
    set(this.ersG.gain, era.turbo ? (deploy ? (sim.overtake ? 0.03 : 0.018) : harvest ? 0.022 * sim.brk : 0) : 0, 0.06);
    // Rival pack: voice 0 keeps the original level; voices 1–2 are trimmed 2.5 dB so a close pack doesn't overwhelm the mix.
    for (let i = 0; i < this.opps.length; i++) {
      const v = this.opps[i], n = near && near[i];
      if (n) {
        const fo = soundRpm(n.rpm) / 60 * era.cylinders / 2 * (1 + clamp(n.closing, -90, 90) / 343);
        for (const [o, mul] of v.oscs) set(o.frequency, fo * mul, 0.03);
        set(v.lp.frequency, (1200 + era.cutoff * 0.7) / (1 + n.dist / 100), 0.05);
        set(v.g.gain, (i ? 0.15 : 0.2) / (1 + (n.dist / 14) ** 2), 0.05);
        if (v.pan) set(v.pan.pan, n.pan, 0.05);
      } else set(v.g.gain, 0, 0.1);
    }
    // Blow-off: a sharp lift from high boost dumps charge pressure as a ~0.15 s noise burst with one
    // flutter repeat. The edge tests boost BEFORE this frame's decay, so the dump reflects the pressure
    // that existed at lift. It re-arms only when the throttle returns; gentle lifts bleed boost silently.
    if (era.turbo && this.bovArmed && thr < 0.1 && this.boost > 0.5) {
      const g = this.bov.gain, lvl = 0.15 * this.boost;
      g.cancelScheduledValues(t); g.setValueAtTime(lvl, t); g.setTargetAtTime(0, t, 0.05);
      g.setValueAtTime(lvl * 0.45, t + 0.055); g.setTargetAtTime(0, t + 0.055, 0.05);
      this.bovArmed = false;
    } else if (thr > 0.5) this.bovArmed = true;
    this.boost += (thr - this.boost) * (1 - Math.exp(-dt / (thr > this.boost ? 0.55 : 0.18)));
    const whistle = 1800 + rpm * 0.32;
    set(this.turbo.frequency, whistle, 0.05); set(this.tg.gain, era.turbo ? 0.012 * this.boost * rpm / 12500 : 0, 0.08);
    set(this.turboAir.f.frequency, whistle, 0.05); set(this.turboAir.gain, era.turbo ? 0.05 * this.boost * rpm / 12500 : 0, 0.08);
    const v = sim.speed, surf = sim.surf;
    // Per-wheel squeal: that wheel's own slip severity (same mix as slipMax) drives level and pitch,
    // load raises/tightens it, lockups read a touch lower than wheelspin. Surface speed scales audibility
    // so slow lockups chirp and standstill is silent. One locked wheel ≈ half the old voice; four sum near it.
    const sk = clamp(v / 3, 0, 1);
    for (let w = 0; w < 4; w++) {
      const sq = this.squeals[w];
      const sev = Math.max(Math.abs(sim.alpha[w]) / 0.09, sim.lock[w] * 1.5, sim.spin[w] * 1.5);
      const k = clamp(sev - 0.85, 0, 1);
      set(sq.g.gain, clamp((sev - 0.85) * 0.125, 0, 0.09) * sk, 0.05);
      set(sq.f.frequency, (700 + 600 * k + 200 * clamp(sim.Fz[w] / 6000, 0, 1)) * (sim.lock[w] ? 0.92 : 1), 0.05);
      set(sq.f.Q, 4 + 4 * k, 0.05);
    }
    // Wind brightens with speed and the helmet halves it (a helmet shields airflow noise, not amplifies it).
    set(this.wind.gain, Math.min(0.35, v * v / 9000 * 0.4) * (inside ? 0.5 : 1), 0.1);
    set(this.wind.f.frequency, Math.min(2000, 300 + v * 12), 0.1);
    const onKerb = surf.some(s => s === 'kerb'), onGrass = surf.some(s => s === 'grass'), onLoose = surf.some(s => s === 'gravel' || s === 'sand');
    // Kerb serrations ~0.4 m apart: strikes at v/0.4 Hz, generated at audio rate by the square gate.
    // The gate swings the rumble between 0 and its level; peak 0.22 stays under the engine (eg max 0.38)
    // and the 50% duty halves the average. The 0.05 floor keeps slow crawls knocking above the 1 m/s gate.
    const kerb = onKerb && v > 1 ? 0.05 + 0.17 * clamp(v / 60, 0, 1) : 0;
    set(this.strikeO.frequency, v / 0.4, 0.02);
    set(this.strikeG.gain, kerb / 2, 0.02); set(this.rumble.gain, kerb / 2, 0.02);
    set(this.grass.gain, onGrass && v > 3 ? 0.1 + 0.05 * clamp(v / 60, 0, 1) : 0, 0.05);
    set(this.gravel.gain, onLoose && v > 3 ? 0.12 : 0, 0.05);
    // Assist buzzes follow the physics flags (set only while the assist is actually intervening);
    // the square gates swing each voice between 0 and its level, like the kerb strikes.
    const abs = sim.absActive ? 0.07 : 0, tc = sim.tcActive ? 0.06 : 0;
    set(this.absG.gain, abs / 2, 0.02); set(this.absBuzz.gain, abs / 2, 0.02);
    set(this.tcG.gain, tc / 2, 0.02); set(this.tcBuzz.gain, tc / 2, 0.02);
    const wet = sim.setup.wet;
    set(this.rain.gain, wet ? (0.045 + 0.012 * clamp(v / 80, 0, 1)) * (inside ? 0.45 : 1) : 0, 0.15);
    set(this.spray.gain, wet ? clamp((v - 15) / 45, 0, 1) * 0.08 * (inside ? 0.5 : 1) : 0, 0.1);
    if (sim.impact > 2) {
      // Thud capped at 0.5: measured crash peaks then stay <= ~0.40, at the edge of the master
      // compressor's active region (this engine's compressor runs ~+2.8 dB makeup below ~0.3 peak
      // and only ducks above it; the old 2.0 cap hit 0.55-0.62 and pumped the whole mix).
      // Post-impact firing-band power measures within 2% of baseline. A short highpass scrape,
      // level proportional to impact, makes crashes read as metal instead of one dull thump.
      this.hit.gain.cancelScheduledValues(t); this.hit.gain.setValueAtTime(Math.min(0.5, sim.impact / 8), t); this.hit.gain.setTargetAtTime(0, t, 0.15);
      this.scrape.gain.cancelScheduledValues(t); this.scrape.gain.setValueAtTime(Math.min(0.12, sim.impact * 0.01), t); this.scrape.gain.setTargetAtTime(0, t, 0.07);
    }
  }
}

function create(canvas, opts = {}) {
  const track = buildTrack(trackDef(opts.track));
  const monza = track.id === 'monza';
  let disposed = false, woodlandMaterial = null;
  const sim = new Sim(track, opts.setup);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
  renderer.setPixelRatio(1); // resize() sets the real ratio from the pixel budget
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.55;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.08, 6000);

  // sky + image-based lighting
  const sky = new THREE.Sky(); sky.scale.setScalar(5000);
  const su = sky.material.uniforms;
  su.turbidity.value = 5; su.rayleigh.value = 1.3; su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.82;
  scene.add(sky);
  const sunDir = new THREE.Vector3();
  const sunLight = new THREE.DirectionalLight(0xfff1dc, 2.4);
  sunLight.castShadow = true; sunLight.shadow.mapSize.set(2048, 2048);
  const sc = sunLight.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 400;
  sunLight.shadow.bias = -0.0004; sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight, sunLight.target);
  const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5a6b3a, 0.45); scene.add(hemi);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;
  let elevNow = 38;
  function setTimeOfDay(elevDeg) {
    elevNow = elevDeg; const wet = state.wet;
    su.turbidity.value = wet ? 20 : 5; su.rayleigh.value = wet ? 0.35 : 1.3; // overcast: grey, flat sky
    const phi = THREE.MathUtils.degToRad(90 - elevDeg), theta = THREE.MathUtils.degToRad(215);
    sunDir.setFromSphericalCoords(1, phi, theta);
    su.sunPosition.value.copy(sunDir);
    const warm = clamp(1 - elevDeg / 30, 0, 1);
    sunLight.color.setRGB(1, lerp(0.95, 0.72, warm), lerp(0.88, 0.5, warm));
    sunLight.intensity = lerp(2.0, 1.3, warm) * (wet ? 0.3 : 1);
    hemi.intensity = wet ? 0.85 : 0.32;
    if (woodlandMaterial) woodlandMaterial.color.setRGB(1,lerp(1,0.88,warm),lerp(1,0.7,warm));
    renderer.toneMappingExposure = lerp(0.62, 0.50, warm) * (wet ? 1.1 : 1);
    scene.fog = wet ? new THREE.Fog(0x8b9299, 60, 1100) : new THREE.Fog(new THREE.Color().setRGB(lerp(0.74, 0.86, warm), lerp(0.80, 0.72, warm), lerp(0.88, 0.62, warm)), monza ? 250 : 400, monza ? 1300 : 3200);
    asphaltMat.roughness = wet ? 0.22 : 0.88; asphaltMat.color.setScalar(wet ? 0.5 : 1); asphaltMat.envMapIntensity = wet ? 1.8 : 1; // wet tarmac: dark and mirror-like
    const skyScene = new THREE.Scene(); const s2 = new THREE.Sky(); s2.scale.setScalar(1000); s2.material.uniforms.sunPosition.value.copy(sunDir);
    ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG'].forEach(k => s2.material.uniforms[k].value = su[k].value);
    skyScene.add(s2);
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(skyScene); scene.environment = envRT.texture;
  }

  // ground
  const W = monza ? { ...WORLDS.park, ground: '#606f42', mow: ['#738252','#68794b'], relief: 0.035, trees: { broadleaf: 1 }, peaks: null } : WORLDS[track.world] || WORLDS.alpine, city = track.city;
  const grassTex = canvasTex(512, 512, (x, w, h) => { noise(x, w, h, W.ground, 0.22, 26000, 2); }, [700, 700]);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000, 144, 144), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1, vertexColors: true })); // tessellated: depth interpolated across two 7 km triangles drifted by >12 cm and swallowed the road
  // The circuit itself is flat (physics and every placed object assume y = 0); the land rolls once it is 90 m clear of the track.
  const nearest = (x, z) => { let m = 1e12, bi = 0; for (let i = 0; i < track.N; i += 5) { const dx = x - track.px[i], dz = z - track.pz[i], d = dx * dx + dz * dz; if (d < m) { m = d; bi = i; } } return [Math.sqrt(m), bi]; };
  const trackDist = (x, z) => nearest(x, z)[0];
  const inCity = (x, z, pad) => city && Math.hypot(x - city.x, z - city.z) < city.r + pad;
  // patchy woodland: 0 … 1, wooded where it is below the world's `forest`
  const wood = (x, z) => 0.5 + 0.3 * Math.sin(x * 0.0043 + 1.7) * Math.cos(z * 0.0037 - 0.4) + 0.2 * Math.sin(x * 0.0121 + z * 0.0093 + 2);
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const terrH = (x, z, dist) => {
    const m = clamp((dist - 90) / 280, 0, 1), k = m * m * (3 - 2 * m);
    return k * W.relief * (24 + 20 * Math.sin(x * 0.0041 + 1.3) * Math.cos(z * 0.0037) + 12 * Math.sin(x * 0.011 + z * 0.009) + 9 * Math.sin(z * 0.006 - x * 0.002));
  };
  // the land's colour varies: darker under the trees, paved under a town, and on farmland a patchwork of crops and plough
  const CROPS = [[1, 1, 1], [1.5, 1.32, 0.62], [0.82, 1.02, 0.8], [1.2, 0.92, 0.62], [1.12, 1.18, 0.7], [0.9, 1.08, 1]];
  const tint = (x, z, dist, out) => {
    let c = 0.9 + 0.2 * hash(Math.round(x / 49), Math.round(z / 49)), g = c, b = c;
    if (inCity(x, z, 30)) { c = 1.25; g = 1.02; b = 1.0; if (W === WORLDS.desert) { c = 0.72; g = 0.72; b = 0.8; } }
    else if (W.fields && dist > 130) { const u = x * 0.88 + z * 0.48, v = -x * 0.48 + z * 0.88, f = CROPS[Math.floor(hash(Math.floor(u / 310), Math.floor(v / 220)) * CROPS.length)]; c *= f[0]; g *= f[1]; b *= f[2]; }
    else if (dist > 80 && wood(x, z) < W.forest) { c *= 0.8; g *= 0.86; b *= 0.8; }
    out[0] = c; out[1] = g; out[2] = b;
  };
  { const gp = ground.geometry.attributes.position; // plane is in XY before the mesh rotation: world x = x, world z = -y, height = z
    const gc = new Float32Array(gp.count * 3), t3 = [0, 0, 0];
    for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = -gp.getY(i), d = trackDist(x, z); gp.setZ(i, terrH(x, z, d)); tint(x, z, d, t3); gc.set(t3, i * 3); }
    ground.geometry.setAttribute('color', new THREE.BufferAttribute(gc, 3));
    ground.geometry.computeVertexNormals(); }
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.12; ground.receiveShadow = true; scene.add(ground);
  // mown stripes near the track
  const mowTex = canvasTex(monza ? 256 : 64, 256, (x, w, h) => {
    if (monza) { noise(x,w,h,'#78845b',0.14,22000,1.5); return; }
    for (let i = 0; i < 8; i++) { x.fillStyle = W.mow[i % 2]; x.fillRect(0, i * 32, w, 32); }
  });
  const mow = new THREE.Mesh(ribbon(track, i => -track.wallM[i], i => track.wallP[i], -0.06, 40), new THREE.MeshStandardMaterial({ map: mowTex, roughness: 1 }));
  mow.receiveShadow = true; scene.add(mow);

  const hw = track.halfW;
  const asphaltTex = canvasTex(1024, 1024, (x, w, h) => {
    noise(x, w, h, monza ? '#343638' : '#3b3d40', monza ? 0.18 : 0.32, 220000, 1.5);
    const g = x.createLinearGradient(0, 0, w, 0); // rubbered-in centre band
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.3, 'rgba(0,0,0,0.18)'); g.addColorStop(0.7, 'rgba(0,0,0,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#f2f2ee'; x.fillRect(w * 0.012, 0, w * 0.022, h); x.fillRect(w * 0.966, 0, w * 0.022, h);
  });
  const asphaltMat = new THREE.MeshStandardMaterial({ map: asphaltTex, bumpMap:asphaltTex, bumpScale:0.0018, roughness: 0.88, metalness: 0 });
  const road = new THREE.Mesh(ribbon(track, () => -hw, () => hw, 0, hw * 2), asphaltMat); road.receiveShadow = true; scene.add(road);
  const state = { lineMode: 2, phase: 'menu', lights: 0, lightsT: 0, outAt: 0, reaction: null, camMode: 0, paused: false, ghost: true, tel: false, quality: 2, wet: false };
  setTimeOfDay(38);
  const kerbTex = canvasTex(64, 128, (x, w, h) => { x.fillStyle = '#d42a1e'; x.fillRect(0, 0, w, h / 2); x.fillStyle = '#f4f4f0'; x.fillRect(0, h / 2, w, h / 2); });
  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.6 });
  for (const sgn of [1, -1]) {
    const k = new THREE.Mesh(ribbon(track, () => sgn * hw, () => sgn * (hw + track.kerbW), 0.03, 3, i => track.corner[i]), kerbMat);
    k.receiveShadow = true; scene.add(k);
    if (monza) {
      const apron = new THREE.Mesh(ribbon(track, () => sgn * (hw + track.kerbW), () => sgn * (hw + track.kerbW + 1.8), 0.016, 4, i => track.corner[i]), new THREE.MeshStandardMaterial({ color: 0x327b55, roughness: 0.95 }));
      apron.receiveShadow = true; scene.add(apron);
    }
  }
  const gravelTex = canvasTex(256, 256, (x, w, h) => noise(x, w, h, '#a29b8f', 0.35, 30000, 2));
  const gravelMat = new THREE.MeshStandardMaterial({ map: gravelTex, bumpMap:gravelTex, bumpScale:0.018, roughness: 1 });
  gravelMat.name = 'gravel';
  const sandTex = canvasTex(256, 256, (x, w, h) => noise(x, w, h, '#d9c08a', 0.16, 30000, 2));
  const sandMat = new THREE.MeshStandardMaterial({ map: sandTex, bumpMap:sandTex, bumpScale:0.006, roughness: 1 });
  for (const [kind, mat] of [[1, gravelMat], [2, sandMat]]) {
    const pm = new THREE.Mesh(ribbon(track, i => hw + 3, i => track.wallP[i] - 3, 0.005, 12, i => track.gravP[i] === kind), mat);
    const mm = new THREE.Mesh(ribbon(track, i => -(hw + 3), i => -(track.wallM[i] - 3), 0.005, 12, i => track.gravM[i] === kind), mat);
    pm.receiveShadow = mm.receiveShadow = true; scene.add(pm, mm);
  }
  // racing line: red = braking zone, yellow = lift/turn-in, green = flat out. Within 300 m it reacts to your speed:
  // carry too much and red starts earlier; arrive slow and the zone softens to yellow.
  const RL = track.line;
  // rubber laid on the racing line: a dark groove with a darker core, as on any circuit that has been driven on
  const grooveMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.16, depthWrite: false });
  for (const [w, y] of [[1.7, 0.006], [0.9, 0.008]]) { const gm = new THREE.Mesh(ribbon(track, i => RL.off[i] - w, i => RL.off[i] + w, y, 4), grooveMat); gm.renderOrder = 0.5; scene.add(gm); }
  // 3D circuit map for the menu: the track drawn as a wide lit band in sector colours (S1 red, S2 blue, S3 yellow) with DRS zones in
  // green along its edge, seen from an orbiting helicopter view. Hidden everywhere else.
  const mapGroup = new THREE.Group(); mapGroup.visible = false; scene.add(mapGroup);
  let mapC = null;
  {
    const N = track.N, col = new Float32Array((N + 1) * 6), SEC = [[1, 0.16, 0.12], [0.2, 0.5, 1], [1, 0.8, 0.1]];
    for (let ii = 0; ii <= N; ii++) { const sD = (ii % N) * track.ds, c = SEC[sD < track.sectors[0] ? 0 : sD < track.sectors[1] ? 1 : 2]; for (let k = 0; k < 2; k++) col.set(c, ii * 6 + k * 3); }
    const band = ribbon(track, () => -15, () => 15, 6, 4); band.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const flat = (o) => new THREE.MeshBasicMaterial(Object.assign({ toneMapped: false, fog: false, side: THREE.DoubleSide }, o));
    mapGroup.add(new THREE.Mesh(band, flat({ vertexColors: true })));
    const inDrs = (i) => { const sD = i * track.ds; return track.drs.some(([a, b]) => a < b ? sD > a && sD < b : sD > a || sD < b); };
    mapGroup.add(new THREE.Mesh(ribbon(track, () => 19, () => 27, 6, 4, inDrs), flat({ color: 0x2bd96b })));
    const flag = new THREE.Mesh(new THREE.BoxGeometry(10, 70, 10), flat({ color: 0xffffff })); flag.position.set(track.px[0], 41, track.pz[0]); mapGroup.add(flag);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < N; i++) { x0 = Math.min(x0, track.px[i]); x1 = Math.max(x1, track.px[i]); z0 = Math.min(z0, track.pz[i]); z1 = Math.max(z1, track.pz[i]); }
    mapC = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, e: Math.max(x1 - x0, z1 - z0) };
  }
  const lineGeo = ribbon(track, i => RL.off[i] - 0.38, i => RL.off[i] + 0.38, 0.012, 4);
  const lineCol = new Float32Array((track.N + 1) * 8);
  lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 4));
  const lineMesh = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
  lineMesh.renderOrder = 1; scene.add(lineMesh);
  const LINE_MODES = ['OFF', 'BRAKING', 'FULL'], LCOL = { g: [0.1, 0.85, 0.35], y: [1, 0.78, 0.05], r: [1, 0.12, 0.08] };
  const zone = new Array(track.N);
  function computeZones() {
    const N = track.N;
    for (let i = 0; i < N; i++) zone[i] = RL.v[(i + 1) % N] < RL.v[i] - 0.02 ? 'r' : Math.abs(RL.k[i]) > 1 / 120 ? 'y' : 'g';
    for (let i = 0; i < N; i++) if (zone[i] === 'r' && zone[(i - 1 + N) % N] === 'g') for (let j = 1; j <= 12; j++) { const q = (i - j + N) % N; if (zone[q] === 'g') zone[q] = 'y'; }
  }
  computeZones();
  function updateLine() {
    const mode = LINE_MODES[state.lineMode];
    lineMesh.visible = mode !== 'OFF' && state.phase !== 'menu';
    if (!lineMesh.visible) return;
    const N = track.N, v = sim.speed, aB = brakeDecel(sim.setup, v);
    for (let ii = 0; ii <= N; ii++) {
      const i = ii % N, ahead = ((i - sim.idx + N) % N) * track.ds;
      let c = zone[i];
      if (ahead < 300) {
        const vt = RL.v[i], need = (v * v - vt * vt) / (2 * Math.max(ahead, 1));
        if (need > 0.85 * aB) c = 'r'; else if (c === 'r' && need < 0.3 * aB) c = 'y';
      }
      const a = (mode === 'BRAKING' && c === 'g') || ahead > track.L - 10 ? 0 : 0.72, col = LCOL[c];
      for (let o = ii * 8; o < ii * 8 + 8; o += 4) { lineCol[o] = col[0]; lineCol[o + 1] = col[1]; lineCol[o + 2] = col[2]; lineCol[o + 3] = a; }
    }
    lineGeo.attributes.color.needsUpdate = true;
  }

  // barriers: tecpro blocks + catch fence
  const wallTex = canvasTex(256, 64, (x, w, h) => {
    if (monza) {
      x.fillStyle = '#aeb4b3'; x.fillRect(0, 0, w, h);
      for (let j = 0; j < 3; j++) { x.fillStyle = '#d4d7d3'; x.fillRect(0, j * 21 + 3, w, 7); x.fillStyle = '#6b7270'; x.fillRect(0, j * 21 + 14, w, 5); }
      x.fillStyle = '#555d59'; for (let j = 0; j < 4; j++) x.fillRect(j * 64 + 30, 0, 2, h);
      return;
    }
    for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#e8ecef' : '#1d4fa3'; x.fillRect(i * w / 4, 0, w / 4, h); }
    x.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 0; i < 4; i++) x.fillRect(i * w / 4, 0, 2, h);
  });
  const fenceTex = canvasTex(64, 64, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.strokeStyle = 'rgba(200,205,210,0.9)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(0, 0); x.lineTo(w, h); x.moveTo(w, 0); x.lineTo(0, h); x.stroke();
  });
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, bumpMap:monza?wallTex:null, bumpScale:0.012, roughness: monza?0.47:0.7, metalness:monza?0.65:0, side: THREE.DoubleSide });
  const fenceMat = new THREE.MeshStandardMaterial({ map: fenceTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6 });
  fenceTex.repeat.set(monza ? 32 : 30, monza ? 12 : 1);
  if (monza) fenceMat.color.setHex(0x727d76);
  for (const [arr, sgn] of [[track.wallP, 1], [track.wallM, -1]]) {
    const wall = new THREE.Mesh(ribbon(track, i => sgn * arr[i], null, 0, 4, null, 1.0), wallMat); wall.castShadow = true; wall.receiveShadow = true; scene.add(wall);
    scene.add(new THREE.Mesh(ribbon(track, i => sgn * (arr[i] + 0.6), null, 1.0, 1.2, null, 4.2), fenceMat));
  }

  // start/finish line, gantry, grandstands, pit building
  const startI = 0, snx = -track.tz[startI], snz = track.tx[startI], heading = Math.atan2(track.tz[startI], track.tx[startI]);
  const checker = canvasTex(256, 32, (x, w, h) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f5f5f5'; x.fillRect(i * 16, j * 16, 16, 16); } });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(1.2, hw * 2), new THREE.MeshStandardMaterial({ map: checker, roughness: 0.7 }));
  line.rotation.set(-Math.PI / 2, 0, -heading + Math.PI / 2); line.material.map.rotation = Math.PI / 2; line.material.map.center.set(0.5, 0.5);
  line.position.set(track.px[0], 0.015, track.pz[0]); line.rotation.order = 'YXZ'; line.rotation.set(-Math.PI / 2, -heading, 0, 'YXZ');
  scene.add(line);
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.5, metalness: 0.6 });
  const gantry = new THREE.Group();
  const post = new THREE.BoxGeometry(0.6, 7.5, 0.6);
  for (const sgn of [1, -1]) { const p = new THREE.Mesh(post, darkMat); p.position.set(0, 3.75, sgn * (hw + 2)); p.castShadow = true; gantry.add(p); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.4, hw * 2 + 5), darkMat); beam.position.y = 7.2; beam.castShadow = true; gantry.add(beam);
  const lightMats = [];
  for (let i = 0; i < 5; i++) {
    const m = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff1a0a, emissiveIntensity: 0 });
    for (const row of [0.3, -0.3]) { const b = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20), m); b.position.set(-0.52, 7.2 + row, (i - 2) * 0.9); b.rotation.y = -Math.PI / 2; gantry.add(b); }
    lightMats.push(m);
  }
  gantry.position.set(track.px[0], 0, track.pz[0]); gantry.rotation.y = -heading; scene.add(gantry);

  // one row of seated spectators, about 0.73 m each: big enough shapes that mip-mapping blends them instead of sparkling
  const crowdTex = canvasTex(512, 64, (x, w, h) => {
    x.fillStyle = '#23262c'; x.fillRect(0, 0, w, h);
    const shirts = monza ? ['#bd231b','#e33b25','#a32120','#d32d20','#f1e3d0','#272b2a'] : ['#c9412b', '#e0b548', '#e9e9e4', '#2b62c0', '#e87424', '#2a2a2e', '#cfc7b6', '#2f9456', '#7a3fa0'], skin = ['#e8b894', '#c98f68', '#8d5a3b', '#f1cfb4'];
    for (let c = 0; c < 64; c++) {
      if (Math.random() < 0.07) continue; // empty seat
      const cx = c * 8 + 4;
      x.fillStyle = shirts[(Math.random() * shirts.length) | 0]; x.fillRect(cx - 3, 26, 6, 38);
      x.fillStyle = skin[(Math.random() * skin.length) | 0]; x.beginPath(); x.arc(cx, 18, 3.2, 0, TAU); x.fill();
    }
  }, [3, 1]);
  const standMat = new THREE.MeshStandardMaterial({ map: crowdTex, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.4, metalness: 0.5 });
  function placeAlong(s, d, mesh, yRot = 0) {
    const i = Math.round(s / track.ds) % track.N, nx = -track.tz[i], nz = track.tx[i];
    mesh.position.set(track.px[i] + nx * d, mesh.position.y, track.pz[i] + nz * d);
    mesh.rotation.y = -Math.atan2(track.tz[i], track.tx[i]) + yRot; scene.add(mesh); return mesh;
  }
  if (!monza) { // four grandstands on the start straight: 40 terrace steps and 4 roofs, two draw calls
    const spots = [track.L - 420, track.L - 260, 80, 240], dummy = new THREE.Object3D(), base = new THREE.Object3D();
    const steps = new THREE.InstancedMesh(new THREE.BoxGeometry(140, 1.0, 1.6), standMat, spots.length * 10);
    const roofs = new THREE.InstancedMesh(new THREE.BoxGeometry(142, 0.4, 20), roofMat, spots.length);
    base.add(dummy);
    spots.forEach((sp, k) => {
      const i = Math.round(sp / track.ds) % track.N, d = -(track.wallM[i] + 6);
      base.position.set(track.px[i] - track.tz[i] * d, 0, track.pz[i] + track.tx[i] * d); base.rotation.y = -Math.atan2(track.tz[i], track.tx[i]);
      for (let r = 0; r < 10; r++) { dummy.position.set(0, 0.5 + r, -r * 1.6); base.updateMatrixWorld(true); steps.setMatrixAt(k * 10 + r, dummy.matrixWorld); }
      dummy.position.set(0, 14, -8); base.updateMatrixWorld(true); roofs.setMatrixAt(k, dummy.matrixWorld);
    });
    steps.castShadow = steps.receiveShadow = roofs.castShadow = true; scene.add(steps, roofs);
  }
  if (!monza) {
  const pitTex = canvasTex(512, 128, (x, w, h) => {
    x.fillStyle = '#e9ebee'; x.fillRect(0, 0, w, h); x.fillStyle = '#1e2a38';
    for (let i = 0; i < 32; i++) { x.fillRect(i * 16 + 2, 12, 12, 40); x.fillRect(i * 16 + 2, 70, 12, 40); }
  }, [6, 1]);
  const pit = new THREE.Mesh(new THREE.BoxGeometry(380, 12, 18), [new THREE.MeshStandardMaterial({ map: pitTex, roughness: 0.5 }), new THREE.MeshStandardMaterial({ map: pitTex, roughness: 0.5 }), roofMat, roofMat, new THREE.MeshStandardMaterial({ map: pitTex }), new THREE.MeshStandardMaterial({ map: pitTex })]);
  pit.position.y = 6; pit.castShadow = true; pit.receiveShadow = true;
  placeAlong(60, track.wallP[30] + 22, pit);
  const pitLane = new THREE.Mesh(new THREE.PlaneGeometry(420, 14), asphaltMat); pitLane.rotation.x = -Math.PI / 2; pitLane.position.y = 0.004;
  placeAlong(60, track.wallP[30] + 8, pitLane);
  }

  if (monza) {
    const landmarks = new THREE.Group(); landmarks.name = 'monza-landmarks'; scene.add(landmarks);
    const concrete = new THREE.MeshStandardMaterial({ color: 0xc2c2b8, roughness: 0.92 });
    const white = new THREE.MeshStandardMaterial({ color: 0xe5e5df, roughness: 0.7 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x344f58, roughness: 0.22, metalness: 0.5 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x73817e, roughness: 0.5, metalness: 0.65 });
    const green = new THREE.MeshStandardMaterial({ color: 0x176a4a, roughness: 0.8 });
    const red = new THREE.MeshStandardMaterial({ color: 0xc63227, roughness: 0.8 });
    const yellow = new THREE.MeshStandardMaterial({ color: 0xe6bd31, roughness: 0.8 });
    const batches = new Map(), unitBox = new THREE.BoxGeometry(1, 1, 1), dummy = new THREE.Object3D();
    const site = (s, d, name) => { const g = placeAlong((s + track.L) % track.L, d, new THREE.Group()); g.name = name; landmarks.add(g); g.updateMatrixWorld(true); return g; };
    const box = (g, w, h, depth, x, y, z, mat, roll = 0) => {
      dummy.position.set(x,y,z); dummy.rotation.set(0,0,roll); dummy.scale.set(w,h,depth); dummy.updateMatrix();
      if (!batches.has(mat)) batches.set(mat, []);
      batches.get(mat).push(g.matrixWorld.clone().multiply(dummy.matrix));
    };
    const sign = (g, text, width, height, x, y, z, yaw, bg = '#135c40') => {
      const tex = canvasTex(1024,128,(c,w,h) => { c.fillStyle=bg; c.fillRect(0,0,w,h); c.fillStyle='#f3f1de'; c.font='bold 76px sans-serif'; c.textAlign='center'; c.textBaseline='middle'; c.fillText(text,w/2,h/2); });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(width,height), new THREE.MeshStandardMaterial({map:tex,roughness:0.8,side:THREE.DoubleSide}));
      m.position.set(x,y,z); m.rotation.y=yaw; g.add(m);
    };
    // Pit garages, glazed hospitality floors and the long white roof trusses visible over the pit wall.
    const p = site(80,32,'monza-pits');
    box(p,390,4.5,20,0,2.25,0,concrete); box(p,390,5.6,17,0,7.3,1,glass);
    for (const y of [4.5,7.4,10.2]) box(p,396,0.4,22,0,y,0,white);
    for (let x=-186; x<=186; x+=12) {
      box(p,10.4,3.3,0.2,x,1.9,-10.1,darkMat); box(p,0.26,9.7,0.3,x,5.2,-9.9,steel);
      box(p,0.24,1.8,23,x,11.3,0,white); box(p,11.8,0.2,0.2,x,12.1,-11,white);
      box(p,0.2,0.2,23,x,12.1,0,white);
    }
    const tower = site(305,35,'monza-race-control');
    box(tower,30,13,24,0,6.5,0,glass);
    for (const y of [3.5,7,10.5,13]) box(tower,35,0.5,28,0,y,0,white);
    box(tower,38,0.5,32,0,15,0,roofMat);
    // Podium projects towards the straight, with its circular canopy and Italian flag panel.
    const podium = site(-145,21,'monza-podium');
    box(podium,22,1.0,14,0,6.4,0,white); box(podium,2,6.4,4,0,3.2,2,concrete);
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(10,10,0.45,40),white); canopy.position.set(0,11,0); podium.add(canopy);
    for (const x of [-8,8]) box(podium,0.2,4.2,0.2,x,8.8,3,steel);
    for (const [x,mat] of [[-6,green],[0,white],[6,red]]) box(podium,6,3,0.18,x,8.5,4,mat);
    sign(podium,'MONZA',15,1.6,0,6.5,-7.1,0,'#222b2a');
    const lane = site(80,15.5,'monza-pit-lane');
    box(lane,430,0.035,12.6,0,0.018,0,asphaltMat);
    box(lane,430,0.04,0.16,0,0.04,-5.8,white); box(lane,430,0.04,0.15,0,0.04,3.7,yellow);
    // Grid boxes and pit-wall consoles give a useful scale at eye level.
    for (let n=0;n<22;n++) {
      const g=site(-18-n*8,(n%2 ? -1 : 1)*3,'monza-grid');
      box(g,0.12,0.025,2.1,0,0.025,0,white);
      for (const z of [-1,1]) box(g,2.5,0.025,0.12,1.2,0.025,z,white);
    }
    for (let s=-70;s<240;s+=28) {
      const g=site(s,10.7,'monza-pit-wall'); box(g,5.5,1.8,1.5,0,1.8,0,darkMat); box(g,6.5,0.15,3,0,3,0,white);
    }
    const grandstand = (s, side, length, rows, covered, name) => {
      const i=Math.round(((s+track.L)%track.L)/track.ds)%track.N;
      const d=side*((side>0?track.wallP[i]:track.wallM[i])+7), g=site(s,d,name);
      for (let r=0;r<rows;r++) box(g,length,0.8,1.25,0,1+r*0.72,side*r*1.25,standMat);
      for (let x=-length/2+4;x<length/2;x+=14) {
        box(g,0.23,rows*0.85+3,0.23,x,(rows*0.85+3)/2,side*(rows*1.25-1),steel);
        if (covered) box(g,0.18,0.3,rows*1.25+4,x,rows*0.85+3,side*rows*0.6,steel);
      }
      if (covered) box(g,length+3,0.3,rows*1.25+5,0,rows*0.85+3.3,side*rows*0.6,roofMat);
      // Dense red sections and tricolour banners seen from the circuit.
      for (let x=-length/2+6;x<length/2;x+=24) {
        for (const [dx,mat] of [[-2,green],[0,white],[2,red]]) box(g,2,1.4,0.12,x+dx,2.2,-side*0.8,mat);
      }
    };
    for (const s of [-250,-65,130,330,540]) grandstand(s,-1,150,16,true,'monza-centrale');
    for (const [s,side,len,rows] of [[820,-1,95,12],[1100,-1,85,10],[2070,1,90,11],[2530,-1,80,9],[3950,-1,95,12],[4200,-1,100,12],[4960,-1,120,14],[5370,-1,110,12]]) grandstand(s,side,len,rows,false,'monza-corner-stand');
    // Serraglio's old-oval overpass: a low concrete opening followed by a steel footbridge.
    const bridge = site(3370,0,'monza-serraglio-overpass');
    box(bridge,9,1.2,49,0,7.2,0,concrete);
    for (const side of [-1,1]) { box(bridge,11,6.6,3,0,3.3,side*20,concrete); box(bridge,0.3,1.2,49,side*4.4,8.4,0,steel); }
    const footbridge = site(3760,0,'monza-ascari-footbridge');
    box(footbridge,3.2,0.5,48,0,7.3,0,steel);
    for (const x of [-1.5,1.5]) { box(footbridge,0.12,2.4,48,x,8.6,0,steel); }
    for (const side of [-1,1]) box(footbridge,1.2,7.2,1.2,0,3.6,side*21,concrete);
    for (const [s,text] of [[710,'AUTODROMO NAZIONALE MONZA'],[1960,'MONZA  ·  LA VELOCITÀ'],[3870,'VARIANTE ASCARI'],[4840,'CURVA ALBORETO']]) {
      const g=site(s,0,'monza-banner-bridge');
      for (const d of [-19,19]) box(g,0.4,8,0.4,0,4,d,steel);
      box(g,0.6,1.8,39,0,8,0,green); sign(g,text,36,1.6,-0.32,8,0,-Math.PI/2);
    }
    // Paved escape lanes at the two chicanes, with offset bollards rather than a solid obstruction.
    for (const [s,side] of [[925,-1],[2140,1]]) {
      const g=site(s,side*19,'monza-escape'); box(g,110,0.03,17,0,0.02,0,asphaltMat);
      for (let n=0;n<4;n++) { box(g,0.6,1,0.6,-22+n*13,0.5,(n%2?1:-1)*3,yellow); }
    }
    for (const [mat,matrices] of batches) {
      const m=new THREE.InstancedMesh(unitBox,mat,matrices.length); m.name='monza-structure';
      matrices.forEach((matrix,i)=>m.setMatrixAt(i,matrix)); m.castShadow=m.receiveShadow=true; landmarks.add(m);
    }
    // Fence uprights share a draw call; the mesh above retains its open view into the woods.
    const uprights=[];
    for (let i=0;i<track.N;i+=3) for (const side of [-1,1]) {
      const d=side*((side>0?track.wallP[i]:track.wallM[i])+0.65);
      dummy.position.set(track.px[i]-track.tz[i]*d,2.1,track.pz[i]+track.tx[i]*d); dummy.rotation.set(0,0,0); dummy.scale.set(0.09,4.2,0.09); dummy.updateMatrix(); uprights.push(dummy.matrix.clone());
    }
    const posts=new THREE.InstancedMesh(unitBox,steel,uprights.length); posts.name='monza-fence-posts'; uprights.forEach((m,i)=>posts.setMatrixAt(i,m)); landmarks.add(posts);
  }

  { // trackside furniture
    const N = track.N, at = (i, d, y, o) => { o.position.set(track.px[i] - track.tz[i] * d, y, track.pz[i] + track.tx[i] * d); return o; };
    const o3 = new THREE.Object3D(), put = (mesh, k, i, d, y, yaw) => { at(i, d, y, o3).rotation.y = yaw; o3.updateMatrix(); mesh.setMatrixAt(k, o3.matrix); };
    const faceBack = (i) => Math.atan2(-track.tx[i], -track.tz[i]); // a plane turned to face oncoming cars
    // braking boards: 300/200/100 m before the turn-in of every big stop, on the outside of the corner
    const stops = [];
    for (let i = 0; i < N; i++) {
      if (zone[i] !== 'r' || zone[(i - 1 + N) % N] === 'r') continue;
      let j = i; while (zone[j % N] === 'r' && j - i < N) j++;
      if (RL.v[i] - RL.v[j % N] > 22) stops.push(j % N);
    }
    const signTex = (txt) => canvasTex(128, 96, (x, w, h) => { x.fillStyle = '#f4f4f0'; x.fillRect(0, 0, w, h); x.fillStyle = '#111'; x.font = 'bold 68px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, w / 2, h / 2 + 4); });
    const boardG = new THREE.PlaneGeometry(1.5, 1.1), posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 1.0, 0.1), darkMat, stops.length * 3);
    (monza ? [50, 100, 150] : [100, 200, 300]).forEach((dist, n) => {
      const boards = new THREE.InstancedMesh(boardG, new THREE.MeshStandardMaterial({ map: signTex(String(dist)), roughness: 0.6, side: THREE.DoubleSide }), stops.length);
      stops.forEach((j, k) => {
        const i = (j - Math.round(dist / track.ds) + N) % N, side = track.k[(j + 8) % N] > 0 ? -1 : 1, d = side * (hw + 2.6);
        put(boards, k, i, d, 1.55, faceBack(i)); put(posts, k * 3 + n, i, d, 0.5, 0);
      });
      scene.add(boards);
    });
    scene.add(posts);
    // marshal posts: an orange hut behind the fence every 330 m, alternating sides
    const nPost = Math.floor(track.L / 330), huts = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 2.3, 1.9), new THREE.MeshStandardMaterial({ color: 0xe8641c, roughness: 0.7 }), nPost);
    const hutRoofs = new THREE.InstancedMesh(new THREE.BoxGeometry(3.1, 0.14, 2.4), roofMat, nPost);
    for (let k = 0; k < nPost; k++) {
      const i = Math.round((k + 0.5) * 330 / track.ds) % N, sgn = k % 2 ? 1 : -1, d = sgn * ((sgn > 0 ? track.wallP[i] : track.wallM[i]) + 3), yaw = -Math.atan2(track.tz[i], track.tx[i]);
      put(huts, k, i, d, 1.15, yaw); put(hutRoofs, k, i, d, 2.37, yaw);
    }
    huts.castShadow = true; scene.add(huts, hutRoofs);
    // advertising hoardings above the barrier on the straights; every brand is made up
    const brands = monza ? [['PIRELLI', '#e6ce21', '#b72524'], ['ROLEX', '#07583c', '#e2c472'], ['QATAR AIRWAYS', '#74233b', '#ffffff'], ['aramco', '#21795d', '#ffffff']] : [['VANTREL OILS', '#0f3d8c', '#ffffff'], ['LUMARA ENERGY', '#f2c230', '#141414'], ['KORVEX TOOLS', '#c8251d', '#ffffff'], ['TALVIO AIR', '#f1f1ee', '#0c6b5a']];
    const slots = brands.map(() => []);
    for (const sgn of [1, -1]) for (let i = 3, n = 0; i < N; i += 7) {
      const wall = sgn > 0 ? track.wallP[i] : track.wallM[i];
      if (track.corner[i] || track.corner[(i + 6) % N] || track.corner[(i - 6 + N) % N] || wall > RUNOFF[0] + 1) continue;
      const brand = monza ? (i*track.ds<650 || i*track.ds>track.L-400 ? sgn>0 ? 3 : 2 : Math.floor(i*track.ds/350)%2) : (n++ + (sgn > 0 ? 0 : 2)) % brands.length;
      slots[brand].push([i, sgn * (wall + 0.15), -Math.atan2(track.tz[i], track.tx[i]) + (sgn > 0 ? Math.PI : 0)]);
    }
    const adG = new THREE.PlaneGeometry(13, 1.15);
    brands.forEach(([name, bg, fg], b) => {
      const tex = canvasTex(512, 48, (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.font = 'bold 34px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, w / 2, h / 2 + 2); });
      const ads = new THREE.InstancedMesh(adG, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }), slots[b].length);
      slots[b].forEach(([i, d, yaw], k) => put(ads, k, i, d, 1.6, yaw));
      scene.add(ads);
    });
  }

  // ---------------- Surroundings: trees, scrub, rocks, far mountains, a town ----------------
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let i = 0; i < track.N; i++) { minX = Math.min(minX, track.px[i]); maxX = Math.max(maxX, track.px[i]); minZ = Math.min(minZ, track.pz[i]); maxZ = Math.max(maxZ, track.pz[i]); }
  // How far a spot is beyond the barrier there (negative: on the circuit's own ground). Along the start straight the pit
  // building and the grandstands stand behind the barrier, so nothing grows within the full runoff depth.
  let fromTrack = 0; // set by beyond(): the plain distance to the track, which the terrain height needs
  const beyond = (x, z) => {
    const [d, i] = nearest(x, z), side = -(x - track.px[i]) * track.tz[i] + (z - track.pz[i]) * track.tx[i], sD = i * track.ds;
    fromTrack = d; return d - (sD < 520 || sD > track.L - 560 ? RUNOFF[1] + 6 : side > 0 ? track.wallP[i] : track.wallM[i]);
  };
  const mergeG = (parts) => { // several small shapes as one geometry, so a whole kind of tree is a single instanced draw
    const P = [], Nn = [], I = [];
    for (const g of parts) {
      const o = P.length / 3, gp = g.attributes.position, gn = g.attributes.normal;
      for (let i = 0; i < gp.count; i++) { P.push(gp.getX(i), gp.getY(i), gp.getZ(i)); Nn.push(gn.getX(i), gn.getY(i), gn.getZ(i)); }
      if (g.index) for (const v of g.index.array) I.push(v + o); else for (let i = 0; i < gp.count; i++) I.push(o + i);
    }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); out.setIndex(I); return out;
  };
  const blob = (r, x, y, z, sy = 1) => { const g = new THREE.IcosahedronGeometry(r, 0); g.scale(1, sy, 1); g.translate(x, y, z); return g; };
  const cyl = (r0, r1, h) => { const g = new THREE.CylinderGeometry(r0, r1, h, 5, 1, true); g.translate(0, h / 2, 0); return g; };
  // [trunk, crown, hue from, hue range, saturation, lightness from, lightness range]
  const FLORA = {
    conifer: [cyl(0.25, 0.35, 3), mergeG([[2.9, 4.6, 4.6], [2.3, 4.2, 7.4], [1.6, 3.8, 10]].map(([r, h, y]) => { const c = new THREE.ConeGeometry(r, h, 5, 1, true); c.translate(0, y, 0); return c; })), 0.27, 0.08, 0.5, 0.1, 0.08],
    broadleaf: [cyl(0.3, 0.45, 4.6), mergeG([blob(4.2, 0, 7.6, 0, 0.85), blob(3.3, 2.2, 5.8, 1.2, 0.9), blob(3.2, -2, 6, -1.5, 0.9)]), 0.23, 0.09, 0.62, 0.1, 0.09],
    palm: [cyl(0.14, 0.24, 8), mergeG([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const c = new THREE.ConeGeometry(0.5, 4.2, 3, 1, true); c.translate(0, 2.1, 0); c.rotateZ(-(Math.PI / 2 + 0.3 + (k % 2) * 0.35)); c.rotateY(k * TAU / 8); c.translate(0, 8, 0); return c; })), 0.25, 0.06, 0.55, 0.14, 0.08],
    bush: [null, blob(1.2, 0, 0.6, 0, 0.75), W.bush[1], 0.05, W.bush[2], W.bush[3], 0.1],
    rock: [null, blob(1, 0, 0.35, 0, 0.6), 0.09, 0.03, 0.22, 0.4, 0.16],
  };
  const spots = { conifer: [], broadleaf: [], palm: [], bush: [], rock: [] };
  const kinds = Object.keys(W.trees), nTrees = Math.round(1500 + 12000 * W.forest);
  for (let t = 0, n = 0; t < 140000 && n < nTrees; t++) {
    const x = lerp(minX - 800, maxX + 800, rnd()), z = lerp(minZ - 800, maxZ + 800, rnd());
    if (inCity(x, z, 25) || (wood(x, z) > W.forest && rnd() > 0.05)) continue;
    const out = beyond(x, z); if (out < 7 || rnd() > (out < 220 ? 1 : out < 450 ? 0.5 : 0.18)) continue; // thick where it is seen from the road, thinner in the haze beyond
    let pick = rnd(), kind = kinds[0]; for (const k of kinds) { if (pick < W.trees[k]) { kind = k; break; } pick -= W.trees[k]; }
    spots[kind].push([x, z, (monza ? 1.05 : 0.7) + rnd() * 0.7, terrH(x, z, fromTrack) - 0.4]); n++;
  }
  // scrub in a band just behind the fences, and boulders scattered wider
  for (let t = 0, n = 0; t < 30000 && n < 1500 * W.bush[0]; t++) {
    const x = lerp(minX - 150, maxX + 150, rnd()), z = lerp(minZ - 150, maxZ + 150, rnd()), out = beyond(x, z);
    if (out > 4 && out < 60 && !inCity(x, z, 10)) { spots.bush.push([x, z, 0.5 + rnd() * 0.9, terrH(x, z, fromTrack) - 0.2]); n++; }
  }
  for (let t = 0, n = 0; t < 9000 && n < (W.rocks || 0); t++) {
    const x = lerp(minX - 700, maxX + 700, rnd()), z = lerp(minZ - 700, maxZ + 700, rnd()), out = beyond(x, z);
    if (out > 6 && !inCity(x, z, 10)) { spots.rock.push([x, z, 0.6 + rnd() * rnd() * 5, terrH(x, z, fromTrack) - 0.3]); n++; }
  }
  const flora = []; // instanced meshes, thinned on the lowest graphics level (see setQuality)
  const m4 = new THREE.Matrix4(), col = new THREE.Color(), v3 = new THREE.Vector3();
  for (const kind in spots) {
    const list = spots[kind], [trunkG, crownG, h0, hr, sat, l0, lr] = FLORA[kind]; if (!list.length) continue;
    const crowns = new THREE.InstancedMesh(crownG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: kind !== 'conifer', side: kind === 'palm' ? THREE.DoubleSide : THREE.FrontSide }), list.length);
    const trunks = trunkG && new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: kind === 'palm' ? 0x7a6348 : 0x4a3626, roughness: 1 }), list.length);
    list.forEach(([x, z, sc, y], i) => {
      m4.makeRotationY(rnd() * TAU).scale(v3.set(sc, sc * (0.8 + rnd() * 0.5), sc)).setPosition(x, y, z);
      crowns.setMatrixAt(i, m4); if (trunks) trunks.setMatrixAt(i, m4);
      crowns.setColorAt(i, col.setHSL(h0 + rnd() * hr, sat, l0 + rnd() * lr));
    });
    // no shadows: the shadow map only covers 45 m round the car, but an instanced mesh is drawn whole into it
    scene.add(crowns); flora.push(crowns); if (trunks) { scene.add(trunks); flora.push(trunks); }
  }
  const roadsideTrees = [];
  const woodlandChunks = [];
  let woodlandRT = null;
  if (monza && root.MONZA_TREE_GLB) {
    const data = Uint8Array.from(atob(root.MONZA_TREE_GLB), c => c.charCodeAt(0));
    new THREE.GLTFLoader().parse(data.buffer, '', gltf => {
      const source = gltf.scene;
      if (disposed) { source.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); return; }
      source.updateMatrixWorld(true);
      source.traverse(o => {
        if (!o.isMesh) return;
        const geo = o.geometry.clone().applyMatrix4(o.matrixWorld), mat = o.material;
        mat.roughness = 0.95; mat.side = THREE.DoubleSide;
        // Small leaf sprays break up the large sculpted leaves in the generated source.
        const leavesTex = canvasTex(256,256,(c,w,h) => {
          c.clearRect(0,0,w,h); c.lineWidth=2; c.strokeStyle='#5a5131'; c.beginPath(); c.moveTo(128,250); c.lineTo(128,25); c.stroke();
          for (let n=0;n<14;n++) {
            const side=n%2?1:-1, y=35+Math.floor(n/2)*28;
            c.save(); c.translate(128+side*30,y+12); c.rotate(side*0.75);
            c.fillStyle=['#38582c','#496c32','#52783a','#345027'][n%4];
            c.beginPath(); c.moveTo(0,-35);
            for (let j=1;j<=12;j++) { const a=j*Math.PI/12; c.lineTo(Math.sin(a)*(j%2?15:18),-35+70*j/12); }
            for (let j=12;j>=0;j--) { const a=j*Math.PI/12; c.lineTo(-Math.sin(a)*(j%2?15:18),-35+70*j/12); }
            c.fill(); c.strokeStyle='#718452'; c.lineWidth=1; c.beginPath(); c.moveTo(0,31); c.lineTo(0,-29); c.stroke(); c.restore();
          }
        });
        const leafMat=new THREE.MeshLambertMaterial({map:leavesTex,alphaTest:0.45,side:THREE.DoubleSide});
        const lp=[],ln=[],lu=[],li=[], sample=geo.attributes.position;
        const point=new THREE.Vector3(), normal=new THREE.Vector3(), q=new THREE.Quaternion();
        for (let n=0;n<1800;n++) {
          const v=Math.floor(rnd()*sample.count), y=sample.getY(v);
          if (y<4.1) continue;
          q.setFromEuler(new THREE.Euler((rnd()-0.5)*2.5,rnd()*TAU,rnd()*TAU));
          normal.set(0,0,1).applyQuaternion(q);
          const x=sample.getX(v)+(rnd()-0.5)*0.65, z=sample.getZ(v)+(rnd()-0.5)*0.65, base=lp.length/3;
          for (const [u,w] of [[0,0],[1,0],[0,1],[1,1]]) {
            point.set((u-0.5)*1.05,(w-0.5)*1.05,0).applyQuaternion(q);
            lp.push(x+point.x,y+point.y,z+point.z); ln.push(normal.x,normal.y,normal.z); lu.push(u,w);
          }
          li.push(base,base+1,base+2,base+1,base+3,base+2);
        }
        const leafGeo=new THREE.BufferGeometry(); leafGeo.setAttribute('position',new THREE.Float32BufferAttribute(lp,3));
        leafGeo.setAttribute('normal',new THREE.Float32BufferAttribute(ln,3)); leafGeo.setAttribute('uv',new THREE.Float32BufferAttribute(lu,2)); leafGeo.setIndex(li);
        const buckets = Array.from({length:16}, () => []);
        for (let s=0;s<track.L;s+=42) for (const side of [-1,1]) {
          const i=Math.round(s/track.ds)%track.N, d=side*((side>0?track.wallP[i]:track.wallM[i])+(s<650 || s>track.L-500 ? 70 : 11)+rnd()*9);
          const x=track.px[i]-track.tz[i]*d, z=track.pz[i]+track.tx[i]*d;
          if (beyond(x,z)<9) continue;
          const scale=0.87+rnd()*0.35;
          m4.makeRotationY(rnd()*TAU).scale(v3.set(scale,scale,scale)).setPosition(x,-0.1,z);
          buckets[Math.floor(s/track.L*16)].push(m4.clone());
        }
        buckets.forEach(matrices => {
          if (!matrices.length) return;
          const trees=new THREE.InstancedMesh(geo,mat,matrices.length); trees.name='monza-tripo-hornbeams';
          matrices.forEach((matrix,i)=>trees.setMatrixAt(i,matrix));
          trees.userData.centre=new THREE.Vector3().setFromMatrixPosition(matrices[Math.floor(matrices.length/2)]);
          trees.userData.n=matrices.length; if (state.quality===0) trees.count=Math.ceil(matrices.length*0.5);
          trees.receiveShadow=true; scene.add(trees); roadsideTrees.push(trees);
          flora.push(trees);
          const leaves=new THREE.InstancedMesh(leafGeo,leafMat,matrices.length); leaves.name='monza-leaf-sprays';
          matrices.forEach((matrix,i)=>leaves.setMatrixAt(i,matrix)); leaves.userData.centre=trees.userData.centre;
          leaves.userData.n=matrices.length; leaves.count=trees.count;
          leaves.receiveShadow=true; scene.add(leaves); roadsideTrees.push(leaves);
          flora.push(leaves);
        });
        // shortcut: the distant woodland uses crossed tree impostors; use a second source species for more botanical variety.
        const treeScene=new THREE.Scene(), treeCamera=new THREE.OrthographicCamera(-10,10,9,-9,0.1,60);
        treeScene.add(new THREE.Mesh(geo,mat),new THREE.Mesh(leafGeo,leafMat),new THREE.HemisphereLight(0xffffff,0x777777,1.5));
        treeCamera.position.set(0,8,30); treeCamera.lookAt(0,8,0);
        woodlandRT=new THREE.WebGLRenderTarget(512,512,{minFilter:THREE.LinearMipmapLinearFilter,generateMipmaps:true});
        const target=renderer.getRenderTarget(), clear=renderer.getClearColor(new THREE.Color()), alpha=renderer.getClearAlpha(), tone=renderer.toneMapping;
        renderer.toneMapping=THREE.NoToneMapping; renderer.setClearColor(0,0); renderer.setRenderTarget(woodlandRT); renderer.render(treeScene,treeCamera);
        renderer.setRenderTarget(target); renderer.setClearColor(clear,alpha); renderer.toneMapping=tone;
        const billboard=new THREE.PlaneGeometry(20,18); billboard.translate(0,8,0);
        const cross=billboard.clone(); cross.rotateY(Math.PI/2);
        // Impostors already contain the tree's diffuse shading; don't shade thousands of overlapping cards twice.
        const forestMat=woodlandMaterial=new THREE.MeshBasicMaterial({map:woodlandRT.texture,alphaTest:0.45,side:THREE.DoubleSide});
        const warmth=clamp(1-elevNow/30,0,1); forestMat.color.setRGB(1,lerp(1,0.88,warmth),lerp(1,0.7,warmth));
        const cells=new Map();
        for (const spot of spots.broadleaf) {
          const cx=Math.floor(spot[0]/180), cz=Math.floor(spot[1]/180), key=cx+','+cz;
          if (!cells.has(key)) cells.set(key,{x:(cx+0.5)*180,z:(cz+0.5)*180,spots:[],meshes:[]});
          cells.get(key).spots.push(spot);
        }
        for (const cell of cells.values()) {
          for (const geometry of [billboard,cross]) {
            const forest=new THREE.InstancedMesh(geometry,forestMat,cell.spots.length); forest.name='monza-woodland-impostors';
            cell.spots.forEach(([x,z,scale,y],i)=> { m4.makeRotationY(i*2.399).scale(v3.setScalar(scale*0.72)).setPosition(x,y,z); forest.setMatrixAt(i,m4); });
            forest.userData.n=forest.count; if (state.quality===0) forest.count=Math.ceil(forest.count*0.5);
            scene.add(forest); flora.push(forest); cell.meshes.push(forest);
          }
          woodlandChunks.push(cell);
        }
        for (const f of flora) if (f.geometry===FLORA.broadleaf[0] || f.geometry===FLORA.broadleaf[1]) f.visible=false;
        o.geometry.dispose();
      });
    }, error => console.warn('Monza roadside asset unavailable; using park woodland', error));
  }
  // far mountains: all round, or only in the direction the circuit names
  if (W.peaks) {
    const [n, lo, hi, colr, snow] = W.peaks, pk = track.peaks || { at: 0, arc: TAU };
    const hillMat = new THREE.MeshStandardMaterial({ color: colr, roughness: 1, flatShading: true }), snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f5f8, roughness: 0.9, flatShading: true });
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    for (let i = 0; i < n; i++) {
      const a = pk.at + ((i + rnd() * 0.6) / n - 0.5) * pk.arc, R = 2300 + rnd() * 600, h = lo + rnd() * (hi - lo), rad = h * (1.1 + rnd() * 0.9) + 150;
      const hill = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), hillMat); hill.rotation.y = rnd() * TAU;
      hill.position.set(cx + Math.cos(a) * R, h / 2 - 10, cz + Math.sin(a) * R); scene.add(hill);
      if (snow && h > 230) { const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.36, h * 0.36, 7), snowMat); cap.rotation.y = hill.rotation.y; cap.position.set(hill.position.x, h * 0.82 - 9.5, hill.position.z); scene.add(cap); }
    }
  }
  // a town, a village or a far skyline: boxes on a street grid, one instanced draw per building class. The windows are one
  // tiling texture; the shader repeats it by each building's own size, so floors stay floor-sized on a house and on a tower.
  if (city) {
    // [share, floors from, floors to, footprint from, to]; cell: street grid pitch; fill: share of plots built on
    const CITY = {
      town:    { cell: 38, fill: 0.84, turn: 0.35, cls: [[1, 3, 6, 17, 27]], walls: [0xc9ad7c, 0xbf9a68, 0xcbb894, 0xb5825c, 0xa99c84], roof: 0xc0502a, glass: '#39424d' },
      village: { cell: 32, fill: 0.5, turn: 0.9, cls: [[1, 2, 3, 9, 15]], walls: [0xb3a27e, 0xa3906c, 0xbdb294, 0x8f7054], roof: 0x6a5a4c, glass: '#2f3840' },
      skyline: { cell: 72, fill: 0.7, turn: 0.2, cls: [[0.72, 6, 20, 26, 44], [0.28, 30, 85, 24, 38]], walls: [0xb9c8d6, 0x9fb4c8, 0xd8dde2, 0x8fa3b5, 0xc9b79c], roof: 0x6f7780, glass: '#27445f' },
    }[city.kind];
    const lots = [], ct = Math.cos(CITY.turn), st = Math.sin(CITY.turn), nC = Math.ceil(city.r / CITY.cell);
    for (let a = -nC; a <= nC; a++) for (let b = -nC; b <= nC; b++) {
      const u = (a + (rnd() - 0.5) * 0.25) * CITY.cell, v = (b + (rnd() - 0.5) * 0.25) * CITY.cell, rr = Math.hypot(u, v) / city.r;
      if (rr > 1 || rnd() > CITY.fill * (1.15 - 0.6 * rr)) continue; // thins out towards the edge
      const x = city.x + u * ct - v * st, z = city.z + u * st + v * ct, d = trackDist(x, z); if (d < 150) continue;
      let pick = rnd(), c = CITY.cls[0]; for (const k of CITY.cls) { if (pick < k[0]) { c = k; break; } pick -= k[0]; }
      const tall = 1 - 0.55 * rr; // the middle stands highest
      lots.push([x, terrH(x, z, d) - 3, z, lerp(c[3], c[4], rnd()), 3 + 3.2 * Math.round(lerp(c[1], c[2], rnd() * rnd()) * (c[2] > 25 ? tall : 1)), lerp(c[3], c[4], rnd())]);
    }
    const winTex = canvasTex(64, 64, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = CITY.glass; for (const wx of [8, 40]) x.fillRect(wx, 14, 17, 30); });
    const wallMat2 = new THREE.MeshStandardMaterial({ map: winTex, roughness: 0.75 }), roofMat2 = new THREE.MeshStandardMaterial({ color: CITY.roof, roughness: 0.9 });
    wallMat2.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_INSTANCING\n\tvUv *= vec2( max( 1.0, floor( length( instanceMatrix[ 0 ].xyz ) / 5.0 ) ), max( 1.0, floor( length( instanceMatrix[ 1 ].xyz ) / 3.2 ) ) );\n#endif'); };
    const boxG = new THREE.BoxGeometry(1, 1, 1); boxG.translate(0, 0.5, 0);
    const town = new THREE.InstancedMesh(boxG, [wallMat2, wallMat2, roofMat2, roofMat2, wallMat2, wallMat2], lots.length);
    lots.forEach(([x, y, z, w, h, d], i) => {
      m4.makeRotationY(-CITY.turn).scale(v3.set(w, h + 3, d)).setPosition(x, y, z); town.setMatrixAt(i, m4);
      town.setColorAt(i, col.setHex(CITY.walls[Math.floor(rnd() * CITY.walls.length)]));
    });
    scene.add(town);
  }

  // car
  const car = new THREE.Group(); car.name = 'player-car'; scene.add(car);
  // Cut the four wheels out of the single Tripo mesh so the fronts can steer and all four can roll.
  // ponytail: hub positions were measured from this particular Tripo mesh (raw model units: x, y, radius, inner |z|);
  // a regenerated car needs new numbers, and the split quietly does nothing if a wheel comes out empty.
  // [hub x, hub y, cut radius, inner z]. The cut radius is the tyre's own (81.5 mm front, 85.5 mm rear in model units) plus half a millimetre:
  // at 84 / 88 it also took slivers of the bodywork beside each wheel, which then span round with it.
  // The last value is the inner z for the tyre itself (radius over 62 mm): the rear tread starts at z = 97 mm, well inboard of the
  // hub cut, and leaving that band on the body tore the tyre into a still half and a spinning half.
  const WHEEL_DEFS = [[0.305, -0.057, 0.082, 0.135, 0.135], [-0.295, -0.053, 0.086, 0.125, 0.096]];
  let wheels = [];
  const wheelsOf = (group) => { const out = []; group.traverse(o => { if (o.userData.wheel !== undefined) out.push({ steer: o, spin: o.children[0], glow: o.children[1], w: o.userData.wheel, radius: o.userData.radius || CAR.R }); }); return out; };
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xff5a10, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  function splitWheels(root) {
    root.traverse(o => {
      if (!o.isMesh || !o.geometry.index || o.userData.split) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index.array;
      const which = (vi) => {
        const x = pos.getX(vi), y = pos.getY(vi), z = pos.getZ(vi);
        for (let d = 0; d < 2; d++) { const [cx, cy, r, inner, tread] = WHEEL_DEFS[d], q = (x - cx) ** 2 + (y - cy) ** 2; if (q <= r * r && Math.abs(z) >= (q > 0.062 * 0.062 ? tread : inner)) return d * 2 + (z > 0 ? 0 : 1); }
        return -1;
      };
      const body = [], parts = [[], [], [], []]; // sim wheel order: front +z, front -z, rear +z, rear -z
      for (let t = 0; t < idx.length; t += 3) {
        const a = which(idx[t]);
        if (a >= 0 && a === which(idx[t + 1]) && a === which(idx[t + 2])) parts[a].push(idx[t], idx[t + 1], idx[t + 2]);
        else body.push(idx[t], idx[t + 1], idx[t + 2]);
      }
      if (parts.some(q => q.length < 300)) return;
      g.setIndex(body); o.userData.split = true;
      parts.forEach((tris, w) => {
        const wg = new THREE.BufferGeometry();
        for (const k in g.attributes) wg.setAttribute(k, g.attributes[k]);
        wg.setIndex(tris);
        let cz = 0; for (const vi of tris) cz += pos.getZ(vi); cz /= tris.length;
        const [cx, cy] = WHEEL_DEFS[w < 2 ? 0 : 1];
        const steer = new THREE.Group(), spin = new THREE.Group(), mesh = new THREE.Mesh(wg, o.material);
        steer.position.set(cx, cy, cz); mesh.position.set(-cx, -cy, -cz); mesh.castShadow = true; mesh.userData.split = true;
        steer.add(spin); spin.add(mesh); o.add(steer); steer.userData.wheel = w;
        // brake disc glow: a ring just proud of the wheel's outer face, lit by disc temperature
        let zo = 0; for (const vi of tris) zo = Math.max(zo, Math.abs(pos.getZ(vi)));
        const r = WHEEL_DEFS[w < 2 ? 0 : 1][2], glow = new THREE.Mesh(new THREE.RingGeometry(r * 0.2, r * 0.44, 28), glowMat.clone());
        glow.position.z = Math.sign(cz) * (zo + 0.0015) - cz; glow.userData.glow = true; glow.visible = false; steer.add(glow);
      });
    });
  }
  let carReady = false, rigPaint = null, handPaint = null, teamId = teamDef(opts.team)[0], carError = '';
  let teamPov = null, povReady = true, povError = '';
  let playerCar = null;
  const carAssets = new Map();
  function disposeCarTemplate(model) {
    const geometries = new Set(), materials = new Set(), textures = new Set(), skeletons = new Set();
    model.traverse(o => { if (o.geometry) geometries.add(o.geometry); if (o.skeleton) skeletons.add(o.skeleton); for (const m of [].concat(o.material || [])) materials.add(m); });
    for (const m of materials) for (const value of Object.values(m)) if (value && value.isTexture) textures.add(value);
    for (const g of geometries) g.dispose();
    for (const s of skeletons) s.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) { t.dispose(); if (t.image && typeof t.image.close === 'function') t.image.close(); }
  }
  async function loadCarTemplate(id, signal) {
    const entry = id === 'apex' ? null : root.APEX_TEAM_CARS && root.APEX_TEAM_CARS[id];
    let buffer;
    if (id === 'apex') {
      if (!root.APEX_CAR_B64) throw Error('Original Apex model is missing');
      buffer = Uint8Array.from(atob(root.APEX_CAR_B64), c => c.charCodeAt(0)).buffer;
    } else {
      if (!entry) throw Error('Team model catalog is missing');
      const response = await fetch(entry.url, { signal });
      if (!response.ok) throw Error('Model HTTP ' + response.status);
      buffer = await response.arrayBuffer();
    }
    return new Promise((resolve, reject) => new THREE.GLTFLoader().parse(buffer, '', gltf => {
      const m = gltf.scene;
      try {
        let model = m;
        if (id === 'apex') {
          m.updateMatrixWorld(true);
          let box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3());
          if (size.z > size.x) m.rotation.y = Math.PI / 2;
          m.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(m); box.getSize(size);
          let hiFront = -1e9, hiRear = -1e9; const v = new THREE.Vector3();
          m.traverse(o => {
            if (!o.isMesh) return; const p = o.geometry.attributes.position;
            for (let i = 0; i < p.count; i += 7) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); const u = (v.x - box.min.x) / size.x; if (u > .85) hiFront = Math.max(hiFront, v.y); if (u < .15) hiRear = Math.max(hiRear, v.y); }
          });
          if (hiFront > hiRear) m.rotation.y += Math.PI;
          m.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(m);
          const wrap = new THREE.Group(), centre = box.getCenter(new THREE.Vector3()); wrap.add(m); wrap.scale.setScalar(5.6 / box.getSize(new THREE.Vector3()).x);
          m.position.set(-centre.x, -box.min.y, -centre.z);
          m.traverse(o => { if (o.isMesh && o.material) { o.material.envMapIntensity = .65; o.material.metalness = .06; if (o.material.normalScale) o.material.normalScale.setScalar(.45); } });
          splitWheels(m);
          // Put the original body's wheels beside its render mesh, so hiding the body leaves their hierarchy intact.
          const bodies = []; m.traverse(o => { if (o.isMesh && o.children.some(c => c.userData.wheel !== undefined)) bodies.push(o); });
          for (const body of bodies) {
            const frame = new THREE.Group(), parent = body.parent, wheelNodes = body.children.filter(c => c.userData.wheel !== undefined);
            frame.position.copy(body.position); frame.quaternion.copy(body.quaternion); frame.scale.copy(body.scale); parent.add(frame); frame.add(body);
            body.position.set(0, 0, 0); body.quaternion.identity(); body.scale.set(1, 1, 1); body.updateMatrix(); body.userData.carBody = true;
            for (const node of wheelNodes) frame.add(node);
          }
          model = wrap;
        } else {
          if (!m.getObjectByName(entry.root)) throw Error('Wrong team model');
          const body = m.getObjectByName('body'); if (!body || !body.isMesh) throw Error('Body mesh missing');
          body.userData.carBody = true;
          let triangles = 0; m.traverse(o => { if (o.isMesh) triangles += o.geometry.index.count / 3; });
          if (triangles !== entry.triangles) throw Error('Model triangle count differs');
          const nodes = []; m.traverse(o => { if (o.userData.wheel !== undefined) nodes.push(o); });
          if (nodes.length !== 4 || new Set(nodes.map(o => o.userData.wheel)).size !== 4) throw Error('Four wheel assemblies required');
          for (const node of nodes) {
            const w = node.userData.wheel, pivot = entry.wheels[w];
            if (!pivot || node.position.distanceTo(new THREE.Vector3(...pivot.position)) > 1e-5 || !node.children[0]) throw Error('Wheel pivot differs');
            node.userData.radius = pivot.radius;
            const glow = new THREE.Mesh(new THREE.RingGeometry(pivot.radius * .26, pivot.radius * .47, 28), glowMat.clone());
            glow.position.z = -Math.sign(node.position.z) * (pivot.width / 2 + .003); glow.userData.glow = true; glow.visible = false; node.add(glow);
          }
        }
        model.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(model);
        if (![...bounds.min.toArray(), ...bounds.max.toArray()].every(Number.isFinite) || wheelsOf(model).length !== 4) throw Error('Invalid model geometry');
        model.userData.modelTeam = id; model.userData.modelSha = entry ? entry.sha256 : 'original-apex';
        applyPaintSupportRuntime(model,entry,gltf.animations||[]);
        if(entry && entry.wheelPresentation){
          model.userData.wheelPresentation=JSON.parse(JSON.stringify(entry.wheelPresentation));
          if(!hasReviewedWheelPolicy(model))throw Error('Unqualified complete-wheel presentation');
        }
        model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        resolve(model);
      } catch (error) { disposeCarTemplate(m); reject(error); }
    }, reject));
  }
  function acquireCar(id) {
    let asset = carAssets.get(id);
    if (!asset) {
      asset = { users: 0, model: null, controller: new AbortController() }; carAssets.set(id, asset);
      asset.promise = loadCarTemplate(id, asset.controller.signal).then(model => {
        asset.model = model;
        if (!asset.users) { disposeCarTemplate(model); asset.model = null; }
        return model;
      }).catch(error => { if (carAssets.get(id) === asset) carAssets.delete(id); throw error; });
    }
    asset.users++;
    let released = false;
    return { promise: asset.promise, release() {
      if (released) return; released = true;
      if (--asset.users === 0) {
        if (carAssets.get(id) === asset) carAssets.delete(id);
        asset.controller.abort();
        if (asset.model) { disposeCarTemplate(asset.model); asset.model = null; }
      }
    } };
  }
const REVIEWED_COMPLETE_WHEEL_POLICY={"schema":1,"policy":"mclaren-complete-wheels-dry-v1","modelSha256":"39686dd19a6fb4bb93eba9b59fa435b66b06829870619a293a63bf8787637c6a","maskPngSha256":"86f7c0463f12d60a635b2a75f4427efed86a9a24864768e4bcd4d34819b7b28f","suspensionProfile":"mclaren-inferred-source-hub-v1","aiCompound":"own-sim","wetCockpit":"shared-proxies"};
const MCLAREN_FRONT_AERO_SHA="7809f11cc57486539a1d319650eeb5ae8189b96c065c6f820a4e448023830741";
const FERRARI_ROAD_WHEELS_SHA="346d6ae107ce5157a9ab66406b2336a05126718676825d3ab1f8ce5b8d6bc1dc";
const FERRARI_REAR_AERO_SHA="68535f5026991d13555e07b692cbd107cc9d22526bd27456d27c34b0aae731e3";
const FERRARI_REAR_AERO_POV_SHA="f8cca03f9090bc2695c7d381ffd8a6d6904045ad8d62ae98391122a2e24e33da";
const FERRARI_FLANKS_SHA="c28434495ec3bb7361a4f289200d49fd546b81994137d53fca91d869950393a9";
const FERRARI_FLANKS_POV_SHA="405ccedfb80b06c0f1a6026a004c37f9581933adcd1a9b40d98646a93addf26a";
const FERRARI_COVER_SHA="354abfaef0a9dc06a20637a6d02afcda93984d9c2087c7dacb453d0bd2a51cbf";
const FERRARI_COVER_POV_SHA="2ec4fb6f5e5d638aefc4c2cc46fe86522e6ed475a0ca1eb85f5071b4ef8f176a";
const FERRARI_ROAD_WHEELS_MATERIAL="SF-26 BBS rims and Pirelli road tyres";
const ASTON_ROAD_WHEELS_SHA="0e1f04de12670dd9c7d02b82132e496e14d082f7e66d8320e8686d1ce4b8df03";
const ASTON_ROAD_WHEELS_MATERIAL="AMR26 Melbourne Pirelli tyres and CELSIUS covers";
const CADILLAC_ROAD_WHEELS_SHA="00c462d3c3e92c3d4b0abf1598afe37fdc27309d0c7cd4fcf293e5858f04061a";
const CADILLAC_MELBOURNE_FLANKS_SHA="c2c1bbc618cd4f5555cbbcdd865f352e43281104ea420769b1a67052f1e32a78";
const CADILLAC_MELBOURNE_FLANKS_COCKPIT_SHA="061e75c150c0b7ea40258e7eaf8950fdcff7b46b260eecdde44b3f5af39d1b67";
const CADILLAC_MELBOURNE_RIGHT_SIDE_SHA="433733e7cb462d4a131aa64b69400119bff117b3eccd65000da7220d9f2fdd8e";
const CADILLAC_MELBOURNE_COCKPIT_FINISH_SHA="b6a2f9c7af9af9e782f2b5571e551b07b451adb1babb26bb63220971bdf32ee3";
const CADILLAC_BAHRAIN_WHEEL_FINISH_SHA="d5ec9b953c0adf7b96b8ba7128c17a708dd28047230ec154de5a245624275381";
const CADILLAC_ROAD_WHEEL_REVISIONS=[CADILLAC_ROAD_WHEELS_SHA,CADILLAC_MELBOURNE_FLANKS_SHA,CADILLAC_MELBOURNE_RIGHT_SIDE_SHA];
const CADILLAC_ROAD_WHEELS_MATERIAL="MAC-26 Melbourne wheels and Pirelli tyres";
const AUDI_ROAD_WHEELS_SHA="e1f05349b220d7bf6a27ee47ab70363c9780385ed701ae6ff09ca2f04c3417ae";
const AUDI_MELBOURNE_FLANKS_SHA="ff04e7fa1e811e2c32e58a743958b16cbe1ee2d9e50afbbfe20945a2e1f858b8";
const AUDI_MELBOURNE_FLANKS_COCKPIT_SHA="d6b48cc05d6d237a200e2a8a59ad2e2ca76986b4f6a14e5e24a0506069eea958";
const AUDI_MELBOURNE_COCKPIT_FINISH_SHA="35bb8275f72da9d2d1669fc876ae8f68a1f8955121f3152dce6ba7a35df37ae0";
const AUDI_MELBOURNE_OUTER_HALO_SHA="6b7cdf3ee046f8dd0f70d6af1ff5bdd605305e5e9338e5439d45e7bd32316024";
const AUDI_MELBOURNE_COAMING_SHA="4c5c6a5c7038fbfb34a2f20b2cee2eadb7851d37eb98cfa289f09c14c7135094";
const AUDI_ROAD_WHEEL_REVISIONS=[AUDI_ROAD_WHEELS_SHA,AUDI_MELBOURNE_FLANKS_SHA,AUDI_MELBOURNE_OUTER_HALO_SHA];
const AUDI_ROAD_WHEELS_MATERIAL="R26 Melbourne APP Tech rims and Pirelli tyres";
const RACING_BULLS_SIDEWALL_SHA="e8e793777a0cfe85d37a6bbd702583ba1a6cddaa050d849a387dc2cd9f1b1258";
const RACING_BULLS_SIDEWALL_MATERIAL="VCARB 03 2026 dry sidewall";
// Qualified wheel-marking presentation. This source is embedded inside create().
const wheelInstances=new WeakMap(),wheelMaskSamplers=new Map();let sourceWheelProfile=null;
function hasReviewedWheelPolicy(model){
  const p=model?.userData.wheelPresentation;
  return model?.userData.modelTeam==='mclaren'&&(model.userData.modelSha===REVIEWED_COMPLETE_WHEEL_POLICY.modelSha256||model.userData.modelSha===MCLAREN_FRONT_AERO_SHA)&&p&&Object.keys(p).length===Object.keys(REVIEWED_COMPLETE_WHEEL_POLICY).length&&Object.entries(REVIEWED_COMPLETE_WHEEL_POLICY).every(([k,v])=>p[k]===v);
}
function cloneWheelMaterials(model){
  const ferrari=model.userData.modelTeam==='ferrari'&&
    [FERRARI_ROAD_WHEELS_SHA,FERRARI_REAR_AERO_SHA,FERRARI_FLANKS_SHA,FERRARI_COVER_SHA].includes(model.userData.modelSha);
  const racingBulls=model.userData.modelTeam==='racingbulls'&&model.userData.modelSha===RACING_BULLS_SIDEWALL_SHA;
  const aston=model.userData.modelTeam==='aston'&&model.userData.modelSha===ASTON_ROAD_WHEELS_SHA;
  const cadillac=model.userData.modelTeam==='cadillac'&&CADILLAC_ROAD_WHEEL_REVISIONS.includes(model.userData.modelSha);
  const audi=model.userData.modelTeam==='audi'&&AUDI_ROAD_WHEEL_REVISIONS.includes(model.userData.modelSha);
  const wetSurface=ferrari||aston||cadillac||audi;
  const projected=wetSurface||racingBulls;
  if(!projected&&!hasReviewedWheelPolicy(model))return;
  const expected=ferrari?FERRARI_ROAD_WHEELS_MATERIAL:aston?ASTON_ROAD_WHEELS_MATERIAL:
    cadillac?CADILLAC_ROAD_WHEELS_MATERIAL:audi?AUDI_ROAD_WHEELS_MATERIAL:
      racingBulls?RACING_BULLS_SIDEWALL_MATERIAL:'MCL40_COATED_MAGNESIUM_AND_DARK_RUBBER_STUDY';
  const parts=[];
  model.traverse(node=>{
    if(node.userData.wheel===undefined)return;
    const start=parts.length;
    node.children[0].traverse(mesh=>{
      if(mesh.isMesh&&(!projected||mesh.material.name===expected))parts.push(mesh);
    });
    if(parts.length!==start+1)throw Error('Expected one reviewed marking leaf per wheel assembly');
  });
  const originals=new Set(parts.map(mesh=>mesh.material));
  if(parts.length!==4||originals.size!==1)throw Error('Expected four reviewed wheel marking leaves sharing one material');
  const original=parts[0].material;
  if(Array.isArray(original)||original.name!==expected||!original.roughnessMap||original.aoMap)throw Error('Unexpected reviewed wheel-marking material');
  if(wetSurface&&(!original.emissiveMap||!original.normalMap||original.emissive.getHex()!==0||original.normalScale.lengthSq()!==0))throw Error('Incomplete wet tyre material');
  const key=original.roughnessMap.uuid;let sampler=wheelMaskSamplers.get(key);
  if(!sampler){
    const texture=original.roughnessMap.clone();
    if(!projected){texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;texture.magFilter=THREE.LinearFilter;}
    texture.needsUpdate=true;sampler={key,texture,users:0};wheelMaskSamplers.set(key,sampler);
  }
  sampler.users++;
  const tint={value:new THREE.Color(1,1,1)},material=original.clone();
  const wet=wetSurface?{value:0}:null;
  material.onBeforeCompile=shader=>{
    if(!shader.fragmentShader.includes('#include <roughnessmap_fragment>'))throw Error('Unexpected complete-wheel shader');
    shader.uniforms.f1MarkTint=tint;shader.uniforms.f1MarkMap={value:sampler.texture};shader.fragmentShader='uniform vec3 f1MarkTint;\nuniform sampler2D f1MarkMap;\n'+shader.fragmentShader;
    if (wet) {
      shader.uniforms.f1WetEnabled=wet;
      shader.uniforms.f1WetMap={value:original.emissiveMap};
      shader.fragmentShader='uniform float f1WetEnabled;\nuniform sampler2D f1WetMap;\n'+shader.fragmentShader;
    }
    if(projected){
      if(!shader.fragmentShader.includes('#include <map_fragment>'))throw Error('Unexpected sidewall color shader');
      const ink='vec3(238.0,240.0,242.0)/255.0';
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\nfloat f1MarkSupport=texture2D(f1MarkMap,vUv).r;\nvec3 f1Baked=LinearTosRGB(vec4(diffuseColor.rgb,1.0)).rgb;\nvec3 f1MarkSrgb=LinearTosRGB(vec4(f1MarkTint,1.0)).rgb;\nvec3 f1Colored=max(vec3(0.0),f1Baked-('+ink+')*(vec3(1.0)-f1MarkSrgb)*f1MarkSupport);\ndiffuseColor.rgb=mix(pow((f1Colored+0.055)/1.055,vec3(2.4)),f1Colored/12.92,vec3(lessThanEqual(f1Colored,vec3(0.04045))));'+(wet?'\ndiffuseColor.rgb=mix(diffuseColor.rgb,texture2D(f1WetMap,vUv).rgb,f1WetEnabled);':''));
    }else{
      shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nfloat f1MarkSupport=step(0.000001,texture2D(f1MarkMap,vUv).r);\ndiffuseColor.rgb*=mix(vec3(1.0),f1MarkTint,f1MarkSupport);');
    }
  };
  material.customProgramCacheKey=()=>wetSurface?'f1-dry-and-wet-tyres-v1':projected?'racing-bulls-dry-print-v2':'mclaren-complete-wheels-print-no-mips-v2';
  material.needsUpdate=true;
  for(const mesh of parts)mesh.material=material;
  wheelInstances.set(model,{tint,material,sampler,wet});
}
function updateWheelCompound(model,compound) {
  const state=wheelInstances.get(model);
  if(!state||state.compound===compound)return;
  state.compound=compound;
  const {tint,material,wet}=state;
  if(wet) {
    wet.value=compound==='wet'?1:0;
    material.normalScale.setScalar(wet.value*.86);
  }
  if (compound==='soft'||compound==='medium') {
    const colors=wet?[0xdc302a,0xefc700]:[0xb0120c,0xb89400];
    tint.value.setHex(colors[compound==='soft'?0:1]).convertSRGBToLinear();
  } else tint.value.setRGB(1,1,1);
}
function disposeWheelMaterials(model){const state=wheelInstances.get(model);if(!state)return;state.material.dispose();if(--state.sampler.users===0){state.sampler.texture.dispose();wheelMaskSamplers.delete(state.sampler.key)}wheelInstances.delete(model);}

// Inferred isolated interface comparison only. No production import uses this module.
function createSourceWheelProfile(){
 const V=(x,y,z)=>new THREE.Vector3(x,y,z),segments=[];
 for(const side of[-1,1])for(const[start,y,r,flat]of[[[1.38,.55,side*.17],.52,.011,2.4],[[2,.5,side*.13],.52,.011,2.4],[[1.38,.32,side*.2],.22,.011,2.4],[[1.62,.56,side*.15],.24,.009,1]]){
  const pivot=root.APEX_TEAM_CARS.mclaren.wheels[side>0?0:1],radialScale=pivot.radius/.373;
  const oldEnd=[1.71,y,side*.6],newEnd=[pivot.position[0],pivot.position[1]+(y-.373)*radialScale,pivot.position[2]-side*(pivot.width/2+.014)];
  segments.push({side,start,oldEnd,newEnd,radius:r,flat,radialScale,axialOffsetM:pivot.width/2+.014});
 }
 function generate(aligned){const p=[],n=[],uv=[];for(const segment of segments){const a=new THREE.Vector3(...segment.start),b=new THREE.Vector3(...(aligned?segment.newEnd:segment.oldEnd)),g=new THREE.CylinderGeometry(segment.radius,segment.radius,a.distanceTo(b),10);g.scale(1,1,segment.flat);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize()));const centre=a.clone().add(b).multiplyScalar(.5);g.translate(centre.x,centre.y,centre.z);const data=g.toNonIndexed();data.applyMatrix4(new THREE.Matrix4());const P=data.attributes.position.array,N=data.attributes.normal.array;for(let i=0;i<P.length;i+=3){p.push(P[i],P[i+1],P[i+2]);n.push(N[i],N[i+1],N[i+2]);const axis=Math.abs(N[i])>Math.abs(N[i+1])&&Math.abs(N[i])>Math.abs(N[i+2])?0:Math.abs(N[i+1])>Math.abs(N[i+2])?1:2;uv.push(P[i+(axis===0?2:0)]*4,P[i+(axis===1?2:1)]*4)}data.dispose();g.dispose()}return{position:new Float32Array(p),normal:new Float32Array(n),uv:new Float32Array(uv)}}
 const old=generate(false),next=generate(true),candidates=[];
 for(const mesh of rig.children.filter(o=>o.isMesh&&!o.userData.cockpitColorRoles)){const check={mesh,errors:{},exact:{}};let valid=true;for(const name of['position','normal','uv']){const actual=mesh.geometry.attributes[name]?.array,expected=old[name];if(!actual||actual.length<expected.length){valid=false;break}const tail=actual.subarray(actual.length-expected.length);let max=0,exact=true;for(let i=0;i<expected.length;i++){max=Math.max(max,Math.abs(tail[i]-expected[i]));if(!Object.is(tail[i],expected[i]))exact=false}check.errors[name]=max;check.exact[name]=exact;if(max>3e-7)valid=false}if(valid)candidates.push(check)}
 if(candidates.length!==1)throw Error('Expected one actual baked8-strut attribute match; found '+candidates.length);
 const{mesh,errors,exact}=candidates[0],original=mesh.geometry,aligned=original.clone(),prefix={};
 for(const name of['position','normal','uv']){const before=original.attributes[name].array,after=aligned.attributes[name].array,cut=before.length-next[name].length;after.set(next[name],cut);let unchanged=true;for(let i=0;i<cut;i++)if(!Object.is(before[i],after[i]))unchanged=false;if(!unchanged)throw Error('Unrelated geometry changed');aligned.attributes[name].needsUpdate=true;prefix[name]={values:cut,unchanged:true}}
 aligned.computeBoundingBox();aligned.computeBoundingSphere();
 const report={status:'Isolated inferred8-blade alignment; no production or physical attachment acceptance',segments,reconstructedOldAttributeMaxErrors:errors,reconstructedOldAttributeExactValues:exact,affectedTriangles:old.position.length/9,unchangedPrefix:prefix,materialUnchanged:true,colorAttributeUnchanged:original.attributes.color.array.every((v,i)=>Object.is(v,aligned.attributes.color.array[i])),vertexCount:original.attributes.position.count,recipe:'Keep all8 body anchors fixed. Map endpoint X to preserved front pivot; scale endpoint vertical offset from old.373m axle height by source radius/.373; axial offset becomes source width/2+14mm. This preserves an inferred old proxy inboard clearance, not an actual measured upright/rim joint. No upright/brake geometry is invented.'};
 function createBlades() {
   const geometry = new THREE.BufferGeometry();
   geometry.setAttribute('color', new THREE.BufferAttribute(original.attributes.color.array.slice(-old.position.length), 3));
   const blades = new THREE.Mesh(geometry, mesh.material);
   blades.name = 'MCL40_cockpit_suspension';
   let previous;
   function showAligned(enabled) {
     if (enabled === previous) return;
     const samples = enabled ? next : old;
     for (const [name, values] of Object.entries(samples)) {
       const attribute = geometry.attributes[name];
       if (attribute) { attribute.array.set(values); attribute.needsUpdate = true; }
       else geometry.setAttribute(name, new THREE.BufferAttribute(values.slice(), name === 'uv' ? 2 : 3));
     }
     geometry.computeBoundingSphere();
     blades.userData.aligned = previous = enabled;
   }
   showAligned(false);
   return { mesh: blades, showAligned, dispose() { blades.removeFromParent(); geometry.dispose(); } };
 }
 const control={report,createBlades,set(enabled){mesh.geometry=enabled?aligned:original;return enabled},dispose(){mesh.geometry=original;aligned.dispose()}};
 return control;
}

  function applyPaintSupportRuntime(model,entry,animations=[]){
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
  // These asset revisions have independently fitted inboard flaps on lateral hinges.
  const astonFrontAeroSha = '215ac486615d5ec74e159366d80dc9fe07e905c84e5383bb230b04c7e725381c';
  const astonRearAeroSha = '5cc40d28c35d6eb769ededa2517c906579c8fade94ea106a491a5d9a92d22393';
  const astonFinishExteriorSha = '4fc8010a07059374ab3e62aa7181e186975959fb992e61b4007697757853c44d';
  const astonFinishCockpitSha = '6bc733879236e7b03b41afac059a162dca73ca38e60c88c3c8f7c5170f888070';
  const astonNoseExteriorSha = '5b22b30988f9c42c5584c912a05f543e4e3d3f54c4e9552973ebeff62a68bc6a';
  const astonNoseCockpitSha = 'e7ad9ef97ed3e4058525b3d48f0289af998049d27d8e4073ce5fa7088a987c5b';
  const cadillacFrontWingExteriorSha = '9cee774f28d04e36155b2d13078f0ca2d217d3ec77d0ca9e49cfb5a05cc664b2';
  const cadillacFrontWingCockpitSha = '45be10e8f4a895addd69155d1ee3cb403bba57c287fb1f2c6d6f9d5bfa1129cd';
  const cadillacNoseExteriorSha = '5f79787fddb9ed0110699456c403aa269a2057972eb96d1422639877559ff33b';
  const cadillacNoseCockpitSha = '412e2a16c308e8d07f628fab183f4fa6c895a91053d423103f3cad92b18aa45e';
  const audiRearAeroSha = '7453feab681bfc2d97be118e75ef1a27c688c6cf716726fb798ce45b6a97b317';
  const reviewedRearFlaps = {
    aston: { hashes: [astonFrontAeroSha, '336bdbfb38ea68def86e729f471f4220d5e2be497b3746684a196cf9349bfb11'], node: 'aston_wing_upper_flap' },
    cadillac: { hashes: ['23f20bc59e7d1afa6ba7e1553815d63ee44bb99c9e04eb3df5b4f97d277a1441', cadillacFrontWingExteriorSha, cadillacNoseExteriorSha, ...CADILLAC_ROAD_WHEEL_REVISIONS], node: 'cadillac_mac26_rear_flap' },
    ferrari: { hashes: [FERRARI_REAR_AERO_SHA,FERRARI_REAR_AERO_POV_SHA,FERRARI_FLANKS_SHA,FERRARI_FLANKS_POV_SHA,
      FERRARI_COVER_SHA,FERRARI_COVER_POV_SHA], node: 'ferrari_sf26_rear_flaps' },
    audi: { hashes: [audiRearAeroSha, ...AUDI_ROAD_WHEEL_REVISIONS], node: 'audi_r26_melbourne_rear_flaps' },
  };
  const reviewedFrontWings = [
    {
      hashes: ['b401b89837085a2f639396148b0ba50446ffce72399980cd374197d5cc8f14e9', '067655bbb5b8465f7966185d5713c511b3875c5c77bb53d4fd5f3a0dc583f832'],
      flaps: ['williams_fw48_melbourne_front_flap_left', 'williams_fw48_melbourne_front_flap_right'],
    },
    {
      hashes: ['928322bd2524569f7c487d6c3636ce084c3ecc08ebd225ec5c8198cca9942cc8', '3dc5d8cbf35747a88e5080dc2e064f782d7a46e11ef394d8a594d0b3710e0af4'],
      flaps: ['mercedes_w17_front_flap_left', 'mercedes_w17_front_flap_right'],
    },
    {
      hashes: ['ff504d9be166ea6c8d63777fe6f5bf96c0ea20b27fb62615274084e1179eb668', '88a16112fab6484ab23cd33d82871820fd537b7d8b7cd2ed2121d12adb86052b'],
      flaps: ['haas_vf26_front_flap_middle_left', 'haas_vf26_front_flap_middle_right', 'haas_vf26_front_flap_upper_left', 'haas_vf26_front_flap_upper_right'],
    },
    {
      hashes: ['9b637d5ebb22bfd2a0969d4000dd8923902aa739665f8bb24113c8ce1069aa41', 'ebc0598c3afbb699f35f3c0ffb1babcff4210cb89db1e786fed58db8c7310a1f'],
      flaps: ['redbull_rb22_front_flap_middle_left', 'redbull_rb22_front_flap_middle_right', 'redbull_rb22_front_flap_upper_left', 'redbull_rb22_front_flap_upper_right'],
    },
    {
      hashes: [FERRARI_ROAD_WHEELS_SHA, 'f832a5de13cc2e96d0c2d782ac1030de2b9ca9a5f3ff1d5d9e1d8ce16427cd13',
        FERRARI_REAR_AERO_SHA,FERRARI_REAR_AERO_POV_SHA,FERRARI_FLANKS_SHA,FERRARI_FLANKS_POV_SHA,
        FERRARI_COVER_SHA,FERRARI_COVER_POV_SHA],
      flaps: ['ferrari_sf26_front_flap_middle_left', 'ferrari_sf26_front_flap_middle_right', 'ferrari_sf26_front_flap_upper_left', 'ferrari_sf26_front_flap_upper_right'],
    },
    {
      hashes: [MCLAREN_FRONT_AERO_SHA, 'c4593d61fd203cef830cf123a568f0c78d227ef0af480bd7f3ae665c46aae9b3'],
      flaps: ['mclaren_mcl40_front_flap_middle_left', 'mclaren_mcl40_front_flap_middle_right', 'mclaren_mcl40_front_flap_upper_left', 'mclaren_mcl40_front_flap_upper_right'],
    },
    {
      hashes: [astonFrontAeroSha, astonRearAeroSha, '95c056f92197ee8431741ab285285fc6d258a914a154e4506d967bfb03d062fc', astonFinishExteriorSha, astonFinishCockpitSha, astonNoseExteriorSha, astonNoseCockpitSha, ASTON_ROAD_WHEELS_SHA],
      flaps: ['aston_amr26_front_flap_left', 'aston_amr26_front_flap_right'],
    },
    {
      hashes: [cadillacFrontWingExteriorSha, cadillacFrontWingCockpitSha, cadillacNoseExteriorSha, cadillacNoseCockpitSha,
        CADILLAC_MELBOURNE_FLANKS_COCKPIT_SHA, CADILLAC_MELBOURNE_COCKPIT_FINISH_SHA, CADILLAC_BAHRAIN_WHEEL_FINISH_SHA,
        ...CADILLAC_ROAD_WHEEL_REVISIONS],
      flaps: ['cadillac_mac26_front_flap_middle_left', 'cadillac_mac26_front_flap_middle_right', 'cadillac_mac26_front_flap_upper_left', 'cadillac_mac26_front_flap_upper_right'],
    },
    {
      hashes: ['c212932e73eb0d010c9641e365d0c5cdf2d4e6fa47c0ae6d46dea15501e98f94', '63b0a5dece642670e8acf4a3e5643614dd3f5ce9cb0769d0de1b9f9006b6f13a',
        'fb155527e34b049a6445d143152100bc3454606ce4f16f442102c6a6637a5e08', '13504d4bde4c3d9f3a1589a539a227ff7720c5deba3b4d69e3eb8e4393449290',
        audiRearAeroSha, AUDI_MELBOURNE_FLANKS_COCKPIT_SHA, AUDI_MELBOURNE_COCKPIT_FINISH_SHA, AUDI_MELBOURNE_COAMING_SHA,
        ...AUDI_ROAD_WHEEL_REVISIONS],
      flaps: ['audi_r26_front_flap_left', 'audi_r26_front_flap_right'],
    },
  ];
  const straightFlapAngle = Math.PI / 18;
  const flapTravelTime = 0.25;
  function rearFlapOf(model, team=model?.userData.modelTeam, sha=model?.userData.modelSha) {
    if (team === 'aston' && [astonRearAeroSha, astonFinishExteriorSha, astonNoseExteriorSha, ASTON_ROAD_WHEELS_SHA].includes(sha))
      return model.getObjectByName('aston_amr26_melbourne_rear_flaps');
    const flap = reviewedRearFlaps[team];
    return flap?.hashes.includes(sha) ? model.getObjectByName(flap.node) : null;
  }
  function aeroFlapAngle(angle, s, dt) {
    if (state.phase === 'paused') return angle;
    if (state.phase === 'menu' || state.phase === 'lights') return 0;
    const target = s.drsOpen ? straightFlapAngle : 0;
    const step = straightFlapAngle * dt / flapTravelTime;
    return angle + clamp(target - angle, -step, step);
  }
  function poseRearFlap(flap, s, dt) {
    if (flap) flap.rotation.z = aeroFlapAngle(flap.rotation.z, s, dt);
  }
  function frontFlapsOf(model, sha) {
    const fit = reviewedFrontWings.find(spec => spec.hashes.includes(sha));
    if (!fit) return null;
    const parts = fit.flaps.map(name => {
      const leaf = model.getObjectByName(name);
      const axis = leaf && new THREE.Vector3(...(leaf.userData.frontAeroAxis || []));
      if (!leaf?.isMesh || Math.abs(axis.lengthSq() - 1) > 1e-6) throw Error('Front flap does not match the fitted asset: ' + name);
      return {leaf, axis};
    });
    return {parts, angle: 0};
  }
  function poseFrontFlaps(fit, s, dt) {
    if (!fit) return;
    fit.angle = aeroFlapAngle(fit.angle, s, dt);
    for (const {leaf,axis} of fit.parts) leaf.quaternion.setFromAxisAngle(axis, fit.angle);
  }
  const reviewedRearLamps = [
    {hashes:[astonFinishExteriorSha, astonNoseExteriorSha, ASTON_ROAD_WHEELS_SHA], prefix:'aston_amr26_rear_lamp_'},
    {hashes:[audiRearAeroSha, ...AUDI_ROAD_WHEEL_REVISIONS], prefix:'audi_r26_melbourne_rear_lamp_'},
  ];
  function rearRainLampMaterialOf(model) {
    const lamps = reviewedRearLamps.find(fit=>fit.hashes.includes(model.userData.modelSha));
    if (!lamps) return null;
    const lenses = ['left','right','centre'].map(side=>model.getObjectByName(lamps.prefix+side));
    if (lenses.some(mesh=>!mesh?.isMesh || mesh.material !== lenses[0].material))
      throw Error('Rear lights do not match the fitted asset: '+lamps.prefix);
    const material = lenses[0].material.clone();
    material.emissive.setHex(0xff170e);
    material.emissiveIntensity = 0;
    for (const lens of lenses) lens.material = material;
    return material;
  }
  function poseRearRainLights(holder, sim) {
    if (holder?.rearRainLampMaterial) holder.rearRainLampMaterial.emissiveIntensity = sim.setup.wet ? 2.5 : 0;
  }
  function cloneCar(model) {
    const instance = model.clone(true);
    instance.traverse(o => { if (o.userData.glow) o.material = o.material.clone(); });
    cloneWheelMaterials(instance);
    return instance;
  }
  function releaseCar(holder) {
    if (holder.model) { disposeWheelMaterials(holder.model); holder.model.removeFromParent(); holder.model.traverse(o => { if (o.userData.glow) o.material.dispose(); }); holder.model = null; }
    holder.rearFlap = null; holder.frontFlaps = null;
    holder.rearRainLampMaterial?.dispose(); holder.rearRainLampMaterial = null;
    holder.lease.release();
  }
  function paintCar(id) {
    teamId = teamDef(id)[0]; const team = teamDef(teamId);
    if (rigPaint) rigPaint(team); if (handPaint) handPaint(team);
    if (playerCar && playerCar.team === teamId && carReady && povReady) return;
    selectTeamPov(teamId);
    clearGhost();
    if (playerCar) releaseCar(playerCar);
    wheels = []; bodyMeshes = null; carReady = false; carError = ''; car.userData.modelTeam = null;
    const holder = { team: teamId, lease: acquireCar(teamId), model: null }; playerCar = holder;
    holder.lease.promise.then(model => {
      if (disposed || playerCar !== holder) return;
      holder.model = cloneCar(model); holder.rearFlap = rearFlapOf(holder.model);
      holder.rearRainLampMaterial = rearRainLampMaterialOf(holder.model);
      holder.frontFlaps = frontFlapsOf(holder.model, model.userData.modelSha); car.add(holder.model); wheels = wheelsOf(car); carReady = true; car.userData.modelTeam = holder.team;
    }).catch(error => {
      if (disposed || playerCar !== holder) return;
      releaseCar(holder); playerCar = null; carError = teamDef(holder.team)[1] + ' car could not load. Reload or choose another team.'; console.error('Apex GP car load:', holder.team, error);
    });
  }
  function modelsReady() { return carReady && povReady && (!race || opp.length === race.cars.filter(c => c.ai).length && opp.every(o => o.loaded)); }
  function modelError() { const failed = opp.find(o => o.error); return carError || povError || (failed ? failed.error : ''); }

  // ---------------- First-person cockpit (COCKPIT camera only) ----------------
  // The shared cockpit remains provisional while team-specific driver assets are qualified. In this
  // view the body is hidden for the main render and `rig` stands in for what the driver sees: chassis top, halo, mirrors,
  // steering wheel with a live display, gloves and arms. The model's own (split) wheels stay visible beyond it.
  // Axes as the car: +x nose, +y up, +z driver's right. `rig` is a separate scene object, not a child of `car`, because
  // exterior instances and the ghost share their team's geometry.
  const EYE = [0.72, 0.92];
  const rig = new THREE.Group(), wheelSpin = new THREE.Group(), arms = [], frontTyres = []; rig.name = 'shared-cockpit'; rig.visible = false; scene.add(rig);
  const driverGeometries = new Set();
  const dashCv = document.createElement('canvas'); dashCv.width = 384; dashCv.height = 256;
  const dashTex = new THREE.CanvasTexture(dashCv); dashTex.encoding = THREE.sRGBEncoding; dashTex.anisotropy = 4;
  const mirrorRT = new THREE.WebGLRenderTarget(640, 128), mirrorCam = new THREE.PerspectiveCamera(14, 2.5, 0.3, 2500);
  const sharedMirrors = [], mirrorLook = new THREE.Vector3();
  const mirrorYaw = Math.PI / 15; // outward aim of the fitted virtual cameras
  let bodyMeshes = null, mirrorTick = 0, mirrorAge = Infinity, cockpitWasVisible = false, dashT = 0, armAngle = NaN;
  const fabricTex = canvasTex(256,256,(c,w,h) => {
    c.fillStyle='#a4a4a4'; c.fillRect(0,0,w,h);
    for (let y=0;y<h;y+=4) for (let x=0;x<w;x+=4) { c.fillStyle=(x/4+y/4)%2?'#b9b9b9':'#929292'; c.fillRect(x,y,3,1); c.fillRect(x+1,y+1,1,3); }
  },[8,8]);
  const carbonTex = canvasTex(512,512,(c,w,h) => {
    c.fillStyle='#707070'; c.fillRect(0,0,w,h);
    for (let y=0;y<h;y+=32) for (let x=0;x<w;x+=32) {
      const vertical=(x/32+y/32)%4<2;
      for (let n=0;n<32;n+=2) { c.fillStyle=n%4?'#b5b5b5':'#8b8b8b'; if (vertical) c.fillRect(x+n,y,1,30); else c.fillRect(x,y+n,30,1); }
    }
  },[8,8]);
  const suitMat = new THREE.MeshStandardMaterial({ color: 0x101823, map:fabricTex, bumpMap:fabricTex, bumpScale:0.0008, roughness: 0.96, envMapIntensity: 0.15 }), ringMat = new THREE.MeshBasicMaterial({ color: 0xb0120c });
  const RING = { soft: 0xb0120c, medium: 0xb89400, hard: 0xb5b7ba, wet: 0x1560c0 };
  {
    const [ex, ey] = EYE, v3 = (x, y, z) => new THREE.Vector3(x, y, z), V = (x, y, z) => v3(ex + x, ey + y, z);
    // Every static shape is baked into a vertex-coloured mesh per material and moving part, so the whole cockpit is about a dozen draw calls.
    // Colours are far darker than they should look: the sky's image-based light and the exposure lift them a long way.
    const NAVY = 0x060b1f, ORANGE = 0xb83a06, CARBON = 0x050506, RUBBER = 0x070708, GLOVE = 0x1c1e23, SUIT = 0x070d24, KNOB = 0x16171a;
    const o3 = new THREE.Object3D(), col = new THREE.Color(), bucket = () => ({ p: [], n: [], c: [], uv: [] });
    const put = (b, geo, color, pos, rot, scl) => {
      o3.position.set(0, 0, 0); o3.rotation.set(0, 0, 0); o3.scale.set(1, 1, 1);
      if (pos) o3.position.copy(pos); if (rot) o3.rotation.set(rot[0], rot[1], rot[2]); if (scl) o3.scale.set(scl[0], scl[1], scl[2]);
      o3.updateMatrix();
      const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(o3.matrix); col.set(color);
      const P = g.attributes.position.array, Nn = g.attributes.normal.array;
      for (let i = 0; i < P.length; i += 3) {
        b.p.push(P[i], P[i + 1], P[i + 2]); b.n.push(Nn[i], Nn[i + 1], Nn[i + 2]); b.c.push(col.r, col.g, col.b);
        const axis=Math.abs(Nn[i])>Math.abs(Nn[i+1]) && Math.abs(Nn[i])>Math.abs(Nn[i+2]) ? 0 : Math.abs(Nn[i+1])>Math.abs(Nn[i+2]) ? 1 : 2;
        b.uv.push(P[i+(axis===0?2:0)]*4,P[i+(axis===1?2:1)]*4);
      }
    };
    const bake = (b, mat, parent) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      const m = new THREE.Mesh(g, mat); parent.add(m); return m;
    };
    const tubeG = (pts, r, seg = 32) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 12);
    const strutG = (a, b, r, flat = 1) => { // a rod from a to b; flat > 1 makes it a blade
      const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 10); g.scale(1, 1, flat);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), b.clone().sub(a).normalize()));
      const m = a.clone().add(b).multiplyScalar(0.5); g.translate(m.x, m.y, m.z); return g;
    };
    const lathe = (prof, seg, phi0, phiL) => new THREE.LatheGeometry(new THREE.SplineCurve(prof.map(p => new THREE.Vector2(p[0], p[1]))).getPoints(prof.length * 4), seg, phi0, phiL);
    const sphere = () => new THREE.SphereGeometry(1, 20, 14), capsule = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
    const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, envMapIntensity: 0.2 });
    const gloss = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.26, metalness:0.08, clearcoat:1, clearcoatRoughness:0.18, envMapIntensity: 0.55 });
    const carbonMat = new THREE.MeshStandardMaterial({ vertexColors:true, map:carbonTex, bumpMap:carbonTex, bumpScale:0.00018, roughness:0.43, envMapIntensity:0.45 });
    const G = bucket(), M = bucket(), W = bucket(), C = bucket(), H = bucket(), T = bucket(), R = bucket();
    const paintRoles = { nose: [], stripe: [], rim: [], mirrors: [] };
    const paintPart = (role, ...args) => {
      const start = G.c.length / 3; put(G, ...args);
      paintRoles[role].push({ start, count: G.c.length / 3 - start });
    };

    // painted bodywork: the chassis top sweeping down to the nose with its stripe, the padded cockpit rim, the mirror pods
    const nose = [[0.29, 0], [0.285, 0.25], [0.26, 0.6], [0.21, 1.0], [0.15, 1.45], [0.09, 1.8], [0.04, 1.93], [0.001, 1.96]];
    const noseAt = V(0.5, -0.36, 0), noseRot = [0, 0, -0.05], flatY = [1, 0.55, 1];
    const ng = lathe(nose, 36); ng.rotateZ(-Math.PI / 2); paintPart('nose', ng, NAVY, noseAt, noseRot, flatY);
    const sg = lathe(nose.map(p => [p[0] * 1.006 + 0.001, p[1]]), 4, Math.PI * 1.5 - 0.12, 0.24); sg.rotateZ(-Math.PI / 2); paintPart('stripe', sg, ORANGE, noseAt, noseRot, flatY);
    for (const s of [-1, 1]) {
      paintPart('rim', tubeG([V(-0.55, -0.1, s * 0.33), V(-0.2, -0.15, s * 0.34), V(0.25, -0.2, s * 0.3), V(0.52, -0.2, s * 0.2), V(0.6, -0.21, 0)], 0.06), NAVY);
      paintPart('mirrors', sphere(), NAVY, V(0.632, -0.07, s * 0.64), [0, s * 0.12, 0], [0.03, 0.05, 0.115]);
      put(M, strutG(V(0.6, -0.19, s * 0.33), V(0.63, -0.1, s * 0.6), 0.011, 1.8), CARBON);
    }
    // carbon: the well under the wheel, the dash cowl, halo hoop and centre pillar, steering column
    put(M, new THREE.BoxGeometry(1.7, 0.5, 0.5), CARBON, V(0.2, -0.56, 0));
    put(M, sphere(), CARBON, V(0.76, -0.235, 0), null, [0.15, 0.04, 0.24]); // clear of the wheel: further back its tip poked through the screen
    put(M, tubeG([V(-0.5, -0.2, -0.37), V(-0.28, 0.03, -0.36), V(0.12, 0.12, -0.34), V(0.43, 0.155, -0.2), V(0.57, 0.165, 0), V(0.43, 0.155, 0.2), V(0.12, 0.12, 0.34), V(-0.28, 0.03, 0.36), V(-0.5, -0.2, 0.37)], 0.026, 72), 0x08080a);
    const pg0 = tubeG([V(0.57, 0.165, 0), V(0.66, 0.06, 0), V(0.76, -0.09, 0), V(0.84, -0.24, 0)], 0.021, 20); pg0.scale(1, 1, 0.62); put(M, pg0, 0x08080a);
    // front suspension: wishbone blades and push rod from the chassis out to each upright
    for (const s of [-1, 1]) {
      const hubP = (y) => v3(1.71, y, s * 0.6);
      put(M, strutG(v3(1.38, 0.55, s * 0.17), hubP(0.52), 0.011, 2.4), CARBON); put(M, strutG(v3(2.0, 0.5, s * 0.13), hubP(0.52), 0.011, 2.4), CARBON);
      put(M, strutG(v3(1.38, 0.32, s * 0.2), hubP(0.22), 0.011, 2.4), CARBON); put(M, strutG(v3(1.62, 0.56, s * 0.15), hubP(0.24), 0.009), CARBON);
    }
    const paintMesh = bake(G, gloss, rig); bake(M, carbonMat, rig);
    paintMesh.userData.cockpitColorRoles = paintRoles;
    { // remember which of the baked bodywork is body colour and which is accent, so a team's livery can repaint it
      const c = paintMesh.geometry.attributes.color, is = (i, hex) => Math.abs(c.getX(i) - (hex >> 16) / 255) + Math.abs(c.getY(i) - (hex >> 8 & 255) / 255) + Math.abs(c.getZ(i) - (hex & 255) / 255) < 0.004;
      const body = [], acc = []; for (let i = 0; i < c.count; i++) { if (is(i, NAVY)) body.push(i); else if (is(i, ORANGE)) acc.push(i); }
      const mclarenDark = [...paintRoles.rim, ...paintRoles.mirrors].flatMap(({ start, count }) => Array.from({ length: count }, (_, i) => start + i));
      rigPaint = (team) => {
        // as dark as the baked colours are (see above): the model's navy and orange are the reference for how dark
        const set = (list, hex, ref, k) => {
          const value = new THREE.Color(team[0] === 'apex' ? ref : hex);
          // Vertex colours are linear. The team's livery values above are sRGB; applying the brightness
          // factor before conversion makes papaya orange render ochre under the game's lighting.
          if (team[0] !== 'apex') value.convertSRGBToLinear().multiplyScalar(k);
          for (const i of list) c.setXYZ(i, value.r, value.g, value.b);
        };
        set(body, team[2], NAVY, 0.3); set(acc, team[3], ORANGE, 0.7);
        // Official MCL40 launch: dark inner surround/cases, papaya nose. Color roles only;
        // this shared shape and its controls are provisional. Teal shoulder panels are not inferred.
        if (team[0] === 'mclaren') set(mclarenDark, team[3], ORANGE, 0.7);
        c.needsUpdate = true;
        const style = COCKPIT_STYLES[team[0]];
        suitMat.color.setHex(style[0]).convertSRGBToLinear();
        rig.userData.team = team[0]; rig.userData.fidelity = 'Shared provisional cockpit; team palette only';
      };
      rigPaint(teamDef(teamId));
    }

    // front tyres: the model's wheel split keeps only the outer half of each tyre (the inner half belongs to the hidden body), so the
    // driver gets whole ones, with rounded shoulders, a wheel cover and the compound's colour band on the sidewall
    const tg = lathe([[0.2, -0.186], [0.3, -0.19], [0.345, -0.182], [0.368, -0.155], [0.373, -0.1], [0.373, 0.1], [0.368, 0.155], [0.345, 0.182], [0.3, 0.19], [0.2, 0.186]], 48); tg.rotateX(Math.PI / 2);
    put(T, tg, RUBBER);
    for (const s of [-1, 1]) {
      put(T, new THREE.CircleGeometry(0.2, 32), 0x0c0c0e, v3(0, 0, s * 0.186), [0, s > 0 ? 0 : Math.PI, 0]);
      put(R, new THREE.RingGeometry(0.283, 0.308, 48), 0xffffff, v3(0, 0, s * 0.1915), [0, s > 0 ? 0 : Math.PI, 0]);
    }
    const tyre = new THREE.Group(); bake(T, matte, tyre); bake(R, ringMat, tyre);
    for (const s of [-1, 1]) { const st = tyre.clone(); st.position.set(1.71, 0.373, s * 0.8); rig.add(st); frontTyres.push(st); } // clones share the geometry

    // Each mirror uses its own tile in the rear-view target (see renderCockpitMirrors).
    const mirrorMat = new THREE.MeshBasicMaterial({ map: mirrorRT.texture });
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(0.19, 0.072); g.rotateY(-Math.PI / 2);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (s < 0 ? 1 : 0.5) - 0.5 * uv.getX(i)); // mirrored, outer edge shows furthest out
      const face = new THREE.Mesh(g, mirrorMat); face.position.copy(V(0.6, -0.07, s * 0.64)); face.rotation.y = s * 0.12;
      face.name = s < 0 ? 'shared-mirror-left' : 'shared-mirror-right';
      g.computeBoundingBox(); rig.add(face); sharedMirrors.push(face);
    }

    // steering wheel: raked hub, bevelled carbon plate, rubber grips, paddles, raised buttons and rotaries, and the screen (a canvas texture)
    const hub = new THREE.Group(); hub.position.copy(V(0.47, -0.225, 0)); hub.rotation.z = -0.28; rig.add(hub); hub.add(wheelSpin);
    const colG = new THREE.CylinderGeometry(0.022, 0.026, 0.3, 14); colG.rotateZ(Math.PI / 2); put(C, colG, CARBON, v3(0.17, 0, 0));
    const plate = new THREE.Shape(), pw = 0.098, ph = 0.06, pr = 0.022;
    plate.moveTo(-pw + pr, -ph); plate.lineTo(pw - pr, -ph); plate.quadraticCurveTo(pw, -ph, pw, -ph + pr); plate.lineTo(pw, ph - pr); plate.quadraticCurveTo(pw, ph, pw - pr, ph);
    plate.lineTo(-pw + pr, ph); plate.quadraticCurveTo(-pw, ph, -pw, ph - pr); plate.lineTo(-pw, -ph + pr); plate.quadraticCurveTo(-pw, -ph, -pw + pr, -ph);
    const pg = new THREE.ExtrudeGeometry(plate, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 3, curveSegments: 8 }); pg.rotateY(Math.PI / 2);
    put(C, pg, 0x0a0a0c);
    const btn = () => { const g = new THREE.CylinderGeometry(0.0085, 0.0095, 0.008, 14); g.rotateZ(Math.PI / 2); return g; };
    [[0.034, -1, 0x8a0f0a], [0.006, -1, 0x0f6b2c], [-0.022, -1, 0x8a6d00], [0.034, 1, 0x0f3a8a], [0.006, 1, 0x9a4a06], [-0.022, 1, 0x77797d]].forEach(([y, s, c]) => {
      // Raised guards reduce accidental button presses. Approximate layout; not a replica of any driver's wheel.
      const guard = new THREE.TorusGeometry(0.0105, 0.0018, 5, 16); guard.rotateY(Math.PI / 2);
      put(C, guard, 0x161719, v3(-0.009, y, s * 0.079));
      put(W, btn(), c, v3(-0.008, y, s * 0.079));
    });
    for (const z of [-0.042, 0, 0.042]) {
      const g = new THREE.CylinderGeometry(0.0105, 0.013, 0.013, 16); g.rotateZ(Math.PI / 2); put(W, g, KNOB, v3(-0.0105, -0.044, z));
      put(W, new THREE.BoxGeometry(0.002, 0.009, 0.0025), 0x9a9da2, v3(-0.0175, -0.039, z));
      for (let i=0;i<12;i++) {
        const angle=i/12*TAU;
        put(C,new THREE.BoxGeometry(.002,.003,.001),0x6b6d72,v3(-.017,-.044+Math.cos(angle)*.015,z+Math.sin(angle)*.015),[angle,0,0]);
      }
    }
    for (const y of [-.045,.045]) for (const z of [-.059,.059]) {
      const screw = new THREE.CylinderGeometry(.0024,.0024,.0015,6); screw.rotateZ(Math.PI/2);
      put(C,screw,0x55585d,v3(-.022,y,z));
    }
    for (const s of [-1, 1]) {
      put(W, tubeG([v3(0.01, 0.058, s * 0.08), v3(0.01, 0.072, s * 0.122), v3(0.01, 0.04, s * 0.152), v3(0.01, -0.04, s * 0.152), v3(0.01, -0.084, s * 0.125), v3(0.01, -0.076, s * 0.066)], 0.018, 28), RUBBER);
      put(C, new THREE.BoxGeometry(0.005, 0.062, 0.07), CARBON, v3(0.042, 0.004, s * 0.128)); // shift paddle
      // glove: back of the hand outside the grip, four fingers wrapped round the front of it, thumb hooked over the top, wrist
      put(H, sphere(), GLOVE, v3(0.006, -0.002, s * 0.174), null, [0.027, 0.05, 0.026]);
      for (const [k, y] of [0.036, 0.012, -0.012, -0.036].entries()) put(H, capsule(0.0088, 0.026), GLOVE, v3(-0.0165 + 0.002 * Math.abs(k - 1.5), y, s * 0.155), [Math.PI / 2, 0, 0]);
      put(H, capsule(0.0065, 0.066), ORANGE, v3(-0.011, 0, s * 0.169)); // loading fallback
      put(H, capsule(0.0105, 0.034), GLOVE, v3(-0.02, 0.058, s * 0.124), [s * 1.0, 0, 0]);
      put(H, sphere(), GLOVE, v3(0.012, -0.05, s * 0.18), null, [0.033, 0.03, 0.031]);
      const wrist = new THREE.Object3D(); wrist.position.set(0.016, -0.056, s * 0.182); wheelSpin.add(wrist);
      const wristTip=new THREE.Object3D(); wristTip.position.copy(wrist.position).add(v3(.06,.08,0)); wheelSpin.add(wristTip);
      wrist.name=s<0?'driver-cuff-target-left':'driver-cuff-target-right'; wristTip.name=s<0?'driver-wrist-left':'driver-wrist-right';
      const ap=[],au=[],ai=[];
      for (let j=0;j<=24;j++) for (let k=0;k<=24;k++) {
        const t=j/24,a=k/24*TAU,r=0.045-0.023*t+0.004*Math.sin(t*Math.PI)+0.0018*Math.sin(t*38+a*3)*Math.sin(t*Math.PI);
        ap.push(Math.cos(a)*r,Math.sin(a)*r*0.86,t); au.push(k/24,t);
        if (j<24 && k<24) { const n=j*25+k; ai.push(n,n+1,n+25,n+1,n+26,n+25); }
      }
      const ag=new THREE.BufferGeometry(); ag.setAttribute('position',new THREE.Float32BufferAttribute(ap,3)); ag.setAttribute('uv',new THREE.Float32BufferAttribute(au,2)); ag.setIndex(ai); ag.computeVertexNormals();
      const arm = new THREE.Mesh(ag, suitMat); arm.name=s<0?'driver-sleeve-left':'driver-sleeve-right'; arm.position.copy(V(-0.02, -0.47, s * 0.27)); rig.add(arm); arms.push({ arm, hand: wrist, tip:wristTip });
    }
    bake(W, matte, wheelSpin);
    bake(C, carbonMat, wheelSpin);
    const fallbackHands=bake(H,matte,wheelSpin); fallbackHands.name='legacy-hands';
    if (root.DRIVER_HAND_GLB) {
      const bytes=Uint8Array.from(atob(root.DRIVER_HAND_GLB),c=>c.charCodeAt(0));
      new THREE.GLTFLoader().parse(bytes.buffer,'',gltf=> {
        if (disposed) { gltf.scene.traverse(o=> { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); return; }
        const tint=new THREE.Color(), neutral={value:1};
        let sourceGeometry=null,neutralGeometry=null;
        gltf.scene.traverse(o=>{if(o.isMesh){sourceGeometry=o.geometry;driverGeometries.add(o.geometry);}});
        handPaint=team=> {
          const ferrari=team[0]==='ferrari', style=COCKPIT_STYLES[team[0]];
          neutral.value=ferrari?0:1; tint.setHex(style[1]).convertSRGBToLinear(); suitMat.color.setHex(style[0]).convertSRGBToLinear();
          // The shared hand is derived from Ferrari. Other teams use neutral cloth instead of recoloured Ferrari artwork.
          gltf.scene.userData.gloveArtwork=ferrari?'Ferrari reference texture':'Neutral unbranded textile';
          for (const side of ['left','right']) {
            const hand=wheelSpin.getObjectByName('driver-hand-'+side);
            if (hand) {
              hand.userData.gloveArtwork=gltf.scene.userData.gloveArtwork;
              hand.userData.gloveGeometry=ferrari?'Original Ferrari grip':neutralGeometry?'Neutral dorsal badge correction':'Procedural loading grip';
              hand.visible=ferrari||!!neutralGeometry;
              hand.traverse(o=>{if(o.isMesh)o.geometry=!ferrari&&neutralGeometry?neutralGeometry:sourceGeometry;});
            }
          }
          // A missing neutral derivative retains the procedural grip rather than wrong-team raised badges.
          fallbackHands.visible=!ferrari&&!neutralGeometry;
        };
        handPaint(teamDef(teamId));
        gltf.scene.traverse(o=> { if (o.isMesh) {
          const m=o.material; m.roughness=0.94; m.metalness=0; m.envMapIntensity=0.18; m.bumpMap=fabricTex; m.bumpScale=0.0003;
          m.onBeforeCompile=shader=> {
            shader.uniforms.driverGloveTint={value:tint};
            shader.uniforms.driverGloveNeutral=neutral;
            shader.uniforms.driverGloveFabric={value:fabricTex};
            shader.fragmentShader='uniform vec3 driverGloveTint;\nuniform float driverGloveNeutral;\nuniform sampler2D driverGloveFabric;\n'+shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\nvec3 gloveCloth=driverGloveTint*(0.7+0.3*texture2D(driverGloveFabric,vUv*8.0).r);\ndiffuseColor.rgb=mix(diffuseColor.rgb,gloveCloth,driverGloveNeutral);');
          };
          o.castShadow=false; o.receiveShadow=false;
        } });
        for (const [i,s] of [-1,1].entries()) {
          const hand=gltf.scene.clone(true); hand.name=s<0?'driver-hand-left':'driver-hand-right'; hand.position.set(-0.015,-0.110,s*0.210); hand.scale.z=-s; wheelSpin.add(hand);
          hand.userData.gloveArtwork=gltf.scene.userData.gloveArtwork;
          arms[i].hand.position.set(-0.065,-0.175,s*0.226); // sleeve ends inside the open glove cuff
          arms[i].tip.position.set(-0.015,-0.110,s*0.210);
        }
        armAngle=NaN;
        handPaint(teamDef(teamId));
        if (root.NEUTRAL_DRIVER_HAND_GLB) {
          const neutralBytes=Uint8Array.from(atob(root.NEUTRAL_DRIVER_HAND_GLB),c=>c.charCodeAt(0));
          new THREE.GLTFLoader().parse(neutralBytes.buffer,'',asset=>{
            if(disposed){disposeCarTemplate(asset.scene);return;}
            const meshes=[];asset.scene.traverse(o=>{if(o.isMesh)meshes.push(o);});
            if(meshes.length!==1||meshes[0].geometry.attributes.position.count!==sourceGeometry.attributes.position.count){
              disposeCarTemplate(asset.scene);console.warn('Neutral glove geometry differs; retaining procedural grip');return;
            }
            neutralGeometry=meshes[0].geometry;driverGeometries.add(neutralGeometry);
            // The geometry borrows the existing glove material and source UVs; its export has no colour atlas.
            for(const mesh of meshes)mesh.material.dispose();
            handPaint(teamDef(teamId));
          },error=>console.warn('Neutral glove unavailable; retaining procedural grip',error));
        } else console.warn('Neutral glove asset missing; retaining procedural grip for other teams');
      },error=>console.warn('Driver glove unavailable; retaining loading hands',error));
    }
    const fg = new THREE.PlaneGeometry(0.118, 0.079); fg.rotateY(-Math.PI / 2);
    const face = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ map: dashTex, toneMapped: false })); face.position.set(-0.0052, 0.013, 0); wheelSpin.add(face);
    // One transparent label sheet, kept on the rigid wheel frame so the text follows steering exactly.
    const labelCv=document.createElement('canvas'); labelCv.width=1024; labelCv.height=768;
    const labels=labelCv.getContext('2d'); labels.textAlign='center'; labels.textBaseline='middle';
    labels.font='600 30px Arial'; labels.fillStyle='#bcc0c5';
    const label=(text,y,z)=>labels.fillText(text,(z/.22+.5)*1024,(.5-(y+.006)/.16)*768);
    for(const [text,y,z] of [['RAD',.051,-.079],['PIT',.023,-.079],['N',-.005,-.079],['AERO',.051,.079],['OT',.023,.079],['OK',-.005,.079],['BB',-.061,-.042],['DIFF',-.061,0],['MODE',-.061,.042]])label(text,y,z);
    const labelTex=new THREE.CanvasTexture(labelCv); labelTex.encoding=THREE.sRGBEncoding; labelTex.anisotropy=4;
    const labelGeo=new THREE.PlaneGeometry(.22,.16); labelGeo.rotateY(-Math.PI/2);
    const labelFace=new THREE.Mesh(labelGeo,new THREE.MeshBasicMaterial({map:labelTex,transparent:true,depthWrite:false,toneMapped:false}));
    labelFace.name='shared-wheel-control-labels'; labelFace.position.set(-.0145,-.006,0); wheelSpin.add(labelFace);
    rig.traverse(o => { o.castShadow = false; o.receiveShadow = false; });
  }
  const sharedHub = wheelSpin.parent, stockHub = sharedHub.position.clone();
  const sharedShell = rig.children.filter(part => part !== sharedHub && !arms.some(a => a.arm === part));
  const sharedWheel = wheelSpin.children.filter(part => part.isMesh && part.name !== 'legacy-hands');
  const driverOffset = new THREE.Vector3();
  let lastFit = null;

  function releaseTeamPov() {
    const holder = teamPov; teamPov = null;
    if (!holder) return;
    if (holder.fitted && lastFit === holder) {
      lastFit = null; sharedHub.position.copy(stockHub); armAngle = NaN;
    }
    holder.controller.abort();
    if (holder.group) holder.group.removeFromParent();
    holder.articulation?.dispose();
    holder.blades?.dispose();
    if (holder.borrowedCarbon) {
      holder.borrowedCarbon.map = null;
      holder.borrowedCarbon.bumpMap = null;
    }
    if (holder.mixer) { holder.mixer.stopAllAction(); holder.mixer.uncacheRoot(holder.driver); }
    // These surfaces borrow the shared dashboard and mirror targets; their textures belong to the game.
    for (const face of holder.surfaces) { face.removeFromParent(); face.geometry.dispose(); face.material.dispose(); }
    for (const model of holder.assets) disposeCarTemplate(model);
    holder.assets.length = 0;
  }
  function livePovSurface(data, texture, name) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uvs, 2));
    geometry.setIndex(data.indices); geometry.computeVertexNormals();
    const face = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
    face.name = name; return face;
  }
  async function loadPovPart(entry, holder) {
    const response = await fetch(entry.url, { signal: holder.controller.signal });
    if (!response.ok) throw Error('Cockpit HTTP ' + response.status);
    const bytes = await response.arrayBuffer();
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
    if (digest !== entry.sha256) throw Error('Cockpit asset hash differs');
    return new Promise((resolve, reject) => new THREE.GLTFLoader().parse(bytes, '', gltf => {
      if (disposed || teamPov !== holder) { disposeCarTemplate(gltf.scene); reject(Error('Obsolete cockpit load')); return; }
      holder.assets.push(gltf.scene); resolve(gltf);
    }, reject));
  }
  function bindFittedCockpit(holder, gltf) {
    const { profile } = holder, group = gltf.scene, optics = new Map();
    const definition = ARTICULATED_COCKPITS[holder.team];
    const articulated = profile.presentation === definition?.presentation ? definition : null;
    let renderPrimitives = 0, triangles = 0;
    group.traverse(o => {
      if (!o.isMesh) return;
      renderPrimitives++; triangles += o.geometry.index.count / 3;
      const role = o.userData.liveSurface;
      if (role && optics.has(role)) throw Error('Duplicate live cockpit surface');
      if (role) optics.set(role, o);
    });
    const hub = group.getObjectByName(articulated ? articulated.prefix + '_steering_hub' : 'W17_steering_hub');
    const spin = group.getObjectByName(articulated ? articulated.prefix + '_steering_wheel' : 'W17_DEDICATED_WHEEL_STUDY');
    const spinScale = new THREE.Vector3(...(profile.wheelScale ?? [1, 1, 1]));
    if (spin?.parent !== hub || !spin || !hub || spin.scale.distanceTo(spinScale) > 1e-8 || hub.position.distanceTo(new THREE.Vector3(...profile.wheelHub)) > 1e-8 || Math.abs(hub.rotation.z - profile.rakeZ) > 1e-8 ||
        gltf.animations.length || renderPrimitives !== profile.part.renderPrimitives || triangles !== profile.part.triangles) throw Error('Fitted cockpit does not match its profile');
    const shiftLamps = spin.children.filter(mesh => Number.isInteger(mesh.userData.shiftLamp))
      .sort((a,b) => a.userData.shiftLamp - b.userData.shiftLamp);
    if (shiftLamps.length !== (profile.shiftLampCount ?? 0) ||
        shiftLamps.some((mesh,i) => !mesh.isMesh || !mesh.material.emissive || mesh.userData.shiftLamp !== i)) {
      throw Error('Fitted cockpit shift lights do not match its profile');
    }
    if (shiftLamps.length) {
      for (const lamp of shiftLamps) lamp.material = lamp.material.clone();
      holder.shiftLamps = shiftLamps;
    }
    const createSurface = (role, name, texture, side) => {
      const source = optics.get(role);
      if (!source || !source.geometry.attributes.uv) throw Error('Missing fitted cockpit surface ' + role);
      const geometry = source.geometry.clone(); geometry.computeBoundingBox();
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, side }));
      mesh.name = name; mesh.position.copy(source.position); mesh.quaternion.copy(source.quaternion); mesh.scale.copy(source.scale);
      source.visible = false; source.parent.add(mesh); holder.surfaces.push(mesh);
      return mesh;
    };
    holder.mirrors = ['left', 'right'].map(side => createSurface('rear-' + side, 'team-mirror-' + side, mirrorRT.texture, THREE.DoubleSide));
    if (articulated) {
      const wheelFace = spin.getObjectByName('face_carbon_recessed') ??
        spin.getObjectByName(articulated.prefix + '_face_carbon_recessed');
      if (!wheelFace?.isMesh) throw Error('Missing articulated cockpit carbon plate');
      group.traverse(o => { if (o.isMesh && o.parent !== spin) o.receiveShadow = true; });
      const carbon = sharedWheel.find(mesh => mesh.material?.bumpMap)?.material;
      if (carbon && !wheelFace.material.map) {
        holder.borrowedCarbon = wheelFace.material;
        wheelFace.material.map = carbon.map;
        wheelFace.material.bumpMap = carbon.bumpMap;
        wheelFace.material.bumpScale = .00014;
      }
      if (holder.team === 'mclaren' && profile.forwardContext !== 'mcl40-source-front-v1') {
        if (!sourceWheelProfile) sourceWheelProfile = createSourceWheelProfile();
        holder.blades = sourceWheelProfile.createBlades();
        group.add(holder.blades.mesh);
      }
      holder.articulation = mcl40Motion.createDriver(THREE, group, spin, dashTex, suitMat, articulated.shades, profile.risingElbowDegrees, articulated.sleeve, articulated.gloveStyle, articulated.sleeveStyle, articulated.arms, articulated.tripoGlove !== false);
    }
    createSurface('driver-display', 'team-driver-lcd', holder.articulation?.dashboard ?? dashTex, THREE.FrontSide);
    group.name = 'team-pov-' + holder.team; group.visible = false;
    group.userData.carSha = profile.part.sha256;
    group.userData.driverFit = articulated?.driver ?? 'Shared neutral gloves and sleeves';
    holder.frontFlaps = frontFlapsOf(group,profile.part.sha256);
    holder.group = group; holder.spin = spin;
    holder.offset = new THREE.Vector3(...profile.rigDelta);
    holder.sharedHub = hub.position.clone().sub(holder.offset);
    scene.add(group); holder.ready = true; povReady = true; mirrorAge = Infinity;
  }

  function selectTeamPov(id) {
    releaseTeamPov(); povReady = true; povError = ''; mirrorAge = Infinity;
    const entry = root.APEX_TEAM_CARS?.[id];
    const fitted = entry?.fittedCockpit?.exteriorSha256 === entry?.sha256 && !!entry?.fittedCockpit;
    const profile = fitted ? entry.fittedCockpit : entry?.pov;
    if (!profile) return;
    povReady = fitted;
    const holder = { team: id, profile, fitted, controller: new AbortController(), assets: [], surfaces: [], ready: false, angle: NaN };
    teamPov = holder;
    const loading = fitted ? loadPovPart(profile.part, holder).then(gltf => {
      if (!disposed && teamPov === holder) bindFittedCockpit(holder, gltf);
    }) : Promise.all([loadPovPart(profile.car, holder), loadPovPart(profile.driver, holder)]).then(([cockpit, driver]) => {
      if (disposed || teamPov !== holder) return;
      const count = model => { let total = 0; model.traverse(o => { if (o.isMesh) total += o.geometry.index.count / 3; }); return total; };
      if (count(cockpit.scene) !== profile.car.triangles || count(driver.scene) !== profile.driver.triangles) throw Error('Cockpit triangle count differs');
      const skins = []; driver.scene.traverse(o => { if (o.isSkinnedMesh) skins.push(o); });
      const wheel = driver.scene.getObjectByName('ferrari_wheel_rigid');
      if (!wheel || skins.length !== 4 || skins.reduce((n, m) => n + m.skeleton.bones.length, 0) !== 238 || driver.animations.length !== 1) throw Error('Cockpit rig differs');
      if (!cockpit.scene.getObjectByName('body') || !cockpit.scene.getObjectByName('ferrari_cockpit_lining_trial') || !cockpit.scene.getObjectByName('ferrari_halo_reference_trial')) throw Error('Cockpit body parts missing');
      const roadWheels = ['front_left', 'front_right', 'rear_left', 'rear_right'].map(name => cockpit.scene.getObjectByName('wheel_' + name + '_steer'));
      if (roadWheels.some(node => !node)) throw Error('Cockpit wheel assemblies missing');
      // The exterior already owns these identical road-wheel assemblies; keep one rendered set.
      for (const node of roadWheels) { node.visible = false; node.userData.povRoadWheel = true; }
      holder.frontFlaps = frontFlapsOf(cockpit.scene, profile.car.sha256);
      holder.rearFlap = rearFlapOf(cockpit.scene, id, profile.car.sha256);
      holder.driver = driver.scene;
      holder.mixer = new THREE.AnimationMixer(driver.scene);
      holder.action = holder.mixer.clipAction(driver.animations[0]);
      holder.action.setLoop(THREE.LoopOnce, 1); holder.action.clampWhenFinished = true; holder.action.play();
      holder.mixer.setTime(97 / 24); driver.scene.updateMatrixWorld(true);
      const lcd = livePovSurface(profile.surfaces.lcd, dashTex, 'team-driver-lcd');
      lcd.geometry.applyMatrix4(wheel.matrixWorld.clone().invert()); wheel.add(lcd); holder.surfaces.push(lcd);
      holder.mirrors = profile.surfaces.mirrors.map((data, i) => {
        const face = livePovSurface(data, mirrorRT.texture, 'team-mirror-' + (i ? 'right' : 'left'));
        face.geometry.computeBoundingBox();
        cockpit.scene.add(face); holder.surfaces.push(face); return face;
      });
      const group = new THREE.Group(), hub = new THREE.Group();
      group.name = 'team-pov-' + id; hub.name = 'team-driver-hub';
      hub.position.fromArray(profile.wheelHub); hub.rotation.z = profile.rakeZ;
      group.add(cockpit.scene, hub); hub.add(driver.scene); group.visible = false;
      group.userData.driverSha = profile.driver.sha256; group.userData.carSha = profile.car.sha256;
      group.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; if (o.isSkinnedMesh) o.frustumCulled = false; } });
      holder.group = group; scene.add(group); holder.ready = true; povReady = true; mirrorAge = Infinity;
    });
    loading.catch(error => {
      if (disposed || teamPov !== holder) return;
      releaseTeamPov();
      if (fitted) {
        povReady = true;
        console.warn('Apex GP fitted cockpit unavailable, using shared cockpit:', id, error);
        return;
      }
      povReady = false;
      povError = teamDef(id)[1] + ' cockpit could not load. Reload or choose another team.';
      console.error('Apex GP cockpit load:', id, error);
    });
  }
  // The wheel's screen: rev lights along the top, then gear, speed, delta, DRS, assists, tyre temperatures and the ERS store.
  const hVec = new THREE.Vector3(), armEnd=new THREE.Vector3(), armC1=new THREE.Vector3(), armC2=new THREE.Vector3(),
    armCenter=new THREE.Vector3(), armDir=new THREE.Vector3(), armSide=new THREE.Vector3(), armUp=new THREE.Vector3(), armRef=new THREE.Vector3();
  function drawDash() {
    const g = dashCv.getContext('2d'), W = dashCv.width, H = dashCv.height, s = sim;
    g.fillStyle = '#050506'; g.fillRect(0, 0, W, H);
    const frac = clamp((s.rpm - 6500) / (CAR.limiter - 700 - 6500), 0, 1), lit = Math.round(frac * 15), flash = frac >= 1;
    const lamps = teamPov?.shiftLamps;
    if (lamps) for (const [i, lamp] of lamps.entries()) {
      const active = i < Math.round(frac * lamps.length);
      const zone = i / lamps.length;
      const color = flash || zone >= 2/3 ? 0x4a7dff : zone < 1/3 ? 0x2bd96b : 0xff3b30;
      lamp.material.emissive.setHex(active ? color : 0).convertSRGBToLinear();
      lamp.material.emissiveIntensity = active ? 1.25 : 0;
    }
    for (let i = 0; i < 15; i++) { g.fillStyle = flash ? '#4a7dff' : i < lit ? (i < 5 ? '#2bd96b' : i < 10 ? '#ff3b30' : '#4a7dff') : '#1d2026'; g.beginPath(); g.arc(24 + i * 24, 18, 8, 0, TAU); g.fill(); }
    g.fillStyle = '#000'; g.fillRect(4, 38, W - 8, H - 42); g.strokeStyle = '#30343c'; g.lineWidth = 3; g.strokeRect(4, 38, W - 8, H - 42);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    g.font = '800 132px "Barlow Condensed", Arial, sans-serif'; g.fillText(s.gear === -1 ? 'R' : s.gear === 0 ? 'N' : String(s.gear), 192, 132);
    const mph = s.setup.units === 'mph';
    g.font = '700 52px "Barlow Condensed", Arial, sans-serif'; g.fillText(String(Math.round(s.speed * (mph ? 2.237 : 3.6))), 70, 106);
    g.font = '600 16px Arial, sans-serif'; g.fillStyle = '#8b93a0'; g.fillText(mph ? 'MPH' : 'KM/H', 70, 142); g.fillText('LAP ' + Math.max(1, s.lap), 314, 64);
    g.fillText(Math.round(s.tyreT[0]) + '°  ' + Math.round(s.tyreT[1]) + '°', 70, 64);
    const d = s.delta();
    g.font = '700 38px "Barlow Condensed", Arial, sans-serif'; g.fillStyle = d === null ? '#8b93a0' : d <= 0 ? '#2bd96b' : '#ff5a4f';
    g.fillText(d === null ? '-.---' : (d > 0 ? '+' : '') + d.toFixed(2), 314, 102);
    const drs = s.drsOpen || s.inDrsZone();
    g.fillStyle = s.drsOpen ? '#2bd96b' : drs ? '#f5c400' : '#22252b'; g.fillRect(272, 128, 84, 28);
    g.fillStyle = drs ? '#000' : '#6b7380'; g.font = '700 17px Arial, sans-serif'; g.fillText('AERO', 314, 143);
    for (const [on, t, x] of [[s.tcActive, 'TC', 44], [s.absActive, 'ABS', 96]]) { g.fillStyle = on ? '#f5c400' : '#3a3f48'; g.fillText(t, x, 184); }
    g.fillStyle = '#8b93a0'; g.font = '600 15px Arial, sans-serif'; g.fillText('ERS ' + Math.round(clamp(s.ers / CAR.ersCap, 0, 1) * 100) + '%', 314, 184);
    g.fillStyle = '#22252b'; g.fillRect(22, 212, 340, 18); g.fillStyle = '#f5c400'; g.fillRect(22, 212, 340 * clamp(s.ers / CAR.ersCap, 0, 1), 18);
    dashTex.needsUpdate = true;
  }
  function renderCockpitMirrors(pov) {
    const faces = pov ? pov.mirrors : sharedMirrors;
    const tile = mirrorRT.width / 2, height = mirrorRT.height;
    const wasVisible = car.visible, rigWasVisible = rig.visible, povWasVisible = pov?.group.visible;
    const updateShadows = renderer.shadowMap.autoUpdate, previousTarget = renderer.getRenderTarget();
    car.visible = false; rig.visible = false; renderer.shadowMap.autoUpdate = false;
    if (pov) pov.group.visible = false;
    mirrorRT.scissorTest = true;
    try {
      for (const [i, face] of faces.entries()) {
        face.updateWorldMatrix(true, false);
        face.geometry.boundingBox.getCenter(mirrorCam.position).applyMatrix4(face.matrixWorld);
        mirrorCam.up.set(0, 1, 0).applyQuaternion(car.quaternion);
        mirrorLook.set(-Math.cos(mirrorYaw), -0.035, (i ? 1 : -1) * Math.sin(mirrorYaw));
        mirrorLook.applyQuaternion(car.quaternion).add(mirrorCam.position);
        mirrorCam.lookAt(mirrorLook);
        // Existing face UVs put the left mirror in the high-U tile.
        mirrorRT.viewport.set(i ? 0 : tile, 0, tile, height);
        mirrorRT.scissor.copy(mirrorRT.viewport);
        renderer.setRenderTarget(mirrorRT); renderer.render(scene, mirrorCam);
      }
    } finally {
      mirrorRT.viewport.set(0, 0, mirrorRT.width, height);
      mirrorRT.scissor.copy(mirrorRT.viewport); mirrorRT.scissorTest = false;
      renderer.setRenderTarget(previousTarget); renderer.shadowMap.autoUpdate = updateShadows;
      car.visible = wasVisible; rig.visible = rigWasVisible;
      if (pov) pov.group.visible = povWasVisible;
    }
  }

  // Called every frame just before rendering. Returns true when the body must be hidden for the main pass.
  const w17Axis = new THREE.Vector3(), w17Center = new THREE.Vector3(), w17Direction = new THREE.Vector3(), w17Cross = new THREE.Vector3(),
    w17Offset = new THREE.Vector3(), w17Point = new THREE.Vector3(), w17Turn = new THREE.Quaternion(), w17Section = new THREE.Quaternion();
  function smoothW17(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function w17SleeveParameters(angle, rule) {
    const { early, late, ramp, window } = rule, magnitude = Math.abs(angle);
    const k = smoothW17((magnitude - ramp[0]) / (ramp[1] - ramp[0]));
    if (!k) return null;
    const phase = clamp((magnitude - window[0]) / (window[1] - window[0]), 0, 1), blend = smoothW17(phase);
    const mix = (a, b) => a.map((n, i) => (1 - blend) * n + blend * b[i]);
    const bend = mix(early.bend, late.bends[0]), roll = mix(early.roll, late.roll), gate = mix(early.gate, late.gate);
    if (rule.midBend) {
      const weight = 16 * phase * phase * (1 - phase) * (1 - phase);
      for (let i = 0; i < 3; i++) bend[i] += rule.midBend[i] * weight;
    }
    const sign = angle < 0 ? -1 : 1;
    return (sign < 0 ? [1, 0] : [0, 1]).map(i => ({gate, roll: roll[i] * k * sign * Math.PI / 180,
      offset: bend.map(n => (i ? -n : n) * k), window: late.bendWindow, fraction: late.fraction}));
  }
  function poseW17SleeveRing(position, j, route) {
    const t = j / 24, u = 1 - t, [start, on, off, end] = route.gate;
    if (t <= start || t >= end) return;
    const a = (t - start) / (on - start), b = (t - off) / (end - off);
    const p = smoothW17(a), q = smoothW17(b);
    const dp = a > 0 && a < 1 ? 6 * a * (1 - a) / (on - start) : 0;
    const dq = b > 0 && b < 1 ? 6 * b * (1 - b) / (end - off) : 0;
    const alpha = p * (1 - q), dAlpha = dp * (1 - q) - p * dq;
    const hump = 16 * t * t * u * u, dHump = 32 * t * u * (1 - 2 * t);
    const theta = route.roll * alpha * hump, dTheta = route.roll * (dAlpha * hump + alpha * dHump);
    w17Axis.copy(armEnd).normalize();
    w17Center.copy(armCenter).applyAxisAngle(w17Axis, theta);
    w17Direction.copy(armC1).multiplyScalar(3 * u * u - 6 * u * t).addScaledVector(armC2, 6 * u * t - 3 * t * t)
      .addScaledVector(armEnd, 3 * t * t).applyAxisAngle(w17Axis, theta).addScaledVector(w17Cross.crossVectors(w17Axis, w17Center), dTheta);
    const s = (t - route.window[0]) / (route.window[1] - route.window[0]);
    if (s > 0 && s < 1) {
      const v = 1 - s;
      w17Offset.fromArray(route.offset);
      w17Center.addScaledVector(w17Offset, 16 * s * s * v * v);
      w17Direction.addScaledVector(w17Offset, 32 * s * v * (1 - 2 * s) / (route.window[1] - route.window[0]));
    }
    w17Turn.setFromUnitVectors(armDir, w17Direction.normalize());
    w17Section.identity().slerp(w17Turn, route.fraction);
    for (let k = 0; k <= 24; k++) {
      const vertex = j * 25 + k;
      w17Point.fromBufferAttribute(position, vertex).sub(armCenter).applyQuaternion(w17Section).add(w17Center);
      position.setXYZ(vertex, w17Point.x, w17Point.y, w17Point.z);
    }
  }

  function poseCockpit(dtF, sourceWheelCockpit) {
    const pov = teamPov && teamPov.ready ? teamPov : null;
    // Body meshes are separate from wheel assemblies in both the original and per-team hierarchies.
    if (!bodyMeshes && carReady) { bodyMeshes = []; car.traverse(o => { if (o.isMesh && o.userData.carBody) bodyMeshes.push({ o, wasVisible: true }); }); }
    const fit = pov?.fitted ? pov : null;
    rig.position.copy(car.position); rig.rotation.copy(car.rotation);
    if (fit) rig.position.add(driverOffset.copy(fit.offset).applyQuaternion(car.quaternion));
    if (fit !== lastFit) {
      sharedHub.position.copy(fit ? fit.sharedHub : stockHub);
      armAngle = NaN; lastFit = fit;
    }
    wheelSpin.rotation.x = clamp((sim.roadAngle || 0) / CAR.maxLock, -1, 1) * Math.PI; // 360° total travel, ±180° at full lock
    if (pov) {
      pov.group.position.copy(car.position); pov.group.quaternion.copy(car.quaternion);
      if (pov.angle !== wheelSpin.rotation.x) {
        pov.angle = wheelSpin.rotation.x;
        if (fit) {
          fit.spin.rotation.x = pov.angle;
          fit.articulation?.updatePose(pov.angle);
        }
        else {
          const frame = pov.angle >= 0 ? 97 + pov.angle / Math.PI * 48 : 193 - pov.angle / Math.PI * 48;
          pov.action.reset().play(); pov.mixer.setTime(frame / 24);
          pov.group.userData.steeringFrame = frame;
        }
      }
    }
    for (const t of frontTyres) t.rotation.y = -(sim.roadAngle || 0);
    ringMat.color.setHex(RING[sim.setup.compound] || RING.soft);
    rig.updateMatrixWorld(true);
    // shortcut: curved sleeves follow fixed shoulders; use a full driver rig for elbow motion and hand-over-hand steering.
    if ((!pov || (fit && !fit.articulation)) && armAngle!==wheelSpin.rotation.x) {
      armAngle=wheelSpin.rotation.x;
      const route = fit?.profile.sleeveRule ? w17SleeveParameters(armAngle * 180 / Math.PI, fit.profile.sleeveRule) : null;
      for (const [i, a] of arms.entries()) {
        a.hand.getWorldPosition(hVec); armEnd.copy(a.arm.worldToLocal(hVec));
        a.tip.getWorldPosition(hVec); a.arm.worldToLocal(hVec).sub(armEnd).normalize();
        armC1.copy(armEnd).multiplyScalar(.4); armC2.copy(armEnd).addScaledVector(hVec,-.10);
        const position=a.arm.geometry.attributes.position;
        for (let j=0;j<=24;j++) {
          const t=j/24,u=1-t;
          armCenter.copy(armC1).multiplyScalar(3*u*u*t).addScaledVector(armC2,3*u*t*t).addScaledVector(armEnd,t*t*t);
          armDir.copy(armC1).multiplyScalar(3*u*u-6*u*t).addScaledVector(armC2,6*u*t-3*t*t).addScaledVector(armEnd,3*t*t).normalize();
          armRef.set(0,Math.abs(armDir.z)>.9?1:0,Math.abs(armDir.z)>.9?0:1);
          armSide.crossVectors(armDir,armRef).normalize(); armUp.crossVectors(armDir,armSide);
          for (let k=0;k<=24;k++) {
            const angle=k/24*TAU,r=.045-.023*t+.004*Math.sin(t*Math.PI)+.0018*Math.sin(t*38+angle*3)*Math.sin(t*Math.PI);
            hVec.copy(armCenter).addScaledVector(armSide,Math.cos(angle)*r).addScaledVector(armUp,Math.sin(angle)*r*.86);
            position.setXYZ(j*25+k,hVec.x,hVec.y,hVec.z);
          }
          if (route) poseW17SleeveRing(position, j, route[i]);
        }
        position.needsUpdate=true; a.arm.geometry.computeVertexNormals(); a.arm.geometry.computeBoundingSphere();
      }
    }
    if ((dashT += dtF) > 0.08) { dashT = 0; drawDash(); }
    fit?.articulation?.refreshDisplay();
    fit?.blades?.showAligned(sourceWheelCockpit);
    // Mirrors keep their first usable image even on low quality. Low refreshes at 1 Hz and half resolution;
    // medium/high retain every-third-frame updates without the player's car or a second shadow pass.
    mirrorAge += dtF;
    const mirrorWidth = state.quality > 0 ? 640 : 320;
    if (mirrorRT.width !== mirrorWidth) { mirrorRT.setSize(mirrorWidth, mirrorWidth / 5); mirrorAge = Infinity; }
    if (mirrorAge === Infinity || (state.quality > 0 ? mirrorTick++ % 3 === 0 : mirrorAge >= 1)) {
      mirrorAge = 0; renderCockpitMirrors(pov);
    }
    return true;
  }

  // Each opponent leases its own team's geometry; teammates share the same loaded template.
  let race = null, tt = null; const opp = [];
  function clearOpponents() {
    for (const holder of opp) { scene.remove(holder.group); releaseCar(holder); }
    opp.length = 0;
  }
  function buildOpponents() {
    const owner = race;
    for (const c of owner.cars) {
      if (!c.ai) continue;
      const group = new THREE.Group(); group.name = 'opponent-' + c.code; group.userData.modelTeam = c.team; group.visible = false; scene.add(group);
      const holder = { group, car: c, wheels: [], sk: new Float32Array(12), lease: acquireCar(c.team), model: null, loaded: false, error: '' }; opp.push(holder);
      holder.lease.promise.then(model => {
        if (disposed || race !== owner || !opp.includes(holder)) return;
        holder.model = cloneCar(model); holder.rearFlap = rearFlapOf(holder.model);
        holder.rearRainLampMaterial = rearRainLampMaterialOf(holder.model);
        holder.frontFlaps = frontFlapsOf(holder.model, model.userData.modelSha); group.add(holder.model); holder.wheels = wheelsOf(group); holder.loaded = true;
      }).catch(error => {
        if (disposed || race !== owner || !opp.includes(holder)) return;
        releaseCar(holder); holder.error = teamDef(c.team)[1] + ' opponent could not load. Return to the menu and try again.'; console.error('Apex GP opponent load:', c.team, error);
      });
    }
  }
  function endRace() { if (!race) return; clearOpponents(); race = null; sim.inRace = false; sim.resetSession(); Object.assign(sim, tt); }
  function poseCar(group, whs, s, dtF) {
    const roll = clamp(s.ay / G * 0.006, -0.025, 0.025);
    // drawn where the car is now, not at the last 240 Hz step: the leftover time varies frame to frame and showed as judder at speed
    const rough = s.speed < 5 ? 0 : s.surf.some(n => LOOSE[n]) ? 0.035 : s.surf.indexOf('kerb') >= 0 ? 0.02 : 0; // the body jiggles over kerbs and rough ground
    group.position.set(s.x + s.vx * acc, Math.random() * rough, s.z + s.vz * acc);
    group.rotation.set(roll, -s.psi, clamp(-s.ax / G * 0.006, -0.02, 0.02));
    const vxCar = s.vx * Math.cos(s.psi) + s.vz * Math.sin(s.psi);
    for (const wh of whs) {
      if (wh.w < 2) wh.steer.rotation.y = -(s.roadAngle || 0);
      if (!s.lock[wh.w]) wh.spin.rotation.z -= vxCar / wh.radius * dtF * (s.spin[wh.w] ? 1.7 : 1);
      if (wh.glow) { // dull red from ~550 °C, orange-yellow by 950 °C
        const k = clamp((s.brakeT[wh.w] - 540) / 410, 0, 1), gm = wh.glow.material;
        wh.glow.visible = k > 0.02; gm.opacity = 0.15 + 0.5 * k; gm.color.setRGB(1, 0.12 + 0.22 * k, 0.02 + 0.03 * k); if (composer && state.quality === 2) gm.color.multiplyScalar(1 + 1.2 * k); // over 1.0 so the disc blooms
      }
    }
    return roll;
  }

  // ghost of the best lap: a translucent copy of the car (shares its geometry) replaying sim.bestRec
  const ghostMat = new THREE.MeshStandardMaterial({ color: 0x2f7dff, emissive: 0x0b3dff, emissiveIntensity: 0.9, roughness: 0.6, envMapIntensity: 0.3, transparent: true, opacity: 0.4 });
  let ghost = null, ghostLease = null, ghostWheels = []; const gp = {};
  function clearGhost() {
    if (ghost) scene.remove(ghost); ghost = null; ghostWheels = [];
    if (ghostLease) ghostLease.release(); ghostLease = null;
  }
  function makeGhost() {
    ghostLease = acquireCar(teamId); ghost = new THREE.Group(); ghost.name = 'ghost-car'; ghost.userData.modelTeam = teamId;
    const model = playerCar.model.clone(true);
    const flap = rearFlapOf(model);
    if (flap) flap.rotation.z = 0; // best-lap records do not include AERO state
    const front = frontFlapsOf(model,model.userData.modelSha);
    if (front) for (const {leaf} of front.parts) leaf.quaternion.identity();
    ghost.add(model); ghost.visible = false;
    // Qualified paint-only supports must not become filled mapless ghost faces.
    ghost.traverse(o => { if (o.isMesh) { o.material = ghostMat; o.castShadow = o.receiveShadow = false; if (o.userData.glow || o.userData.paintSupport === true) o.visible = false; } });
    ghostWheels = wheelsOf(ghost); scene.add(ghost);
  }
  const STORE = 'apexgp.best.v1' + (track.id === 'kestrel' ? '' : '.' + track.id); // one saved best lap per circuit
  let savedRec = null;
  function saveBest() {
    savedRec = sim.bestRec;
    try {
      const r = savedRec, o = { L: Math.round(track.L), lapTime: r.lapTime, sectors: r.sectors, lap: r.lap };
      for (const k of REC_KEYS) o[k] = Array.from(r[k], v => Math.round(v * 1000) / 1000);
      localStorage.setItem(STORE, JSON.stringify(o));
    } catch (e) { /* storage blocked or full: the best lap just lasts for this session */ }
  }
  try {
    const o = JSON.parse(localStorage.getItem(STORE) || 'null'), r = newRec(track);
    if (o && o.L === Math.round(track.L) && o.lapTime > 0 && REC_KEYS.every(k => Array.isArray(o[k]) && o[k].length === r.n)) {
      for (const k of REC_KEYS) r[k].set(o[k]);
      Object.assign(r, { lapTime: o.lapTime, sectors: o.sectors, lap: o.lap, valid: true });
      sim.bestRec = savedRec = r; sim.bestLap = r.lapTime; if (Array.isArray(o.sectors) && o.sectors.length === 3) sim.bestSectors = o.sectors.slice();
    }
  } catch (e) { /* no stored lap */ }

  // tyre smoke
  const smokeN = 160, smokeGeo = new THREE.BufferGeometry(), smokePos = new Float32Array(smokeN * 3), smokeLife = new Float32Array(smokeN);
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smokeTex = canvasTex(64, 64, (x, w, h) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(235,235,235,0.55)'); g.addColorStop(1, 'rgba(235,235,235,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({ size: 3.2, map: smokeTex, transparent: true, depthWrite: false, opacity: 0.32 }));
  smoke.frustumCulled = false; scene.add(smoke); let smokeIdx = 0;
  for (let i = 0; i < smokeN; i++) smokePos[i * 3 + 1] = -100;

  // skid marks: one mesh, a ring buffer of quads laid wherever a tyre slides on tarmac; they stay for the session
  const SKN = 4000, skPos = new Float32Array(SKN * 12), skCol = new Float32Array(SKN * 16), skGeo = new THREE.BufferGeometry();
  { const ix = new Uint16Array(SKN * 6); for (let q = 0; q < SKN; q++) ix.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 1, q * 4 + 3, q * 4 + 2], q * 6);
    skGeo.setIndex(new THREE.BufferAttribute(ix, 1)); }
  skGeo.setAttribute('position', new THREE.BufferAttribute(skPos, 3)); skGeo.setAttribute('color', new THREE.BufferAttribute(skCol, 4));
  const skMesh = new THREE.Mesh(skGeo, new THREE.MeshBasicMaterial({ color: 0x08080a, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); // quads wind either way depending on travel direction
  skMesh.frustumCulled = false; skMesh.renderOrder = 2; scene.add(skMesh);
  let skN = 0, skDirty = false; const mySk = new Float32Array(12);
  function clearSkids() { skPos.fill(0); skCol.fill(0); skN = 0; skDirty = true; mySk.fill(0); for (const o of opp) o.sk.fill(0); }
  function laySkids(s, st) { // st: per wheel [lastX, lastZ, wasSliding]
    const cf = Math.cos(s.psi), sf = Math.sin(s.psi);
    for (let w = 0; w < 4; w++) {
      const a = s.lock[w] ? 0.8 : s.spin[w] ? 0.62 : clamp((Math.abs(s.alpha[w]) - 0.1) / 0.12, 0, 0.55);
      const on = a > 0.05 && s.speed > 6 && (s.surf[w] === 'asphalt' || s.surf[w] === 'kerb');
      const x = s.x + cf * XW[w] - sf * YW[w], z = s.z + sf * XW[w] + cf * YW[w], o = w * 3;
      if (on && st[o + 2]) {
        const dx = x - st[o], dz = z - st[o + 1], d = Math.hypot(dx, dz);
        if (d < 0.3) continue; // too short to draw yet: keep the old end point
        if (d < 4) {
          const px = -dz / d * 0.17, pz = dx / d * 0.17, q = (skN++ % SKN), p = q * 12, c = q * 16;
          skPos[p] = st[o] + px; skPos[p + 2] = st[o + 1] + pz; skPos[p + 3] = st[o] - px; skPos[p + 5] = st[o + 1] - pz;
          skPos[p + 6] = x + px; skPos[p + 8] = z + pz; skPos[p + 9] = x - px; skPos[p + 11] = z - pz;
          skPos[p + 1] = skPos[p + 4] = skPos[p + 7] = skPos[p + 10] = 0.016;
          for (let v = 0; v < 4; v++) { skCol[c + v * 4] = skCol[c + v * 4 + 1] = skCol[c + v * 4 + 2] = 1; skCol[c + v * 4 + 3] = a; }
          skDirty = true;
        }
      }
      st[o] = x; st[o + 1] = z; st[o + 2] = on ? 1 : 0;
    }
  }
  // sparks: the plank strikes the track over two bumps on the straights, on kerbs at speed, and in any impact
  const SPN = 260, spPos = new Float32Array(SPN * 3), spVel = new Float32Array(SPN * 3), spLife = new Float32Array(SPN), spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  for (let i = 0; i < SPN; i++) spPos[i * 3 + 1] = -100;
  const sparks = new THREE.Points(spGeo, new THREE.PointsMaterial({ color: 0xffc070, size: 0.11, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  sparks.frustumCulled = false; scene.add(sparks); let spN = 0;
  const BUMPS = [560, 2640];
  function sparkCar(s, dtF) {
    let rate = 0;
    for (const b of BUMPS) if (s.s > b && s.s < b + 45 && s.speed > 68) rate = 260;
    if (s.speed > 35 && s.surf.indexOf('kerb') >= 0) rate = Math.max(rate, 90);
    if (s.impact > 2) rate = 2500;
    let n = rate * dtF; n = (n | 0) + (Math.random() < n % 1 ? 1 : 0);
    const cf = Math.cos(s.psi), sf = Math.sin(s.psi);
    while (n-- > 0) {
      const k = (spN++ % SPN) * 3, back = -1.2 - Math.random() * 1.2, side = (Math.random() - 0.5) * 1.1;
      spPos[k] = s.x + cf * back - sf * side; spPos[k + 1] = 0.05; spPos[k + 2] = s.z + sf * back + cf * side;
      spVel[k] = s.vx * 0.5 + (Math.random() - 0.5) * 5; spVel[k + 1] = 1 + Math.random() * 3.5; spVel[k + 2] = s.vz * 0.5 + (Math.random() - 0.5) * 5;
      spLife[k / 3] = 0.25 + Math.random() * 0.4;
    }
  }

  // rain: streaks in a box that travels with the camera
  const RN = 700, rainPos = new Float32Array(RN * 6), rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xcfd8e0, transparent: true, opacity: 0.35, depthWrite: false }));
  rain.frustumCulled = false; rain.visible = false; scene.add(rain);
  const rainSeed = new Float32Array(RN * 3); for (let i = 0; i < RN * 3; i++) rainSeed[i] = Math.random();
  function updateRain(now) {
    rain.visible = state.wet; if (!state.wet) return;
    const t = now / 1000, cx = camera.position.x, cz = camera.position.z, lean = clamp(sim.speed / 40, 0, 1.6); // streaks lean back as you go faster
    const fx = Math.cos(sim.psi), fz = Math.sin(sim.psi);
    for (let i = 0; i < RN; i++) {
      const o = i * 6, x = cx + (rainSeed[i * 3] - 0.5) * 44, z = cz + (rainSeed[i * 3 + 2] - 0.5) * 44, y = 14 - ((rainSeed[i * 3 + 1] * 14 + t * 22) % 14);
      rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z;
      rainPos[o + 3] = x + fx * lean * 0.9; rainPos[o + 4] = y + 0.9; rainPos[o + 5] = z + fz * lean * 0.9;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }

  // ---- input ----
  const keys = new Set(), edges = [];
  let pad = { prev: [] };
  function readPad() {
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.mapping === 'standard') : null;
    if (!gp) return null;
    const b = i => gp.buttons[i] ? gp.buttons[i].value : 0;
    const pressed = i => gp.buttons[i] && gp.buttons[i].pressed;
    [[5, 'up'], [4, 'down'], [3, 'cam'], [2, 'drs'], [1, 'ot'], [9, 'pause']].forEach(([i, e]) => { if (pressed(i) && !pad.prev[i]) edges.push(e); pad.prev[i] = pressed(i); });
    let st = gp.axes[0] || 0; st = Math.abs(st) < 0.06 ? 0 : Math.sign(st) * Math.pow((Math.abs(st) - 0.06) / 0.94, 1.4);
    return { analog: true, steer: st, throttle: b(7), brake: b(6) };
  }
  const KEYMAP = { KeyE: 'up', ShiftRight: 'up', KeyQ: 'down', ControlRight: 'down', KeyC: 'cam', KeyX: 'drs', Space: 'ot', Escape: 'pause', KeyP: 'pause', KeyR: 'reset', KeyM: 'mute', KeyL: 'line', KeyG: 'ghost', KeyT: 'tel', KeyB: 'fx' };

  // ---- loop ----
  const audio = new Audio();
  audio.volume = clamp(opts.setup && Number.isFinite(opts.setup.volume) ? opts.setup.volume : 1, 0, 1);
  const CAMS = ['CHASE', 'T-CAM', 'COCKPIT'];
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const nearCars = [{ rpm: 0, dist: 0, closing: 0, pan: 0 }, { rpm: 0, dist: 0, closing: 0, pan: 0 }, { rpm: 0, dist: 0, closing: 0, pan: 0 }];
  const prevCamPos = new THREE.Vector3(), camVel = new THREE.Vector3();
  let havePrevCam = false;
  const vF = new THREE.Vector3(), vC = new THREE.Vector3(), vT = new THREE.Vector3();
  let hadWheel = false;
  let fps = 60, camPsi = sim.psi, headYaw = 0, shake = 0, last = performance.now(), acc = 0, telT = 0, raf = 0, orbit = 0;
  const DT = 1 / 240;

  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, pr = prFor(state.quality);
    if (Math.abs(pr - renderer.getPixelRatio()) > 0.02) renderer.setPixelRatio(pr);
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    // setPixelRatio can resize the canvas before this call. Keep post-processing
    // in sync independently, including quality and device-pixel-ratio changes.
    if (composer && (composer.renderTarget1.width !== w * renderer.getPixelRatio() || composer.renderTarget1.height !== h * renderer.getPixelRatio())) {
      composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
    }
  }
  // Bloom (vendor/postfx.js, optional): the scene is tone-mapped into a multisampled half-float target, so only things
  // brighter than paper white bloom: brake discs, sparks, start lights, the low sun.
  let composer = null;
  if (THREE.EffectComposer && THREE.UnrealBloomPass && renderer.capabilities.isWebGL2) {
    composer = new THREE.EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { samples: 4, type: THREE.HalfFloatType }));
    composer.addPass(new THREE.RenderPass(scene, camera));
    composer.addPass(new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.3, 0.93));
    composer.addPass(new THREE.ShaderPass(THREE.GammaCorrectionShader));
    sparks.material.color.multiplyScalar(3);
  }
  // Quality steps down by itself if the frame rate is poor: 2 = bloom, 1 = no bloom and fewer pixels, 0 = also smaller shadows.
  // The drawing buffer is held to a pixel budget, not a fixed ratio: on a 4K or high-DPI screen a ratio of 1.75 meant up to 25
  // megapixels through 4x MSAA and bloom. 3.7 MP is 2560x1440.
  const PIXELS = [1.2e6, 2.2e6, 3.7e6];
  const prFor = (q) => clamp(Math.sqrt(PIXELS[q] / ((canvas.clientWidth || 1) * (canvas.clientHeight || 1))), 0.5, Math.min(window.devicePixelRatio || 1, 2));
  // Graphics mode: 'auto' (default) starts at the top level and times the menu's own frames once the car has loaded; under 48 fps it
  // steps down and times again, so a slow machine is settled about a second after loading. A software renderer goes straight to the
  // bottom. A level chosen by hand is kept and never changed.
  let slowN = 0, frameN = 0, gfxAuto = opts.quality === undefined || opts.quality === 'auto', bench = gfxAuto ? { n: 0, ms: 0 } : null;
  let gpuName = '';
  try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); gpuName = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ''); } catch (e) { /* not exposed */ }
  function benchStep(ms) {
    if (!bench || !carReady || ms > 250 || ms <= 0) return; // hidden tab or a hitch: not a measurement
    if (++bench.n <= 20) return; // let shaders compile and the model upload first
    bench.ms += ms;
    if (bench.n < 80) return;
    const f = 60000 / bench.ms;
    if (f < 48 && state.quality > 0) { setQuality(state.quality - 1); bench = { n: 0, ms: 0 }; } else bench = null;
  }
  function setQuality(q) {
    state.quality = q = clamp(q, 0, 2);
    renderer.setPixelRatio(prFor(q));
    const size = q === 0 ? 1024 : 2048;
    for (const f of flora) { if (!f.userData.n) f.userData.n = f.count; f.count = Math.ceil(f.userData.n * (q === 0 ? 0.5 : 1)); } // half the trees on LOW
    if (sunLight.shadow.mapSize.x !== size) { sunLight.shadow.mapSize.set(size, size); if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; } }
  }

  function handleEdge(e) {
    if (e === 'pause') { if (opts.controls) opts.controls.silence(); if (state.phase === 'run' || state.phase === 'lights') { state.phase = 'paused'; } else if (state.phase === 'paused') { state.phase = 'run'; state.tel = false; } else state.tel = false; return; }
    if (e === 'tel') { showTel(!state.tel); return; }
    if (e === 'ghost') { state.ghost = !state.ghost; return; }
    if (e === 'fx') { gfxAuto = false; bench = null; setQuality(state.quality === 0 ? 2 : state.quality - 1); sim.flash('GRAPHICS ' + ['LOW', 'MEDIUM', 'HIGH'][state.quality], 1.5); return; }
    if (e === 'mute') { audio.muted = !audio.muted; return; }
    if (e === 'line') { state.lineMode = (state.lineMode + 1) % LINE_MODES.length; return; }
    if (e === 'cam') { state.camMode = (state.camMode + 1) % CAMS.length; return; }
    if (state.phase !== 'run') return;
    if (e === 'up') sim.shift(1);
    else if (e === 'down') sim.shift(-1);
    else if (e === 'drs') { if (sim.inDrsZone()) sim.drsOpen = !sim.drsOpen; }
    else if (e === 'ot') { if (sim.ers > 0) sim.overtake = !sim.overtake; }
    else if (e === 'reset') {
      const tr = track, s = sim.s; sim.placeAt(s, 0); sim.idx = Math.round(s / tr.ds) % tr.N; sim.invalid = true; sim.flash('RECOVERED TO TRACK · LAP INVALID');
    }
  }

  // lap telemetry screen: opening it mid-run pauses, closing it resumes
  function showTel(on) {
    if (on && !sim.lastRec) return;
    if (on && state.phase === 'run') { state.phase = 'paused'; state.telResume = true; }
    else if (!on && state.phase === 'paused' && state.telResume) state.phase = 'run';
    if (!on || state.phase !== 'paused') state.telResume = false;
    state.tel = on;
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    resize();
    if (now > last) fps += (1000 / (now - last) - fps) * 0.05;
    benchStep(now - last);
    const dtF = clamp((now - last) / 1000, 0, 0.05); last = now;
    const wheelIn = opts.controls ? opts.controls.read(edges) : null;
    if (hadWheel && !wheelIn && (state.phase === 'run' || state.phase === 'lights')) { state.phase = 'paused'; keys.clear(); }
    hadWheel = !!wheelIn;
    const padIn = wheelIn ? null : readPad();
    while (edges.length) handleEdge(edges.shift());
    const kb = {
      analog: false,
      throttle: keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0,
      brake: keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0,
      steer: (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0),
    };
    let inp = wheelIn || kb;
    if (padIn && (Math.abs(padIn.steer) > 0.02 || padIn.throttle > 0.02 || padIn.brake > 0.02) && !kb.throttle && !kb.brake && !kb.steer) inp = padIn;

    if (state.phase === 'menu') {
      orbit += dtF * 0.12;
      sim.vx = sim.vz = 0;
    } else if (state.phase === 'lights') {
      if (modelsReady()) state.lightsT += dtF;
      const n = Math.min(5, Math.floor(state.lightsT));
      state.lights = n;
      if (n === 5 && state.lightsT > 5 + state.holdT) { state.lights = 0; state.phase = 'run'; state.outAt = now; state.reaction = null; state.armed = inp.throttle < 0.3; sim.t = 0; sim.lapStart = 0; }
      // revving on the grid
      sim.thr += clamp(inp.throttle - sim.thr, -dtF * 8, dtF * 8);
      sim.rpm = lerp(sim.rpm, CAR.idle + sim.thr * 8500, Math.min(1, dtF * 6));
    } else if (state.phase === 'run' && modelsReady()) {
      if (state.reaction === null && state.armed && inp.throttle > 0.5) state.reaction = (now - state.outAt) / 1000;
      acc += dtF;
      sim.impact = 0;
      if (race) { for (const c of race.cars) c.sim.impact = 0; while (acc >= DT) { race.step(DT, inp); acc -= DT; } if (race.over) state.phase = 'finished'; }
      else while (acc >= DT) { sim.step(DT, inp); acc -= DT; }
    } else if (state.phase === 'finished' && race && modelsReady()) { // the player has taken the flag: the rest of the field races on behind the results
      acc += dtF; sim.impact = 0;
      while (acc >= DT) { race.step(DT, inp); acc -= DT; }
    }
    if (opts.controls && (state.phase === 'paused' || state.phase === 'finished')) opts.controls.silence();
    if (opts.controls) opts.controls.feedback(sim, !!wheelIn && state.phase === 'run' && modelsReady());
    lightMats.forEach((m, i) => m.emissiveIntensity = i < state.lights ? 3.5 : 0);

    // car transforms
    const roll = poseCar(car, wheels, sim, dtF);
    poseRearFlap(playerCar?.rearFlap, sim, dtF);
    poseRearFlap(teamPov?.rearFlap, sim, dtF);
    poseRearRainLights(playerCar, sim);
    poseFrontFlaps(playerCar?.frontFlaps, sim, dtF);
    poseFrontFlaps(teamPov?.frontFlaps, sim, dtF);
    if (race && carReady && !opp.length) buildOpponents();
    for (let k = 0; k < opp.length; k++) {
      const c = race && opp[k].car;
      opp[k].group.visible = !!(c && c.ai && opp[k].loaded);
      if (opp[k].group.visible) {
        poseCar(opp[k].group, opp[k].wheels, c.sim, dtF);
        poseRearFlap(opp[k].rearFlap, c.sim, dtF);
        poseRearRainLights(opp[k], c.sim);
        poseFrontFlaps(opp[k].frontFlaps, c.sim, dtF);
      }
    }
    updateLine();
    if (carReady && !ghost) makeGhost();
    if (ghost) {
      const gr = sim.bestRec;
      ghost.visible = !!(state.ghost && gr && !race && sim.lap >= 1 && state.phase !== 'menu');
      if (ghost.visible) {
        ghostPose(gr, sim.t - sim.lapStart, gp);
        ghost.position.set(gp.x, 0, gp.z); ghost.rotation.y = -gp.psi;
        for (const wh of ghostWheels) wh.spin.rotation.z -= gp.v / wh.radius * dtF;
        ghostMat.opacity = clamp((Math.hypot(gp.x - sim.x, gp.z - sim.z) - 3) / 14, 0.05, 0.42); // fades out as you drive through it
      }
    }
    if (!race && sim.bestRec && sim.bestRec !== savedRec) saveBest();

    // skid marks and sparks for every car on track
    if (state.phase === 'run' || state.phase === 'finished') {
      laySkids(sim, mySk); sparkCar(sim, dtF);
      for (let k = 0; k < opp.length; k++) if (opp[k].group.visible) { laySkids(opp[k].car.sim, opp[k].sk); sparkCar(opp[k].car.sim, dtF); }
    }
    if (skDirty) { skGeo.attributes.position.needsUpdate = skGeo.attributes.color.needsUpdate = true; skDirty = false; }
    for (let i = 0; i < SPN; i++) {
      if (spLife[i] <= 0) continue;
      const k = i * 3; spLife[i] -= dtF; spVel[k + 1] -= 9.81 * dtF;
      spPos[k] += spVel[k] * dtF; spPos[k + 1] += spVel[k + 1] * dtF; spPos[k + 2] += spVel[k + 2] * dtF;
      if (spPos[k + 1] < 0.02) { spPos[k + 1] = 0.02; spVel[k + 1] *= -0.4; }
      if (spLife[i] <= 0) spPos[k + 1] = -100;
    }
    spGeo.attributes.position.needsUpdate = true;
    updateRain(now);
    // smoke from locked/spinning/sliding tyres (and, in the wet, spray off the rear wheels of every car)
    for (let i = 0; i < smokeN; i++) { if (smokeLife[i] > 0) { smokeLife[i] -= dtF; smokePos[i * 3 + 1] += dtF * 0.8; if (smokeLife[i] <= 0) smokePos[i * 3 + 1] = -100; } }
    if (state.phase === 'run' && sim.speed > 4) {
      const cf = Math.cos(sim.psi), sf = Math.sin(sim.psi);
      for (let w = 0; w < 4; w++) {
        const sliding = sim.lock[w] || sim.spin[w] || Math.abs(sim.alpha[w]) > 0.16 || sim.surf[w] === 'gravel' || sim.surf[w] === 'sand'; // loose surfaces throw up dust
        if (!sliding || Math.random() > 0.7) continue;
        const k = smokeIdx++ % smokeN;
        smokePos[k * 3] = sim.x + cf * XW[w] - sf * YW[w]; smokePos[k * 3 + 1] = 0.3; smokePos[k * 3 + 2] = sim.z + sf * XW[w] + cf * YW[w];
        smokeLife[k] = 1.4;
      }
    }
    if (state.wet && (state.phase === 'run' || state.phase === 'finished')) for (let k = -1; k < opp.length; k++) {
      const s = k < 0 ? sim : opp[k].group.visible ? opp[k].car.sim : null;
      if (!s || s.speed < 14 || Math.random() > s.speed / 60) continue;
      const cf = Math.cos(s.psi), sf = Math.sin(s.psi), w = 2 + (Math.random() < 0.5 ? 0 : 1), q = smokeIdx++ % smokeN;
      smokePos[q * 3] = s.x + cf * (XW[w] - 0.8) - sf * YW[w]; smokePos[q * 3 + 1] = 0.5; smokePos[q * 3 + 2] = s.z + sf * (XW[w] - 0.8) + cf * YW[w];
      smokeLife[q] = 0.9;
    }
    smokeGeo.attributes.position.needsUpdate = true;

    // camera
    const f = vF.set(Math.cos(sim.psi), 0, Math.sin(sim.psi));
    let fov = 62;
    shake = sim.surf.some(s => s !== 'asphalt') && sim.speed > 5 ? 0.04 : sim.speed / 95 * 0.006;
    rig.visible = false;
    if (teamPov && teamPov.group) teamPov.group.visible = false;
    mapGroup.visible = !!(state.phase === 'menu' && state.map && !state.poseCam); // a plain false: three.js draws anything whose `visible` is not exactly false
    if (mapGroup.visible) {
      const a = orbit * 1.6 + 0.9, e = mapC.e;
      camera.position.set(mapC.x + Math.cos(a) * e * 1.05, e * 0.72, mapC.z + Math.sin(a) * e * 1.05); camera.lookAt(mapC.x, 0, mapC.z);
      camera.translateX(-e * (state.mapShift || 0)); fov = 42; // shifted so the circuit sits clear of a menu on the left
    } else
    if (state.phase === 'menu' || state.poseCam) { // poseCam {a, r, h}: a fixed view around the car, for screenshots
      const pc = state.poseCam, a = pc ? sim.psi + pc.a : orbit, r = pc ? pc.r : 9;
      camPos.set(sim.x + Math.cos(a) * r, pc ? pc.h : 1.6 + Math.sin(orbit * 0.7) * 0.4, sim.z + Math.sin(a) * r);
      camera.position.copy(camPos); camera.lookAt(sim.x, 0.55, sim.z); fov = 42;
    } else {
      const mode = CAMS[state.camMode], px = car.position.x, pz = car.position.z, pov = teamPov && teamPov.ready ? teamPov : null;
      if (mode === 'CHASE') {
        camPsi += (sim.psi - camPsi) * Math.min(1, dtF * 7);
        const cfc = vC.set(Math.cos(camPsi), 0, Math.sin(camPsi));
        camPos.set(px, 2.05, pz).addScaledVector(cfc, -7.4); // fixed distance: only the yaw trails, so the car no longer pulls away at speed
        camLook.set(px, 0.9, pz).addScaledVector(f, 4);
        fov = 60 + Math.min(6, sim.speed * 0.06);
      } else if (mode === 'T-CAM') {
        camPos.set(px, 1.78, pz).addScaledVector(f, -0.55); camLook.copy(camPos).addScaledVector(f, 30); camLook.y = 0.7; fov = 66 + Math.min(8, sim.speed * 0.08);
      } else {
        // driver's eyes: the head is pushed about by the g-forces and turns into the corner
        headYaw += (clamp(sim.r * 0.3, -0.35, 0.35) - headYaw) * Math.min(1, dtF * 5);
        const side = vC.set(-f.z, 0, f.x);
        const eye = pov ? pov.profile.eye : EYE;
        camPos.set(px, eye[1], pz).addScaledVector(f, eye[0] - clamp(sim.ax / G, -5, 2) * 0.008).addScaledVector(side, -clamp(sim.ay / G, -4, 4) * 0.008);
        camLook.copy(camPos).addScaledVector(f, 30 * Math.cos(headYaw)).addScaledVector(side, 30 * Math.sin(headYaw));
        camLook.y = eye[1] - (pov ? (eye[1] - pov.profile.look[1]) / (pov.profile.look[0] - eye[0]) * 30 : 1.5); fov = pov ? pov.profile.fov : 68;
      }
      rig.visible = mode === 'COCKPIT' && (!pov || pov.fitted);
      if (pov) pov.group.visible = mode === 'COCKPIT';

      camera.position.copy(camPos);
      camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake;
      camera.lookAt(camLook);
      if (mode !== 'CHASE') camera.rotateZ(-roll * 0.6);
    }
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, 0.1); camera.updateProjectionMatrix(); }

    // shadow follows car
    for (const trees of roadsideTrees) {
      const distance=Math.hypot(trees.userData.centre.x-sim.x,trees.userData.centre.z-sim.z), leaves=trees.name==='monza-leaf-sprays';
      trees.visible=!mapGroup.visible && distance<(leaves?350:800);
      trees.castShadow=!leaves && distance<230;
    }
    // Only the woodland around the drivable corridor contributes to the current views and mirrors.
    for (const cell of woodlandChunks) for (const mesh of cell.meshes) mesh.visible=!mapGroup.visible && Math.hypot(cell.x-sim.x,cell.z-sim.z)<900;
    sunLight.position.set(sim.x, 0, sim.z).addScaledVector(sunDir, 200); sunLight.target.position.set(sim.x, 0, sim.z);
    updateWheelCompound(playerCar && playerCar.model,sim.setup.compound);
    for(const holder of opp)updateWheelCompound(holder.model,holder.car.sim.setup.compound);
    const playerModel = playerCar?.model;
    const sourceAudi = teamPov?.ready && teamPov.profile.forwardContext === 'r26-source-front-v1' &&
      playerModel?.userData.modelTeam === 'audi' && playerModel.userData.modelSha === teamPov.profile.exteriorSha256;
    const sourceAudiWheels = sourceAudi && AUDI_ROAD_WHEEL_REVISIONS.includes(playerModel.userData.modelSha);
    const dry = sim.setup.compound !== 'wet';
    const sourceMcLaren = dry && hasReviewedWheelPolicy(playerModel);
    const sourceAston = teamPov?.ready && teamPov.profile.forwardContext === 'amr26-source-front-v1' &&
      playerModel?.userData.modelTeam === 'aston' && playerModel.userData.modelSha === ASTON_ROAD_WHEELS_SHA &&
      playerModel.userData.modelSha === teamPov.profile.exteriorSha256;
    const sourceCadillac = teamPov?.ready && teamPov.profile.forwardContext === 'mac26-source-front-v1' &&
      playerModel?.userData.modelTeam === 'cadillac' && CADILLAC_ROAD_WHEEL_REVISIONS.includes(playerModel.userData.modelSha) &&
      playerModel.userData.modelSha === teamPov.profile.exteriorSha256;
    const sourceWheelCockpit = sourceAston || sourceCadillac || sourceAudiWheels || (dry && (sourceAudi || sourceMcLaren));
    for (const proxy of frontTyres) proxy.visible = !sourceWheelCockpit;
    if (sourceMcLaren && !sourceWheelProfile) sourceWheelProfile = createSourceWheelProfile();
    if (sourceWheelProfile) sourceWheelProfile.set(sourceMcLaren);
    const detailedPov = teamPov && teamPov.ready && teamPov.group.visible;
    const cockpitVisible = rig.visible || !!detailedPov;
    if (cockpitVisible && !cockpitWasVisible) mirrorAge = Infinity;
    cockpitWasVisible = cockpitVisible;
    const hideBody = cockpitVisible && poseCockpit(dtF, sourceWheelCockpit) && bodyMeshes;
    const customDriver = detailedPov && teamPov.articulation;
    const proxyFront = hideBody && !sourceWheelCockpit && (!detailedPov || customDriver);
    const forwardContext = teamPov?.profile.forwardContext;
    const alignedProxies = proxyFront && customDriver &&
      (sourceAudi || forwardContext === 'mcl40-source-front-v1' || forwardContext === 'rb22-source-front-v1' ||
       forwardContext === 'mac26-source-front-v1' || forwardContext === 'amr26-source-front-v1' || forwardContext === 'fw48-source-front-v1' ||
       forwardContext === 'vf26-source-front-v1' || forwardContext === 'a526-source-front-v1' || forwardContext === 'vcarb03-source-front-v1');
    const alignedFronts = alignedProxies ? frontTyres.map(proxy => ({
      proxy, position: proxy.position.clone(), scale: proxy.scale.clone(),
    })) : [];
    for (const { proxy } of alignedFronts) {
      const [first, second] = root.APEX_TEAM_CARS[teamPov.team].wheels;
      const pivot = (proxy.position.z < 0) === (first.position[2] < 0) ? first : second;
      proxy.position.fromArray(pivot.position);
      proxy.scale.set(pivot.radius / .373, pivot.radius / .373, pivot.width / .38);
    }
    const hidden = [];
    const hide = part => {
      if (!part.visible) return;
      part.visible = false;
      hidden.push(part);
    };
    if (hideBody) for (const { o } of bodyMeshes) hide(o);
    if (proxyFront) for (const wh of wheels) if (wh.w < 2) hide(wh.steer);
    if (customDriver) {
      for (const part of sharedShell) if (!frontTyres.includes(part)) hide(part);
      hide(sharedHub);
      for (const { arm } of arms) hide(arm);
    } else if (detailedPov && teamPov.fitted) {
      sharedShell.forEach(hide);
      sharedWheel.forEach(hide);
    }
    try {
      if (composer && state.quality === 2) composer.render(); else renderer.render(scene, camera);
    } finally {
      for (const part of hidden) part.visible = true;
      for (const { proxy, position, scale } of alignedFronts) {
        proxy.position.copy(position);
        proxy.scale.copy(scale);
      }
    }
    if (gfxAuto && state.phase === 'run' && ++frameN && dtF > 1 / 40 && ++slowN > 110 && state.quality > 0) { setQuality(state.quality - 1); sim.flash('EFFECTS REDUCED FOR FRAME RATE', 2.5); frameN = slowN = 0; }
    if (frameN >= 180) frameN = slowN = 0; // 110 of 180 frames under 40 fps trips it
    // The listener moves with the camera, so rival doppler uses camera velocity from the pre-shake camPos.
    if (havePrevCam && dtF > 0) camVel.copy(camPos).sub(prevCamPos).divideScalar(dtF); else camVel.set(0, 0, 0);
    prevCamPos.copy(camPos); havePrevCam = true;
    let near = null;
    if (race) { // the 3 nearest rivals to the camera, for their engine notes
      const d2s = [150 * 150, 150 * 150, 150 * 150], cs = [null, null, null];
      for (const c of race.cars) {
        if (!c.ai) continue;
        const dx = c.sim.x - camera.position.x, dz = c.sim.z - camera.position.z, d2 = dx * dx + dz * dz;
        if (d2 >= d2s[2]) continue;
        let i = 2; // insertion into the three sorted slots, no full sort
        while (i > 0 && d2 < d2s[i - 1]) { d2s[i] = d2s[i - 1]; cs[i] = cs[i - 1]; i--; }
        d2s[i] = d2; cs[i] = c;
      }
      if (cs[0]) {
        near = [];
        for (let i = 0; i < 3 && cs[i]; i++) {
          const c = cs[i], n = nearCars[i], dx = c.sim.x - camera.position.x, dz = c.sim.z - camera.position.z;
          n.dist = Math.sqrt(d2s[i]); n.rpm = c.sim.rpm;
          n.closing = -((c.sim.vx - camVel.x) * dx + (c.sim.vz - camVel.z) * dz) / (n.dist + 0.5);
          n.pan = clamp((dz * f.x - dx * f.z) / 8, -1, 1);
          near.push(n);
        }
      }
    }
    audio.update(sim, state.phase === 'run' || state.phase === 'lights' || state.phase === 'finished', near, CAMS[state.camMode] === 'COCKPIT', CAMS[state.camMode] === 'CHASE' ? 7.4 : 0, state.lights);

    telT += dtF;
    if (opts.onTelemetry && telT > 1 / 15) { telT = 0; opts.onTelemetry(telemetry()); }
  }

  function telemetry() {
    const s = sim, d = s.delta();
    const L = track.L;
    const sectorState = (k) => {
      const t = k < 2 ? s.sectorTimes[k] : null;
      if (t === null) return { time: '', state: 'none' };
      const b = s.bestSectors[k];
      return { time: t.toFixed(3), state: b === null || t <= b ? (s.invalid ? 'pb' : 'best') : 'slower' };
    };
    let raceTel = null;
    if (race) {
      const lead = race.order[0];
      raceTel = {
        lap: clamp(s.lap, 1, race.laps), laps: race.laps, pos: race.player.pos, n: race.cars.length, over: race.over,
        cars: race.order.map(c => {
          const best = c.sim.lapsDone.reduce((m, l) => Math.min(m, l.time), 1e9);
          let gap = c === lead ? (c.finished ? fmtTime(c.finishT) : 'LEADER') : c.finished && lead.finished ? '+' + (c.finishT - lead.finishT).toFixed(3) : '+' + ((lead.progress - c.progress) / Math.max(c.sim.speed, 30)).toFixed(1);
          if (lead.finished && !c.finished) gap = 'ON TRACK';
          return { ...relGap(L, c.sim.s, race.player.sim.s, c.progress, race.player.progress, race.player.sim.speed), code: c.code, name: c.name, pos: c.pos, you: !c.ai, hue: c.hue, team: teamDef(c.team)[1], color: teamColor(c.team), x: c.sim.x, z: c.sim.z, gap, best: best < 1e9 ? fmtTime(best) : '' };
        }),
      };
    }
    return {
      race: raceTel, tow: s.tow, fuel: s.fuel, brakes: [Math.round((s.brakeT[0] + s.brakeT[1]) / 2), Math.round((s.brakeT[2] + s.brakeT[3]) / 2)],
      phase: state.phase, lights: state.lights, reaction: state.reaction,
      speed: Math.round(s.speed * 3.6), gear: s.gear === -1 ? 'R' : String(s.gear), rpm: Math.round(s.rpm), rpmFrac: clamp((s.rpm - 4000) / (CAR.limiter - 4000), 0, 1),
      throttle: s.thr, brake: s.brk, lap: s.lap, lapTime: fmtTime(s.t - s.lapStart), lastLap: fmtTime(s.lastLap), lastValid: s.lastValid !== false, bestLap: fmtTime(s.bestLap),
      delta: d, invalid: s.invalid, ers: s.ers / CAR.ersCap, overtake: s.overtake,
      drs: s.drsOpen ? 'open' : s.inDrsZone() ? 'avail' : 'off',
      tyres: s.tyreT.map((t, i) => ({ t: Math.round(t), wear: Math.round(s.wear[i] * 100), lock: s.lock[i] || s.spin[i] })),
      compound: (COMPOUNDS[s.setup.compound] || COMPOUNDS.soft).label,
      tc: s.tcActive, abs: s.absActive, gLat: s.ay / G, gLong: s.ax / G,
      sectors: [sectorState(0), sectorState(1), { time: '', state: 'none' }],
      lastSectors: s.lastSectors.map(t => t === null ? '' : t.toFixed(3)),
      mapX: s.x, mapZ: s.z, progress: s.s / L,
      camera: CAMS[state.camMode], message: modelError() || (!modelsReady() ? 'Loading cars…' : s.messageT > 0 ? s.message : ''), surface: s.surf[0],
      laps: s.lapsDone.slice(-5).reverse().map(l => ({ lap: l.lap, time: fmtTime(l.time), valid: l.valid })),
      muted: !!audio.muted, fps: Math.round(fps), fxq: state.quality, fxAuto: gfxAuto, fxBusy: !!bench, ready: modelsReady(), modelTeam: carReady ? teamId : null, modelError: modelError(), modelLoading: !carReady ? 'Loading ' + teamDef(teamId)[1] + ' car…' : !povReady ? 'Loading ' + teamDef(teamId)[1] + ' cockpit…' : !modelsReady() ? 'Loading race cars…' : '', map: !!state.map, tel: state.tel, ghost: state.ghost, lapsDone: s.lapsDone.length, line: LINE_MODES[state.lineMode], gearbox: s.setup.autoGear ? 'AUTO' : 'MANUAL',
    };
  }

  if (/swiftshader|llvmpipe|software/i.test(gpuName) && gfxAuto) { bench = null; setQuality(0); } else if (!gfxAuto) setQuality(+opts.quality);
  paintCar(teamId);
  raf = requestAnimationFrame(frame);
  return {
    track, sim, CAMS, state, renderer, scene, cockpit: { mirrorTarget: mirrorRT }, get race() { return race; },
    fx: { skid: () => laySkids(sim, mySk), spark: (dt) => sparkCar(sim, dt) }, // for posed screenshots (test/canvas-pose.js)
    key(code, down) {
      audio.resume();
      if (down) { if (!keys.has(code) && KEYMAP[code]) edges.push(KEYMAP[code]); keys.add(code); }
      else keys.delete(code);
    },
    begin(setup) {
      audio.resume();
      audio.active = false;
      Object.assign(sim.setup, setup || {});
      state.wet = !!(setup && setup.wet); sim.setup.wet = state.wet; // rain: wet tyres go on automatically
      if (state.wet) sim.setup.compound = 'wet'; else if (sim.setup.compound === 'wet') sim.setup.compound = 'soft';
      // time-trial bests survive new runs, and are parked while a race borrows the player's car
      if (!race) tt = { bestLap: sim.bestLap, bestRec: sim.bestRec, lastRec: sim.lastRec, refRec: sim.refRec, bestSectors: sim.bestSectors, lapsDone: sim.lapsDone };
      speedProfile(track, sim.setup); computeZones();
      clearOpponents();
      if (setup && setup.mode === 'race') race = new Race(track, sim, { laps: setup.laps, skill: setup.skill, team: teamId });
      else { race = null; sim.inRace = false; sim.resetSession(); Object.assign(sim, tt); }
      if (setup && setup.line) state.lineMode = Math.max(0, LINE_MODES.indexOf(String(setup.line).toUpperCase()));
      setTimeOfDay(setup && setup.time !== undefined ? setup.time : elevNow);
      if (setup && setup.ghost !== undefined) state.ghost = !!setup.ghost;
      state.tel = false; clearSkids();
      state.phase = 'lights'; state.lightsT = 0; state.lights = 0; state.holdT = 0.2 + Math.random() * 2.8; acc = 0; camPsi = sim.psi;
    },
    resume() { if (state.phase === 'paused') state.phase = 'run'; state.tel = false; },
    showTelemetry: showTel,
    // traces for the telemetry screen: the lap just finished, and the best lap as it stood before it
    lapData() { return { ds: REC_DS, L: track.L, sectors: track.sectors, last: sim.lastRec, ref: sim.refRec }; },
    clearBest() { sim.bestRec = savedRec = null; sim.bestLap = null; sim.bestSectors = [null, null, null]; try { localStorage.removeItem(STORE); } catch (e) { /* nothing stored */ } },
    pause() { if (opts.controls) opts.controls.silence(); keys.clear(); if (state.phase === 'run' || state.phase === 'lights') state.phase = 'paused'; },
    menu() { if (opts.controls) opts.controls.silence(); state.phase = 'menu'; state.tel = false; endRace(); sim.placeAt(track.L - 16, -2.5); },
    camera(i) { state.camMode = i; },
    team(id) { paintCar(id); }, // the player's car; the AI field takes the other teams at the next race
    // 'auto' or 0 / 1 / 2 (low / medium / high)
    graphics(mode) { gfxAuto = mode === 'auto'; if (gfxAuto) { setQuality(2); bench = { n: 0, ms: 0 }; } else { bench = null; setQuality(+mode); } },
    // the menu's 3D circuit map; shift moves the circuit sideways on screen (fraction of its size) to clear a menu panel
    overview(on, shift) { state.map = !!on; state.mapShift = shift || 0; },
    mute(m) { audio.muted = m; },
    volume(v) { audio.volume = clamp(+v || 0, 0, 1); },
    destroy() { // frees the GPU side too: the UI destroys and re-creates the game to change circuit
      disposed = true; if(sourceWheelProfile)sourceWheelProfile.dispose(); releaseTeamPov(); clearOpponents(); clearGhost(); if (playerCar) { releaseCar(playerCar); playerCar = null; }
      glowMat.dispose(); ghostMat.dispose();
      if (woodlandRT) woodlandRT.dispose();
      cancelAnimationFrame(raf); if (opts.controls) opts.controls.silence();
      const visibleGeometry = new Set();
      scene.traverse(o => { if (o.geometry) { visibleGeometry.add(o.geometry); o.geometry.dispose(); } for (const m of [].concat(o.material || [])) { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); } });
      for (const geometry of driverGeometries) if (!visibleGeometry.has(geometry)) geometry.dispose();
      mirrorRT.dispose(); dashTex.dispose();
      renderer.dispose(); if (audio.ac) audio.ac.close(); },
  };
}

const api = { TUNE, create, buildTrack, TRACKS, TEAMS, teamDef, trackDef, speedProfile, Sim, Race, collide, autopilot, ghostPose, REC_DS, fmtTime, relGap, CIRCUIT, CAR, COMPOUNDS, DEFAULT_SETUP, surfaceAt, surfaceRipple, ENGINE_ERAS, EngineAudio: Audio };
root.ApexGP = api;
if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
