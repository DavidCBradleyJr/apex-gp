// Node 22+. Serve the repo; configure APEX_CDP_URL, APEX_CDP_DEDICATED=1
// and APEX_TEST_ORIGIN as for podium-chrome-test.mjs. Uses its own disposable tab.
import {connect} from './chrome-cdp.mjs';import fs from 'node:fs';import path from 'node:path';
const origin=new URL(process.env.APEX_TEST_ORIGIN||'http://127.0.0.1:8779');
if(!['localhost','127.0.0.1','[::1]'].includes(origin.hostname))throw Error('Use a loopback test server');
const output=path.resolve(process.env.APEX_TEST_OUTPUT||'.preview/cockpit-corrections');fs.mkdirSync(output,{recursive:true});
const c=await connect();
try{
 await c.call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await c.call('Page.navigate',{url:new URL('/test/cockpit-presentation.html?run=1',origin).href});
 await c.until('["pass","fail"].includes(document.body.dataset.check)',180000);
 const report=JSON.parse(await c.evaluate('document.querySelector("pre").textContent'));
 if(report.status!=='PASS')throw Error(JSON.stringify(report));
 const exceptions=c.events.filter(e=>e.method==='Runtime.exceptionThrown');if(exceptions.length)throw Error(JSON.stringify(exceptions));
 report.exceptions=exceptions;fs.writeFileSync(path.join(output,'cockpit-results.json'),JSON.stringify(report,null,2)+'\n');
 await c.evaluate('document.querySelector("pre").hidden=true;document.querySelector("button").hidden=true;cockpitTestGame.sim.roadAngle=0');
 await new Promise(r=>setTimeout(r,500));
 fs.writeFileSync(path.join(output,'mclaren-cockpit.png'),Buffer.from((await c.call('Page.captureScreenshot',{format:'png'})).data,'base64'));
 console.log(JSON.stringify(report));
}finally{await c.close();}
