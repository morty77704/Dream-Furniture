/*
 * Furniture rendering adapted from Dream-Workshop SDK viewer.js at
 * aa460a03fa650ec81dacc50bbbd12505145eefaa (public renderer).
 * This module uses its pinned Three.js bundle incl. rounded box geometry.
 * Three.js MIT license: vendor/furniture/THREE-LICENSE.txt.
 */
const REV='aa460a03fa650ec81dacc50bbbd12505145eefaa';
const KIT_PATH='sdk/furniture/three.min.js';
const KIT_URLS=[
  new URL('./vendor/furniture/three.min.js',import.meta.url).href,
  `https://raw.githubusercontent.com/morty77704/Dream-Workshop/${REV}/${KIT_PATH}`,
  `https://cdn.jsdelivr.net/gh/morty77704/Dream-Workshop@${REV}/${KIT_PATH}`
];
let T, kitPromise;
async function fetchKit(url){
 const ac=new AbortController(), timeout=setTimeout(()=>ac.abort(),18000);
 try{
  const r=await fetch(url,{signal:ac.signal,credentials:'omit'});
  if(!r.ok)throw new Error(`HTTP ${r.status}`);
  const bytes=await r.arrayBuffer();
  if(bytes.byteLength<100000||bytes.byteLength>1200000)throw new Error('渲染组件大小异常');
  const expected='b193f3da4f7c4c6b6c168caaad6947d305675538372c9a6f46d638cee7b98430';
  if(globalThis.crypto?.subtle){
   const digest=await crypto.subtle.digest('SHA-256',bytes), hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
   if(hex!==expected)throw new Error('渲染组件校验失败');
  }
  const blob=URL.createObjectURL(new Blob([bytes],{type:'text/javascript'}));
  try{
   await new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=blob;
    script.onload=()=>{script.remove();resolve()};
    script.onerror=()=>{script.remove();reject(new Error('家具渲染组件加载失败'))};
    document.head.appendChild(script);
   });
  } finally {URL.revokeObjectURL(blob)}
  if(!window.Kit3D)throw new Error('家具渲染组件无效');
 } finally {clearTimeout(timeout)}
}
export async function ensureKit(){
 if(T)return T;
 if(window.Kit3D)return T=window.Kit3D;
 if(!kitPromise)kitPromise=(async()=>{
  let last;
  for(const url of KIT_URLS){
   try{await fetchKit(url);return T=window.Kit3D}catch(e){last=e}
  }
  throw new Error('无法加载 3D 家具引擎：'+(last?.message||'网络异常'));
 })().catch(e=>{kitPromise=null;throw e});
 return kitPromise;
}
let seed=7101
function random(){seed=(seed*16807)%2147483647;return seed/2147483647}
function texture(kind){
 const c=document.createElement('canvas'),g=c.getContext('2d')
 c.width=c.height=512;g.fillStyle='#fff';g.fillRect(0,0,512,512)
 if(kind==='wood'){
  for(let i=0;i<660;i++){
   let y=random()*512
   g.beginPath()
   for(let x=0;x<=512;x+=4)g.lineTo(x,y+Math.sin(x*Math.PI/256+y*.035)*4+Math.sin(x*Math.PI/128+y*.065)*1.5)
   g.strokeStyle='rgba(75,33,15,'+(random()*.19)+')';g.lineWidth=.18+random()*1.55;g.stroke()
  }
 }else if(kind==='cloth'){
  for(let i=0;i<512;i+=4){
   g.fillStyle='rgba(55,38,28,'+(.1+random()*.12)+')';g.fillRect(i,0,1.55,512);g.fillRect(0,i,512,1.55)
  }
  for(let i=0;i<46000;i++){g.fillStyle='rgba(50,32,23,'+(.18*random())+')';g.fillRect(random()*512,random()*512,2,2)}
 }else{
  for(let i=0;i<13000;i++){g.fillStyle='rgba(98,58,38,'+(.19*random())+')';g.fillRect(random()*512,random()*512,random()*2,random()*2)}
 }
 const map=new T.CanvasTexture(c);map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;map.colorSpace=T.SRGBColorSpace
 return map
}
const maps=Object.create(null)
const getMap=f=>{
 if(!['wood','cloth','stone'].includes(f))return null;
 if(!maps.wood)for(const kind of ['wood','cloth','stone'])maps[kind]=texture(kind);
 return maps[f];
}
function material({color,finish:f}){
 const map=getMap(f)
 return new T.MeshStandardMaterial({color,map,side:T.DoubleSide,
  roughness:({ceramic:.23,metal:.29,cloth:.94,wood:.56})[f]??.7,metalness:f==='metal'?.42:0,
  bumpMap:f==='cloth'?map:null,bumpScale:.00055})
}
const vec=p=>new T.Vector3(...p)
// Single vertices at the poles and shared edges give smooth, closed seams.
function loft({start,end,rings,sides}){
 const coords=[...start],faces=[],uv=[0,0]
 let last=start,distance=0
 for(const [center,w,n,cup] of rings){
  const lift=cup/Math.hypot(...n)
  distance+=vec(center).distanceTo(vec(last));last=center
  for(let j=0;j<sides;j++){
   const angle=2*Math.PI*j/sides, u=Math.cos(angle),v=Math.sin(angle)+lift*u*u
   // Fold the textile on the two piping lines and follow the length of the spine.
   uv.push(distance*3.1,Math.asin(u)*Math.hypot(...w)*3.1)
   for(let k=0;k<3;k++)coords.push(center[k]+w[k]*u+n[k]*v)
  }
 }
 const tip=coords.length/3
 coords.push(...end)
 uv.push((distance+vec(end).distanceTo(vec(last)))*3.1,0)
 for(let j=0;j<sides;j++){
  let a=j+1,b=(j+1)%sides+1
  faces.push(0,b,a)
  for(let i=1;i<rings.length;i++){
   faces.push(a,b,a+sides,b,b+sides,a+sides)
   a+=sides;b+=sides
  }
  faces.push(a,b,tip)
 }
 const geo=new T.PlaneGeometry()
 geo.setAttribute('position',new T.BufferAttribute(new Float32Array(coords),3))
 geo.setAttribute('uv',new T.BufferAttribute(new Float32Array(uv),2))
 geo.deleteAttribute('normal')
 geo.setIndex(faces)
 geo.computeVertexNormals()
 return geo
}
function build(p,mat){
 let geo, pos=new T.Vector3(),axis
 if(p.shape==='loft')geo=loft(p)
 if(p.shape==='box')geo=p.radius?new T.RoundedBoxGeometry(...p.size,2,p.radius):new T.BoxGeometry(...p.size)
 if(p.shape==='ellipsoid')geo=new T.SphereGeometry(.5,32,16).scale(...p.size)
 if(p.shape==='lathe')geo=new T.LatheGeometry(p.profile.map(v=>new T.Vector2(...v)),40)
 if(p.shape==='rod'){
  const a=vec(p.start),b=vec(p.end)
  geo=new T.CylinderGeometry(p.tip,p.radius,a.distanceTo(b),24)
  pos.lerpVectors(a,b,.5);axis=b.sub(a).normalize()
 }
 if(p.shape==='tube')geo=new T.TubeGeometry(new T.CatmullRomCurve3(p.points.map(vec),p.closed),
      p.points.length*5,p.radius,12,p.closed)
 if(p.shape==='extrude'){
  const shape=new T.Shape(p.profile.map(a=>new T.Vector2(...a)))
  geo=new T.ExtrudeGeometry(shape,{depth:p.depth-2*p.bevel,bevelEnabled:p.bevel>0,
   bevelThickness:p.bevel,bevelSize:p.bevel,bevelOffset:-p.bevel,bevelSegments:3})
  geo.translate(0,0,-p.depth/2+p.bevel)
 }
 if(mat.map&&p.shape!=="loft"){
  const {position:v,normal:n,uv}=geo.attributes
  geo.computeBoundingBox()
  const extent=geo.boundingBox.getSize(new T.Vector3())
  const freq=mat.map===maps.cloth?3.1:1.5
  for(let i=0;i<v.count;i++){
   let x=v.getX(i),y=v.getY(i),z=v.getZ(i),a=Math.abs(n.getX(i)),b=Math.abs(n.getY(i)),c=Math.abs(n.getZ(i))
   let u=a>b&&a>c?z:x, w=b>a&&b>c?z:y
   if(extent.y>extent.x&&extent.y>extent.z)[u,w]=[w,u]
   uv.setXY(i,u*freq+.53,w*freq+.47)
  }
 }
 if(!geo)throw new Error("不支持的家具几何 "+p.shape)
 const mesh=new T.Mesh(geo,mat);mesh.position.copy(pos)
 if(axis)mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis)
 mesh.castShadow=mesh.receiveShadow=true
 const part=new T.Group();part.name=p.name||p.shape;part.add(mesh)
 part.rotation.set(...(p.rotate||[0,0,0]).map(n=>n*Math.PI/180))
 part.position.copy(vec(p.center||[0,0,0]));part.scale.set((p.mirror||'').includes('x')?-1:1,1,(p.mirror||'').includes('z')?-1:1)
 return part
}

/** Editor palette keys are version-local: original means original materials,
 * custom1, custom2 ... select the same ordinal of this design's palette map. */
export function resolvePalette(design,palette){
 const variants=design.palettes||{};
 if(Object.hasOwn(variants,palette))return palette;
 const match=/^custom([1-9]\d*)$/.exec(String(palette||''));
 return match?Object.keys(variants)[Number(match[1])-1]||'原色':'原色';
}
export function recolor(group,design,palette='原色'){
 const name=resolvePalette(design,palette);
 const row=Object.hasOwn(design.palettes||{},name)?design.palettes[name]:{};
 for(const [key,mat] of group.userData.furnitureMaterials||[]){
  mat.color.set(Object.hasOwn(row,key)?row[key]:design.materials[key].color);
 }
 group.userData.selectedPalette=name;
 return name;
}
/** Construct the exact metered design, without cast-shadow planes or editor
 * instance transforms. Ground normalization corrects only a negative bottom
 * unless ground:'always' is requested. */
export function buildGroup(design,palette='原色',options={}){
 if(!T)throw new Error('请先 await ensureKit()');
 if(!design||!Array.isArray(design.parts)||!design.parts.length||!design.materials)throw new Error('无效家具模型');
 const group=new T.Group(), contents=new T.Group();
 const mats=new Map(Object.entries(design.materials).map(([k,m])=>[k,material(m)]));
 group.userData.furnitureMaterials=mats;
 group.userData.contents=contents;
 group.add(contents);
 try{
  for(const p of design.parts){
   const m=mats.get(p.material);
   if(!m)throw new Error('家具材质不存在: '+p.material);
   contents.add(build(p,m));
  }
  const bounds=new T.Box3().setFromObject(contents,true);
  const center=bounds.getCenter(new T.Vector3());
  const floor=options.ground==='always'?bounds.min.y:options.ground===false?0:Math.min(0,bounds.min.y);
  contents.position.set(options.center===false?0:-center.x,-floor,options.center===false?0:-center.z);
  group.updateMatrixWorld(true);
  recolor(group,design,palette);
  return group;
 }catch(e){disposeGroup(group);throw e}
}
export function disposeGroup(root){
 if(!root)return;
 const geos=new Set(), materials=new Set(root.userData?.furnitureMaterials?.values?.()||[]);
 root.traverse(o=>{
  if(o.geometry)geos.add(o.geometry);
  if(o.material){for(const m of [].concat(o.material))materials.add(m)}
 });
 for(const g of geos)g.dispose();
 for(const m of materials)m.dispose();
 root.removeFromParent();
}
/** Real-time orbit viewer. Rendering is demand-driven, even while idle.
 * Uses orthographic tight camera fit, mobile pinch, drag, wheel, and reset. */
export async function mountFurniture(host, design, opts={}){
 let gpu, group, world, plane, canvas, observer, pending=0, disposed=false;
 let controller;
 const handlers=[];
 const on=(el,event,fn,options)=>{el.addEventListener(event,fn,options);handlers.push(()=>el.removeEventListener(event,fn,options))};
 try{
  await ensureKit();
  if(!host)throw new Error('找不到 3D 展示容器');
  canvas=document.createElement('canvas');
  canvas.className='furniture-webgl';
  canvas.setAttribute('aria-label','家具三维模型，可拖动旋转、缩放');
  canvas.tabIndex=0;
  Object.assign(canvas.style,{display:'block',width:'100%',height:'100%',touchAction:'none',cursor:'grab',outline:'none'});
  host.replaceChildren(canvas);
  gpu=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:false});
  gpu.setClearColor(0xf5f1e9,0);
  gpu.shadowMap.enabled=true;
  gpu.shadowMap.type=T.PCFShadowMap;
  world=new T.Scene();
  const eye=new T.OrthographicCamera();
  const light=new T.DirectionalLight(0xfff3dc,2.36);
  light.castShadow=true;
  light.shadow.mapSize.set(1024,1024);light.shadow.bias=-.00022;light.shadow.normalBias=.0016;light.shadow.radius=3;
  const fill=new T.DirectionalLight(0xfff6ed,1.02);fill.position.set(-3,4,-5);
  world.add(light,light.target,fill,new T.HemisphereLight(0xfffaf0,0xe6d2bd,1.42));
  group=buildGroup(design,opts.palette);
  world.add(group);
  const contents=group.userData.contents;
  const bounds=new T.Box3().setFromObject(contents,true),center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
  const rad=Math.max(.01,size.length()), r=rad*.84;
  light.position.copy(center).add(new T.Vector3(-.85,2.4,1.05).multiplyScalar(2*r));
  light.target.position.copy(center);
  Object.assign(light.shadow.camera,{top:r,bottom:-r,left:-r,right:r,near:.001,far:r*10});
  light.shadow.camera.updateProjectionMatrix();
  plane=new T.Mesh(new T.PlaneGeometry(rad*30,rad*30),new T.ShadowMaterial({opacity:.18,color:0x493327}));
  plane.rotation.x=-Math.PI/2;plane.position.y=-.0002;plane.receiveShadow=true;world.add(plane);
  const soft=document.createElement('canvas');soft.width=soft.height=128;
  const ctx=soft.getContext('2d'),gr=ctx.createRadialGradient(64,64,0,64,64,64);
  gr.addColorStop(0,'#fff');gr.addColorStop(.55,'#ffffff6a');gr.addColorStop(1,'#ffffff00');ctx.fillStyle=gr;ctx.fillRect(0,0,128,128);
  const softMap=new T.CanvasTexture(soft);
  const shadows=new T.Group();
  function shade(x,z,w,d,opacity,y){
   const m=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:softMap,color:0x492d21,opacity,transparent:true,depthWrite:false}));
   m.rotation.x=-Math.PI/2;m.position.set(x,y,z);shadows.add(m);
  }
  if(bounds.min.y<.02){
   shade(0,0,size.x*1.52,size.z*1.52,.15,.00005);
   for(const part of contents.children){
    const box=new T.Box3().setFromObject(part,true),v=box.getSize(new T.Vector3()),q=box.getCenter(new T.Vector3());
    if(box.min.y<.008)shade(q.x,q.z,Math.min(.25,v.x+.08),Math.min(.25,v.z+.08),.26,.0001);
   }
  }
  world.add(shadows);
  let yaw=32+(design.front||0),tilt=21,zoom=1;
  function draw(){
   if(disposed)return;
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(w<2||h<2)return;
   const deg=Math.PI/180;
   eye.rotation.set(-tilt*deg,yaw*deg,0,'YXZ');
   eye.position.set(0,0,rad*2.5).applyQuaternion(eye.quaternion).add(center);
   eye.updateMatrixWorld();
   const frame=new T.Box3();
   contents.traverse(o=>{
    if(!o.isMesh)return;
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
    frame.union(o.geometry.boundingBox.clone().applyMatrix4(eye.matrixWorldInverse.clone().multiply(o.matrixWorld)));
   });
   const s=frame.getSize(new T.Vector3()),mid=frame.getCenter(new T.Vector3()),k=Math.max(s.x/w,s.y/h)*1.18/zoom;
   Object.assign(eye,{left:mid.x-k*w/2,right:mid.x+k*w/2,top:mid.y+k*h/2,bottom:mid.y-k*h/2,near:.0001,far:rad*6});
   eye.updateProjectionMatrix();
   const pixelRatio=Math.min(window.devicePixelRatio||1,1.8,1800/Math.max(w,h));
   gpu.setPixelRatio(pixelRatio);
   gpu.setSize(w,h,false);
   gpu.render(world,eye);
   gpu.shadowMap.autoUpdate=false;
   canvas.dataset.rendered='true';
  }
  function redraw(){
   if(disposed||pending)return;
   pending=requestAnimationFrame(()=>{pending=0;try{draw()}catch(e){opts.onError?.(e)}});
  }
  function scale(f){zoom=Math.max(.5,Math.min(3.5,zoom*f));redraw()}
  function setView(view){
   const settings={iso:[32,21],front:[0,0],back:[180,0],left:[-90,0],right:[90,0],side:[90,0],top:[0,90]};
   const [a,e]=settings[view]||settings.iso;
   yaw=a+(design.front||0);tilt=e;zoom=1;redraw();
  }
  const pointers=new Map();
  const point=e=>({x:e.clientX,y:e.clientY});
  let drag=null,pinch=null;
  function pinchDistance(){const [a,b]=pointers.values();return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0}
  function refreshDrag(){
   if(pointers.size===2){pinch={distance:pinchDistance(),zoom};drag=null}
   else if(pointers.size===1){const [p]=pointers.values();drag={...p,yaw,tilt};pinch=null}
   else {drag=pinch=null;canvas.style.cursor='grab'}
  }
  on(canvas,'pointerdown',e=>{
   if(e.pointerType==='mouse'&&e.button!==0)return;
   canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,point(e));canvas.style.cursor='grabbing';refreshDrag();
  });
  on(canvas,'pointermove',e=>{
   if(!pointers.has(e.pointerId))return;
   pointers.set(e.pointerId,point(e));
   if(pinch&&pointers.size===2&&pinch.distance>1){
    zoom=Math.max(.5,Math.min(3.5,pinch.zoom*pinchDistance()/pinch.distance));redraw();
   }else if(drag&&pointers.size===1){
    yaw=drag.yaw-(e.clientX-drag.x)*.43;tilt=Math.min(90,Math.max(-15,drag.tilt+(e.clientY-drag.y)*.35));redraw();
   }
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])on(canvas,event,e=>{pointers.delete(e.pointerId);refreshDrag()});
  on(canvas,'wheel',e=>{e.preventDefault();scale(e.deltaY<0?1.12:1/1.12)},{passive:false});
  on(canvas,'keydown',e=>{
   if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-','Home'].includes(e.key)){
    e.preventDefault();
    if(e.key==='ArrowLeft')yaw-=15;if(e.key==='ArrowRight')yaw+=15;
    if(e.key==='ArrowUp')tilt=Math.min(90,tilt+10);if(e.key==='ArrowDown')tilt=Math.max(-15,tilt-10);
    if(e.key==='+')scale(1.12);if(e.key==='-')scale(1/1.12);if(e.key==='Home')setView('iso');
    redraw();
   }
  });
  on(canvas,'webglcontextlost',e=>{if(!disposed){e.preventDefault();opts.onError?.(new Error('3D 图形上下文失效'))}});
  observer=new ResizeObserver(redraw);observer.observe(host);
  controller={
   setPalette(p){const name=recolor(group,design,p);redraw();return name},
   setView,zoomIn:()=>scale(1.12),zoomOut:()=>scale(1/1.12),reset:()=>setView('iso'),
   dispose(){
    if(disposed)return;disposed=true;cancelAnimationFrame(pending);observer.disconnect();handlers.forEach(fn=>fn());
    disposeGroup(group);disposeGroup(shadows);softMap.dispose();disposeGroup(plane);
    light.shadow.map?.dispose();gpu.dispose();gpu.forceContextLoss();
    if(host.contains(canvas))canvas.remove();
   },
   getState:()=>({yaw,tilt,zoom,palette:group.userData.selectedPalette}),
   group,canvas
  };
  draw();
  return controller;
 }catch(e){
  if(controller)controller.dispose();
  else{disposed=true;observer?.disconnect();handlers.forEach(fn=>fn());cancelAnimationFrame(pending);disposeGroup(group);disposeGroup(plane);gpu?.dispose();gpu?.forceContextLoss();canvas?.remove()}
  opts.onError?.(e);
  throw e;
 }
}
