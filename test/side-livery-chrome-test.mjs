import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {connect} from './chrome-cdp.mjs';

const root = path.resolve(import.meta.dirname, '..');
assert.match(fs.realpathSync(root), /^d:[\\/]/i);
const read = file => fs.readFileSync(path.join(root, file));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const team = process.argv[2];
assert(['haas', 'racingbulls'].includes(team));
const manifest = JSON.parse(read('assets/f1-2026/package-manifest.json'));
const entry = manifest.cars[team];
const assets = 'assets/f1-2026/';
const sidewall = team === 'racingbulls' && entry.localDerivative.sourceFile === 'racing-bulls-visa-sidepod-study/vcarb03-visa-sidepod-pilot.glb';
const liveryDirectory = sidewall ? 'racing-bulls-visa-sidepod-study' : path.dirname(entry.localDerivative.file);
const report = JSON.parse(read(path.join(assets, liveryDirectory, 'report.json')));
assert.equal(report.output.sha256, sidewall ? entry.localDerivative.sourceSha256 : entry.sha256);
if (sidewall) assert.equal(sha(read(path.join(assets, entry.localDerivative.sourceFile))), report.output.sha256);
const output = path.resolve(process.env.APEX_TEST_OUTPUT || path.join(root, '.preview', team + '-side-livery'));
assert.match(output, /^d:[\\/]/i);
fs.mkdirSync(output, {recursive: true});
const origin = new URL(process.env.APEX_TEST_ORIGIN || 'http://127.0.0.1:8779');
assert(origin.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(origin.hostname));
const page = await connect();
const captures = [];

try {
  await page.call('Network.enable');
  await page.call('Network.setCacheDisabled', {cacheDisabled: true});
  await page.call('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: 1, mobile: false});
  await page.call('Page.addScriptToEvaluateOnNewDocument', {source: 'navigator.getGamepads=()=>[];'});
  await page.call('Page.navigate', {url: new URL('/src/play.html?team=' + team + '&track=virel&pose=steer&quality=2&cam=0&d=0&line=off', origin).href});
  await page.until('typeof game!=="undefined"&&latestTelemetry?.ready&&latestTelemetry.modelTeam===' + JSON.stringify(team), 60000);
  const actual = await page.evaluate('(async()=>{const url=APEX_TEAM_CARS[' + JSON.stringify(team) + '].url;const body=await(await fetch(url)).arrayBuffer();return {url,sha:Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",body)),n=>n.toString(16).padStart(2,"0")).join("")};})()');
  assert.equal(actual.sha, entry.sha256);
  assert.equal(path.posix.basename(new URL(actual.url).pathname), entry.file);
  assert.equal(new URL(actual.url).searchParams.get('v'), entry.sha256.slice(0, 12));
  await page.evaluate([
    'game.mute(true);document.querySelector("#hud").hidden=true;game.sim.placeAt(game.track.drs[0][0]+25,0);',
    'const renderer=game.renderer,render=renderer.render.bind(renderer);',
    'renderer.render=(scene,camera)=>{if(scene===game.scene){',
    ' const car=scene.getObjectByName("player-car"),body=car?.getObjectByName("body");',
    ' const wheels=[];car?.traverse(o=>{if(o.isMesh&&o!==body&&!o.userData.glow)wheels.push({material:o.material.name,visible:o.visible,casts:o.castShadow});});',
    ' if(body){const t=body.material.map.image;window.sideProbe={team:car.userData.modelTeam,sha:car.children[0].userData.modelSha,material:body.material.name,',
    ' texture:[t.width,t.height],triangles:body.geometry.index.count/3,angle:game.state.poseCam?.a,fov:camera.fov,quality:game.state.quality,',
    ' visible:body.visible,casts:body.castShadow,receives:body.receiveShadow,shadows:renderer.shadowMap.enabled,wheels,gl:renderer.getContext().getError()};}',
    '}return render(scene,camera);};',
  ].join(''));
  for (const sign of [-1, 1]) {
    const angle = sign * 1.55;
    await page.evaluate('game.state.poseCam={a:' + angle + ',r:6.6,h:1.35}');
    await page.until('window.sideProbe?.angle===' + angle + '&&Math.abs(sideProbe.fov-42)<.051', 25000);
    const data = await page.evaluate('sideProbe');
    assert.deepEqual([data.team, data.sha, data.material, data.triangles, data.quality], [team, entry.sha256, report.output.material, report.output.bodyTriangles, 2]);
    assert.deepEqual(data.texture, [2048, 2048]);
    assert(data.visible && data.casts && data.receives && data.shadows && data.gl === 0);
    assert(data.wheels.length === (sidewall ? 8 : 4));
    assert(data.wheels.every(w => w.visible && w.casts && w.material !== data.material));
    const file = (sign < 0 ? 'left' : 'right') + '-installed.png';
    const screenshot = Buffer.from((await page.call('Page.captureScreenshot', {format: 'png'})).data, 'base64');
    fs.writeFileSync(path.join(output, file), screenshot);
    captures.push({file, screenshotSha256: sha(screenshot), ...data});
  }
  assert(page.events.every(event => event.method !== 'Runtime.exceptionThrown' && !(event.method === 'Runtime.consoleAPICalled' && event.params.type === 'error')));
  const receipt = {status: 'PASS', model: actual, engine: sha(read('src/game.js')), catalog: sha(read('vendor/f1-cars.js')), captures};
  fs.writeFileSync(path.join(output, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
  console.log('PASS ' + team + ' body artwork and original wheels in both game side views.');
} finally {
  await page.close();
}

