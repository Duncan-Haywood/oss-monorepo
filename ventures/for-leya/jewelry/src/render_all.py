"""render previews for built designs: python3 render_all.py [tag-substring ...]

Needs node, `npm install three@0.170.0` in this folder, and Playwright with Chromium
(set PLAYWRIGHT_DIR to the folder holding node_modules/playwright if it is global).
The viewer page and driver are kept here as strings so the public site never serves them."""

import json, os, glob, subprocess, sys, socket, time
HERE = os.path.dirname(os.path.abspath(__file__))
RJ = os.path.join(HERE, 'render', 'jobs')
PNG = os.path.join(HERE, 'render', 'png')
os.makedirs(PNG, exist_ok=True)
VIEWER_HTML = r'''<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0;background:#fff}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
</head><body>
<script type="module">
import * as THREE from 'three';
import {STLLoader} from 'three/addons/loaders/STLLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
const W=640,H=640;
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setSize(W,H); renderer.setPixelRatio(1);
renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.05;
document.body.appendChild(renderer.domElement);
const scene=new THREE.Scene(); scene.background=new THREE.Color('#ffffff');
const pmrem=new THREE.PMREMGenerator(renderer);
scene.environment=pmrem.fromScene(new RoomEnvironment(),0.04).texture;
const key=new THREE.DirectionalLight(0xffffff,1.4); key.position.set(30,60,40); scene.add(key);
const fill=new THREE.DirectionalLight(0xfff0f6,0.6); fill.position.set(-40,20,-10); scene.add(fill);
const silver=new THREE.MeshStandardMaterial({color:0xdfe1e6,metalness:1.0,roughness:0.22});
const loader=new STLLoader();
const camera=new THREE.PerspectiveCamera(28,W/H,1,2000);
let group=null;
async function load(url){const r=await fetch(url);if(!r.ok)return null;return loader.parse(await r.arrayBuffer());}
window.renderPiece=async function(metalUrl,stones,views){
  if(group){scene.remove(group);}
  group=new THREE.Group();
  const g=await load(metalUrl); g.computeVertexNormals();
  group.add(new THREE.Mesh(g,silver));
  for(const s of stones){const sg=await load(s.url); if(!sg)continue;
    const mat=new THREE.MeshPhysicalMaterial({color:s.color,metalness:0,roughness:0.03,clearcoat:1,clearcoatRoughness:0,ior:2.2,specularIntensity:1,flatShading:true,emissive:s.color,emissiveIntensity:0.18});
    group.add(new THREE.Mesh(sg,mat));}
  scene.add(group);
  const box=new THREE.Box3().setFromObject(group); const c=box.getCenter(new THREE.Vector3()); const size=box.getSize(new THREE.Vector3());
  const rad=size.length()/2;
  const out=[];
  for(const v of views){
    const dir=new THREE.Vector3(...v).normalize();
    const dist=rad/Math.sin(THREE.MathUtils.degToRad(14))*0.92;
    camera.position.copy(c).addScaledVector(dir,dist); camera.up.set(0,0,1);
    if(Math.abs(dir.z)>0.95) camera.up.set(0,1,0);
    camera.lookAt(c); camera.updateProjectionMatrix();
    renderer.render(scene,camera);
    out.push(renderer.domElement.toDataURL('image/png'));
  }
  return out;
};
window.ready=true;
</script></body></html>
'''
RENDER_MJS = r'''import {createRequire} from 'module';
const {chromium} = createRequire(process.env.PLAYWRIGHT_DIR || (process.cwd() + '/'))('playwright');
import fs from 'fs';
const [,, jobsFile, port] = process.argv;
const jobs = JSON.parse(fs.readFileSync(jobsFile,'utf8'));
const browser = await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const page = await browser.newPage({viewport:{width:640,height:640}});
page.on('console', m=>{ if(m.type()==='error') console.log('console:', m.text()); });
await page.goto(`http://127.0.0.1:${port}/render/viewer.html`);
await page.waitForFunction(()=>window.ready===true,{timeout:60000});
for (const j of jobs){
  const imgs = await page.evaluate(async (j)=>await window.renderPiece(j.metal,j.stones,j.views), j);
  imgs.forEach((d,i)=>fs.writeFileSync(j.out[i], Buffer.from(d.split(',')[1],'base64')));
  console.log('rendered', j.out[0]);
}
await browser.close();
'''
COL = {'white': '#cfe0ff', 'pink': '#ff6fae', 'blush': '#ff94bd', 'lavender': '#b48cff', 'aqua': '#5fd4ff',
       'peach': '#ff9a5c', 'mint': '#6fe0a6', 'ruby': '#e0245e', 'sapphire': '#4a6dff', 'champagne': '#f2d9a6', 'yellow': '#ffd43b'}
os.makedirs(os.path.join(HERE, 'render'), exist_ok=True)
open(os.path.join(HERE, 'render', 'viewer.html'), 'w').write(VIEWER_HTML)
open(os.path.join(HERE, 'render', 'render.mjs'), 'w').write(RENDER_MJS)
only = sys.argv[1:]
exact = bool(only) and only[0] == '--exact'
if exact:
    only = only[1:]
tags = sorted(os.path.basename(d) for d in glob.glob(os.path.join(HERE, 'out', '*')) if os.path.isdir(d))
if only:
    tags = [t for t in tags if (t in only if exact else any(o in t for o in only))]
jobs = []
for t in tags:
    st = [dict(url=f'/render/jobs/{os.path.basename(f)}', color=COL.get(f.rsplit('_st_', 1)[1][:-4], '#fff'))
          for f in sorted(glob.glob(os.path.join(RJ, f'{t}_st_*.stl')))]
    jobs.append(dict(metal=f'/render/jobs/{t}_metal_g.stl', stones=st, views=[[1, -1.3, 1.1], [0, -0.05, 1]],
                     out=[f'{PNG}/{t}_g_34.png', f'{PNG}/{t}_g_top.png']))
    jobs.append(dict(metal=f'/render/jobs/{t}_metal_n.stl', stones=[], views=[[1, -1.3, 1.1]], out=[f'{PNG}/{t}_n_34.png']))
s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=HERE,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
jf = os.path.join(HERE, 'render', f'jobs_{os.getpid()}.json')
json.dump(jobs, open(jf, 'w'))
try:
    subprocess.run(['node', os.path.join(HERE, 'render', 'render.mjs'), jf, str(port)], cwd=HERE, check=True)
finally:
    srv.terminate(); os.remove(jf)
