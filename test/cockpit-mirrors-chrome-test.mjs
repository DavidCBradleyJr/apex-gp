import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {connect} from './chrome-cdp.mjs';

const base = new URL(process.env.APEX_TEST_ORIGIN || 'http://127.0.0.1:8779');
assert(base.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(base.hostname));
const output = path.resolve(process.env.APEX_TEST_OUTPUT || '.preview/cockpit-mirrors');
assert.match(fs.realpathSync(process.cwd()), /^d:[\\/]/i);
assert.match(output, /^d:[\\/]/i);
fs.mkdirSync(output, {recursive: true});
const staged = process.argv.includes('--staged');
const engineFile = staged ? 'assets/f1-2026/cache21-mirror-installation/game-staged.js' : 'src/game.js';
const bytes = fs.readFileSync(engineFile);
const sha = data => createHash('sha256').update(data).digest('hex');
const overlay = staged ? http.createServer((request, response) => {
  const url = new URL(request.url, base);
  if (url.pathname === '/src/game.js') {
    response.writeHead(200, {'Content-Type': 'text/javascript', 'Cache-Control': 'no-store'});
    response.end(bytes);
    return;
  }
  const target = new URL(base);
  target.pathname = url.pathname;
  target.search = url.search;
  http.get(target, reply => {
    response.writeHead(reply.statusCode, reply.headers);
    reply.pipe(response);
  }).on('error', () => { response.writeHead(502); response.end(); });
}) : null;

const reports = [];
const client = await connect();
const setup = [
  'const r=game.renderer, target=game.cockpit.mirrorTarget, source=r.render.bind(r);',
  'const car=game.scene.getObjectByName("player-car"), rig=game.scene.getObjectByName("shared-cockpit");',
  'const magenta=new THREE.MeshBasicMaterial({color:0xff00ff,toneMapped:false});',
  'const cyan=new THREE.MeshBasicMaterial({color:0x00ffff,toneMapped:false});',
  'const posts=new THREE.Group(); posts.name="mirror-fixture-posts";',
  'for (const [side,material] of [[-1,magenta],[1,cyan]]){',
  'const m=new THREE.Mesh(new THREE.BoxGeometry(.5,1.05,.85),material);',
  'm.position.set(-14,1.05,side*6.3);posts.add(m);}',
  'game.scene.add(posts);',
  'game.sim.placeAt(game.track.drs[0][0]+25,0);',
  'const forward=new THREE.Vector3(Math.cos(game.sim.psi),0,Math.sin(game.sim.psi));',
  'posts.position.set(game.sim.x,0,game.sim.z);posts.rotation.y=-game.sim.psi;',
  'const draws=[];let frames=0,world=null;',
  'r.render=(scene,camera)=>{',
  ' if(r.getRenderTarget()===target){',
  '  const pov=scene.getObjectByName("team-pov-ferrari");',
  '  draws.push({cockpit:pov?"ferrari":"shared",camera:camera.position.toArray(),direction:camera.getWorldDirection(new THREE.Vector3()).toArray(),viewport:r.getCurrentViewport(new THREE.Vector4()).toArray(),scissor:target.scissor.toArray(),scissorTest:target.scissorTest,shadows:r.shadowMap.autoUpdate,player:car.visible,shared:rig.visible,pov:pov?.visible??false,aspect:camera.aspect,fov:camera.fov});',
  '  if(draws.length>120)draws.shift();',
  ' } else if(scene===game.scene){',
  '  frames++;world={viewport:target.viewport.toArray(),scissorTest:target.scissorTest,shadows:r.shadowMap.autoUpdate,player:car.visible,shared:rig.visible,pov:!!scene.getObjectByName("team-pov-ferrari")?.visible,target:r.getRenderTarget()===target};',
  ' }',
  ' return source(scene,camera);',
  '};',
  'window.mirrorProbe={draws,get frames(){return frames},read(id){',
  ' const w=target.width,h=target.height,half=w/2,buf=new Uint8Array(w*h*4);',
  ' r.readRenderTargetPixels(target,0,0,w,h,buf);',
  ' const tiles=[{magenta:0,cyan:0},{magenta:0,cyan:0}];',
  ' for(let i=0;i<buf.length;i+=4){const [red,green,blue]=buf.subarray(i,i+3);',
  ' const tile=tiles[(i/4)%w<half?0:1];',
  ' if(red>185&&green<45&&blue>185)tile.magenta++;',
  ' if(red<45&&green>185&&blue>185)tile.cyan++;}',
  ' const faces=["left","right"].map(side=>game.scene.getObjectByName((id==="ferrari"?"team":"shared")+"-mirror-"+side));',
  ' const expected=faces.map(face=>{face.updateWorldMatrix(true,false);const g=face.geometry,uv=g.attributes.uv;',
  ' let low=1,high=0;for(let i=0;i<uv.count;i++){low=Math.min(low,uv.getX(i));high=Math.max(high,uv.getX(i));}',
  ' return {name:face.name,anchor:g.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(face.matrixWorld).toArray(),uv:[low,high],borrowed:face.material.map===target.texture};});',
  ' return {width:w,height:h,draws:draws.slice(-2),forward:forward.toArray(),tiles,expected,world,glError:r.getContext().getError()};',
  '},clear(){draws.length=0;},dispose(){posts.removeFromParent();for(const m of posts.children){m.geometry.dispose();m.material.dispose();}}};',
].join('');

const distance = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
let origin = base;
async function capture(team, quality) {
  const viewport = quality === 0 ? [320, 64] : [640, 128];
  await client.evaluate('mirrorProbe.clear();game.graphics(' + quality + ');game.camera(2);');
  await client.until('mirrorProbe.draws.length>=2 && game.cockpit.mirrorTarget.width===' + viewport[0], 12000);
  const data = await client.evaluate('mirrorProbe.read(' + JSON.stringify(team) + ')');
  assert.deepEqual([data.width, data.height], viewport);
  assert.equal(data.glError, 0);
  assert.deepEqual(data.world.viewport, [0, 0, ...viewport]);
  assert(data.world.player && !data.world.scissorTest && !data.world.target);
  assert.equal(data.world.pov, team === 'ferrari');
  assert.equal(data.world.shared, team !== 'ferrari');
  assert.deepEqual(data.expected.map(face => face.uv), [[.5, 1], [0, .5]]);
  const half = data.width / 2;
  const rightward = [-data.forward[2], 0, data.forward[0]];
  for (const [i, draw] of data.draws.entries()) {
    assert.deepEqual(draw.viewport, [i ? 0 : half, 0, half, data.height]);
    assert.deepEqual(draw.scissor, draw.viewport);
    assert(draw.scissorTest && !draw.player && !draw.pov && !draw.shared && !draw.shadows);
    assert(distance(draw.camera, data.expected[i].anchor) < 1e-6, team + ' camera anchor');
    assert(data.expected[i].borrowed);
    const lateral = draw.direction.reduce((sum, value, axis) => sum + value * rightward[axis], 0);
    assert((i ? lateral : -lateral) > .18, team + ' side-specific rear aim');
    assert.equal(draw.aspect, 2.5);
    assert.equal(draw.fov, 14);
  }
  assert(distance(data.draws[0].camera, data.draws[1].camera) > 1, 'Cameras share an origin');
  assert(data.tiles[0].cyan > 15 && data.tiles[0].magenta === 0, 'Right tile: ' + JSON.stringify(data.tiles));
  assert(data.tiles[1].magenta > 15 && data.tiles[1].cyan === 0, 'Left tile: ' + JSON.stringify(data.tiles));
  const label = team + '-q' + quality;
  const image = Buffer.from((await client.call('Page.captureScreenshot', {format: 'png'})).data, 'base64');
  fs.writeFileSync(path.join(output, label + '.png'), image);
  reports.push({team, quality, png: label + '.png', pngSha256: sha(image), ...data});
}

try {
  if (overlay) {
    await new Promise((resolve, reject) => { overlay.once('error', reject); overlay.listen(0, '127.0.0.1', resolve); });
    origin = new URL('http://127.0.0.1:' + overlay.address().port);
  }
  await client.call('Network.enable');
  await client.call('Network.setCacheDisabled', {cacheDisabled: true});
  await client.call('Emulation.setDeviceMetricsOverride', {width: 1280, height: 800, deviceScaleFactor: 1, mobile: false});
  await client.call('Page.addScriptToEvaluateOnNewDocument', {source: 'navigator.getGamepads=()=>[];'});
  await client.call('Page.navigate', {url: new URL('/src/play.html?team=mclaren&track=virel&pose=steer&quality=2&cam=2&d=0&line=off', origin).href});
  await client.until('typeof game!=="undefined" && latestTelemetry?.ready', 60000);
  await client.evaluate('game.mute(true);document.querySelector("#hud").hidden=true;'+setup);
  const actual = await client.evaluate('(async()=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await(await fetch("/src/game.js")).arrayBuffer())),x=>x.toString(16).padStart(2,"0")).join(""))()');
  assert.equal(actual, sha(bytes));
  await capture('mclaren', 2);
  await capture('mclaren', 0);
  await client.evaluate('game.team("ferrari");');
  await client.until('latestTelemetry?.ready&&latestTelemetry.modelTeam==="ferrari"&&game.scene.getObjectByName("team-pov-ferrari")?.visible', 45000);
  assert.equal(await client.evaluate('mirrorProbe.draws.at(-1)?.cockpit'), 'ferrari', 'Low-quality mirror retains the previous cockpit view');
  await capture('ferrari', 2);
  await capture('ferrari', 0);

  await client.evaluate('game.camera(0);mirrorProbe.clear();window.chaseFrame=mirrorProbe.frames;');
  await client.until('mirrorProbe.frames>=chaseFrame+4');
  assert.equal(await client.evaluate('mirrorProbe.draws.length'), 0);
  await client.evaluate('game.camera(2);');
  await client.until('mirrorProbe.draws.length>=2', 12000);
  await client.evaluate('mirrorProbe.dispose();');
  assert(client.events.every(e => e.method !== 'Runtime.exceptionThrown' && !(e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error')));
  fs.writeFileSync(path.join(output, 'receipt.json'), JSON.stringify({status: 'PASS', staged, engine: actual, captures: reports}, null, 2) + '\n');
  console.log('PASS shared McLaren and dedicated Ferrari mirror anchoring, tile pixels, quality changes and camera lifecycle.');
} finally {
  try { await client.close(); } finally { overlay?.close(); }
}

