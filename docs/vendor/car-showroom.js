/* Apex GP team garage. Uses the same preserved GLBs as the racing renderer. */
(function (root) {
  'use strict';
  const MODELS = { apex: 'APEX 01', mclaren: 'MCL40', ferrari: 'SF-26', redbull: 'RB22', mercedes: 'W17', aston: 'AMR26', alpine: 'A526', williams: 'FW48', racingbulls: 'VCARB 03', haas: 'VF-26', audi: 'R26', cadillac: 'MAC-26' };
  let serial = 0;
  function create(options) {
    const THREE = root.THREE, teams = options.teams;
    let renderer, scene, camera, car, platform, ring, halo, environment, raf = 0, last = 0, token = 0, alive = true;
    let selected = teams[0][0], angle = -0.65, reveal = 0, view = 'orbit', spinning = true, dragging = null;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)'), id = 'agp-garage-' + (++serial);
    const dialog = document.createElement('dialog');
    dialog.className = 'agp-garage'; dialog.setAttribute('aria-labelledby', id); dialog.setAttribute('aria-describedby', id + '-note');
    dialog.innerHTML = `<header class="agpg-head"><div><div class="agpg-kicker">APEX GP / TEAM GARAGE</div><h2 id="${id}">Choose your car</h2></div><button type="button" class="agpg-close" aria-label="Close team garage">×</button></header>
      <div class="agpg-body"><section class="agpg-preview" aria-label="Car turntable"><canvas tabindex="0" aria-label="3D car preview. Drag or use left and right arrow keys to rotate."></canvas><div class="agpg-caption"><span class="agpg-model"></span><strong class="agpg-name"></strong><span class="agpg-status" role="status" aria-live="polite"></span></div><div class="agpg-views" aria-label="Preview view"><button type="button" data-view="orbit">Orbit</button><button type="button" data-view="front">Front</button><button type="button" data-view="rear">Rear</button><button type="button" data-view="top">Top</button><button type="button" class="agpg-spin" aria-pressed="true">Auto rotate</button></div></section>
      <section class="agpg-picks" aria-label="Choose a team"><div class="agpg-kicker">2026 GRID · 11 TEAMS</div><div class="agpg-teams"></div><p id="${id}-note" class="agpg-note">Reference-led team cars. Cockpit detail is still being refined. All cars share the same performance.</p><button type="button" class="agpg-confirm">Use this car →</button></section></div>`;
    const style = document.createElement('style');
    style.textContent = `.agp-garage{--team:#ff8000;box-sizing:border-box;width:min(1220px,calc(100vw - 32px));max-width:none;max-height:calc(100dvh - 32px);padding:0;overflow:auto;background:#0b0e13;color:#f4f6fa;border:1px solid #3a424c;border-radius:20px;font:14px Inter,system-ui,sans-serif;box-shadow:0 24px 100px #000b}.agp-garage::backdrop{background:#030508e8;backdrop-filter:blur(10px)}.agp-garage button{font:inherit;color:inherit;cursor:pointer}.agp-garage button:focus-visible,.agp-garage canvas:focus-visible{outline:2px solid var(--team);outline-offset:3px}.agpg-head{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:24px 28px;border-bottom:1px solid #ffffff14}.agpg-kicker{font-size:10px;letter-spacing:.22em;color:#9ca8b6;font-weight:700}.agpg-head h2{font:italic 800 42px/.95 'Barlow Condensed',system-ui,sans-serif;letter-spacing:-.02em;margin:8px 0 0}.agpg-close{width:44px;height:44px;border:1px solid #ffffff24;border-radius:50%;background:#ffffff08;font-size:25px!important}.agpg-body{display:grid;grid-template-columns:minmax(0,1.8fr) minmax(280px,1fr)}.agpg-preview{position:relative;min-height:530px;overflow:hidden;background:radial-gradient(ellipse at 50% 30%,#28313c 0%,#111720 47%,#080b10 85%)}.agpg-preview canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab;outline:none}.agpg-preview canvas:active{cursor:grabbing}.agpg-caption{position:absolute;top:28px;left:28px;right:24px;pointer-events:none;display:grid;gap:7px}.agpg-model{font:800 58px/.95 'Barlow Condensed',system-ui,sans-serif;color:#ffffff16;letter-spacing:.02em}.agpg-name{font:700 20px 'Barlow Condensed',system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase}.agpg-status{font-size:11px;color:#b1becd;line-height:1.4}.agpg-views{position:absolute;bottom:22px;left:22px;right:22px;display:flex;flex-wrap:wrap;gap:6px}.agpg-views button{background:#111820dd;border:1px solid #ffffff25;border-radius:7px;padding:9px 11px;font-size:11px}.agpg-views button[aria-pressed=true]{border-color:var(--team);background:#ffffff12;color:#fff}.agpg-spin{margin-left:auto}.agpg-picks{padding:24px;display:flex;flex-direction:column;border-left:1px solid #ffffff14;gap:14px}.agpg-teams{display:grid;grid-template-columns:1fr 1fr;gap:7px}.agpg-team{position:relative;min-height:52px;border:1px solid #ffffff19;border-radius:8px;background:#ffffff03;padding:9px 12px 9px 15px;text-align:left;display:grid;gap:3px}.agpg-team:before{content:'';position:absolute;left:0;top:12px;bottom:12px;width:3px;background:var(--swatch);border-radius:3px}.agpg-team strong{font-size:12px}.agpg-team small{font-size:10px;color:#96a2b0}.agpg-team[aria-pressed=true]{border-color:var(--swatch);background:#ffffff0c}.agpg-team[aria-pressed=true]:after{content:'✓';position:absolute;right:8px;top:7px;font-size:11px;color:var(--swatch)}.agpg-note{font-size:11px;line-height:1.6;color:#8e9baa;margin:0}.agpg-confirm{margin-top:auto;padding:15px;border:0;border-radius:8px;background:var(--team);color:#080b10!important;font-weight:800!important;text-transform:uppercase;font-size:12px!important;letter-spacing:.1em}.agpg-confirm:disabled{opacity:.45;cursor:wait}.agpg-error{color:#ffa99b!important}@media(max-width:760px){.agp-garage{width:calc(100vw - 16px);max-height:calc(100dvh - 16px);border-radius:14px}.agpg-head{padding:16px 20px}.agpg-head h2{font-size:32px}.agpg-body{grid-template-columns:1fr}.agpg-preview{min-height:340px}.agpg-caption{top:18px;left:20px}.agpg-model{font-size:44px}.agpg-picks{padding:20px;border-left:0;border-top:1px solid #ffffff14}.agpg-teams{grid-template-columns:repeat(3,minmax(0,1fr))}.agpg-team{padding-left:11px}.agpg-team strong{font-size:11px}.agpg-views{bottom:15px;left:15px;right:15px}.agpg-views button{padding:8px}.agpg-spin{margin-left:0}}@media(prefers-reduced-motion:reduce){.agp-garage *{scroll-behavior:auto}}`;
    document.head.append(style); document.body.append(dialog);
    const $ = s => dialog.querySelector(s), canvas = $('canvas'), status = $('.agpg-status'), confirm = $('.agpg-confirm');
    const colour = team => { const c = new THREE.Color(team[2]); if (c.getHSL({}).l < .25) c.setHex(team[3]); return '#' + c.getHexString(); };
    for (const team of [...teams.filter(t => t[0] !== 'apex'), ...teams.filter(t => t[0] === 'apex')]) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'agpg-team'; b.dataset.team = team[0]; b.style.setProperty('--swatch', colour(team));
      b.append(Object.assign(document.createElement('strong'), { textContent: team[1] }), Object.assign(document.createElement('small'), { textContent: MODELS[team[0]] || 'TEAM CAR' }));
      b.onclick = () => select(team[0]); $('.agpg-teams').append(b);
    }
    function free(object) {
      if (!object) return;
      const geometries = new Set(), materials = new Set(), maps = new Set();
      object.traverse(o => { if (o.geometry) geometries.add(o.geometry); for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) { materials.add(m); for (const value of Object.values(m)) if (value && value.isTexture) maps.add(value); } });
      for (const t of maps) { t.dispose(); if (t.image && typeof t.image.close === 'function') t.image.close(); } for (const m of materials) m.dispose(); for (const g of geometries) g.dispose();
      if (object.parent) object.parent.remove(object);
    }
    function init() {
      if (renderer) return;
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .9;
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      scene = new THREE.Scene(); scene.fog = new THREE.Fog('#111720', 16, 30);
      camera = new THREE.PerspectiveCamera(40, 1, .03, 50);
      scene.add(new THREE.HemisphereLight('#d7e8ff', '#1a202a', .5));
      for (const [x,y,z,intensity] of [[4,7,3,1.1],[-4,5,-3,.45],[1,3,-5,.55]]) { const l = new THREE.DirectionalLight('#ffffff', intensity); l.position.set(x,y,z); if (x === 4) { l.castShadow = true; l.shadow.mapSize.set(1024,1024); l.shadow.camera.left=-5;l.shadow.camera.right=5;l.shadow.camera.top=5;l.shadow.camera.bottom=-5;l.shadow.bias=-.001; } scene.add(l); }
      // Broad studio cards provide stable paint/carbon reflections without an external HDR download.
      const studio = new THREE.Scene(); studio.background = new THREE.Color('#141b25');
      for (const [x,y,z,w,h] of [[0,5,0,8,5],[-5,2,0,5,3],[2,2,-5,6,3]]) { const card = new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:'#c7d3e0',side:THREE.DoubleSide}));card.position.set(x,y,z);card.lookAt(0,0,0);studio.add(card); }
      const pmrem = new THREE.PMREMGenerator(renderer); environment = pmrem.fromScene(studio,.04);scene.environment = environment.texture;pmrem.dispose();free(studio);
      platform = new THREE.Group(); scene.add(platform);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.7,3.85,.22,96),new THREE.MeshStandardMaterial({color:new THREE.Color('#141b22').convertSRGBToLinear(),metalness:.15,roughness:.65,envMapIntensity:.3}));disc.position.y=-.13;disc.receiveShadow=true;platform.add(disc);
      ring = new THREE.Mesh(new THREE.TorusGeometry(3.72,.022,8,128),new THREE.MeshBasicMaterial({color:'#ff8000'}));ring.rotation.x=Math.PI/2;ring.position.y=-.07;platform.add(ring);
      halo = new THREE.Mesh(new THREE.RingGeometry(3.8,4.1,96), new THREE.MeshBasicMaterial({color:'#ff8000',transparent:true,opacity:.09,side:THREE.DoubleSide}));halo.rotation.x=-Math.PI/2;halo.position.y=-.242;platform.add(halo);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.MeshStandardMaterial({color:new THREE.Color('#070a0e').convertSRGBToLinear(),roughness:.85,metalness:0,envMapIntensity:.15}));floor.rotation.x=-Math.PI/2;floor.position.y=-.25;floor.receiveShadow=true;scene.add(floor);
      resize();
    }
    function resize() { if (!renderer || !dialog.open) return; const box = canvas.parentElement.getBoundingClientRect(); renderer.setSize(Math.max(1,box.width),Math.max(1,box.height),false); camera.aspect=box.width/Math.max(1,box.height);camera.updateProjectionMatrix();wake(); }
    const observer = new ResizeObserver(resize);observer.observe(canvas.parentElement);
    function wake() { if (alive && dialog.open && !document.hidden && !raf) raf=requestAnimationFrame(frame); }
    function frame(now) {
      raf=0;if(!dialog.open||document.hidden||!renderer)return;
      if(now-last<32){wake();return;}const dt=Math.min(.08,(now-last)/1000);last=now;
      if(car) { reveal=Math.min(1,reveal+dt/1.05);const e=1-Math.pow(1-reveal,3);car.position.y=reduced.matches?0:-.75*(1-e); car.scale.setScalar(reduced.matches?1:.92+.08*e); }
      if(view==='orbit' && spinning && !dragging && !reduced.matches)angle+=dt*.13;
      const pos = view==='top'?[.01,10,.01]:view==='front'?[9,1.8,.01]:view==='rear'?[-9,1.8,.01]:[Math.cos(angle)*8.4,3.5,Math.sin(angle)*8.4];
      camera.position.set(...pos);camera.lookAt(0,.24,0);renderer.render(scene,camera);
      if ((!reduced.matches && (reveal<1 || (spinning&&view==='orbit'))) || dragging) wake();
    }
    function select(id) {
      const team=teams.find(t=>t[0]===id)||teams[0];selected=team[0];const thisToken=++token;
      for(const b of dialog.querySelectorAll('[data-team]'))b.setAttribute('aria-pressed',String(b.dataset.team===selected));
      dialog.style.setProperty('--team',colour(team));$('.agpg-name').textContent=team[1];$('.agpg-model').textContent=MODELS[selected]||'';
      status.classList.remove('agpg-error');status.textContent='Loading car…';confirm.disabled=true;
      if(!renderer){try{init();}catch(e){status.textContent='3D preview unavailable. You can still select this team.';status.classList.add('agpg-error');confirm.disabled=false;return;}}
      free(car);car=null;ring.material.color.set(colour(team));halo.material.color.set(colour(team));wake();
      const loader=new THREE.GLTFLoader();
      const loaded=gltf=>{if(thisToken!==token||!alive||!dialog.open){free(gltf.scene);return;}car=gltf.scene;car.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});scene.add(car);reveal=reduced.matches?1:0;status.textContent='Drag to rotate · Arrow keys to turn';confirm.disabled=false;wake();};
      const failed=()=>{if(thisToken!==token||!alive||!dialog.open)return;status.textContent='Car preview could not load. Choose another team or retry.';status.classList.add('agpg-error');confirm.disabled=true;};
      const asset=root.APEX_TEAM_CARS&&root.APEX_TEAM_CARS[selected];
      if(asset)loader.load(asset.url,loaded,undefined,failed);
      else if(selected==='apex'&&root.APEX_CAR_B64){try {const raw=atob(root.APEX_CAR_B64),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);loader.parse(bytes.buffer,'',gltf=>{const obj=gltf.scene;obj.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(obj),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());const scale=5.6/Math.max(size.x,size.z);obj.scale.setScalar(scale);obj.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);const group=new THREE.Group();group.add(obj);loaded({scene:group});},failed);}catch(e){failed();}}
      else failed();
    }
    function setView(next) { view=next;for(const b of dialog.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===view));wake(); }
    for(const b of dialog.querySelectorAll('[data-view]'))b.onclick=()=>setView(b.dataset.view);
    $('.agpg-spin').onclick=()=>{spinning=!spinning;$('.agpg-spin').setAttribute('aria-pressed',String(spinning));wake();};
    canvas.onpointerdown=e=>{dragging={x:e.clientX,angle};canvas.setPointerCapture(e.pointerId);setView('orbit');};
    canvas.onpointermove=e=>{if(!dragging)return;angle=dragging.angle+(e.clientX-dragging.x)*.008;wake();};
    canvas.onpointerup=canvas.onpointercancel=()=>{dragging=null;wake();};
    canvas.onkeydown=e=>{if(e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();e.stopPropagation();angle+=(e.code==='ArrowLeft'?-.2:.2);setView('orbit');wake();}};
    dialog.addEventListener('keydown',e=>e.stopPropagation());dialog.addEventListener('keyup',e=>e.stopPropagation());
    function close(){dialog.close();}
    $('.agpg-close').onclick=close;
    dialog.addEventListener('close',()=>{++token;cancelAnimationFrame(raf);raf=0;dragging=null;free(car);car=null;});
    confirm.onclick=()=>{if(confirm.disabled)return;options.onSelect(selected);close();};
    const visibility=()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;}else wake();};document.addEventListener('visibilitychange',visibility);
    const motion=()=>{if(reduced.matches)reveal=1;$('.agpg-spin').disabled=reduced.matches;$('.agpg-spin').setAttribute('aria-pressed',String(spinning&&!reduced.matches));wake();};reduced.addEventListener('change',motion);motion();
    return { open(id){if(!alive)return;if(!dialog.open)dialog.showModal();setView('orbit');angle=-.65;last=performance.now();select(id||selected);resize();}, close, destroy(){alive=false;++token;cancelAnimationFrame(raf);observer.disconnect();document.removeEventListener('visibilitychange',visibility);reduced.removeEventListener('change',motion);free(car);if(environment)environment.dispose();free(scene);if(renderer)renderer.dispose();dialog.remove();style.remove();} };
  }
  root.ApexGarage={create};
})(window);
