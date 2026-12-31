import DreamLotScene from './lot-scene.js';
import './vendor/architecture/native-architecture.js';
import './vendor/architecture/native-landscape.js';
import './vendor/architecture/native-fantasy.js';
import './vendor/architecture/native-surfaces.js';
import './vendor/architecture/native-railings.js';
/**
 * Interactive read-only architecture gallery.
 * Architecture geometry/roof/stair/wall rendering: official Dream-Workshop
 * renderer, immutable revision ddab84628a6c67c6f866cbe981c5bdfcba088dbc.
 * See architecture-renderer.md for provenance and license.
 */
import { ensureKit, buildGroup, disposeGroup } from './furniture3d.js';

const REVISION = 'aa460a03fa650ec81dacc50bbbd12505145eefaa';
const RENDER_REVISION = 'ddab84628a6c67c6f866cbe981c5bdfcba088dbc';
const ROOT = 'https://raw.githubusercontent.com/morty77704/Dream-Workshop/' + RENDER_REVISION + '/sdk/architecture/renderer/';
const CDN = 'https://cdn.jsdelivr.net/gh/morty77704/Dream-Workshop@' + RENDER_REVISION + '/sdk/architecture/renderer/';
const GRAPHICS_SHA = '63a466b0f973db3c40bab50f641d40cf91a5c65e75b9c85bca1ae56a416f64e7';
const MODEL_SHA = '2397b6e30dbf526c7dbea96434323a084e525bdaadde2077d8a4480345b6607b';
let graphicsPromise, architecturePromise;
const DEG = Math.PI / 180;
const clamp = (n,a,b) => Math.max(a, Math.min(b,n));
const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);

async function readAsset(file) {
  let last;
  for(const base of [new URL('./vendor/architecture/',import.meta.url), ROOT, CDN]){
    try {
      const response = await fetch(new URL(file,base), {credentials:'omit'});
      if (!response.ok) throw Error('HTTP '+response.status);
      return await response.arrayBuffer();
    } catch (error) { last = error; }
  }
  throw Error('建筑渲染资源无法加载：'+file+' · '+(last?.message||''));
}
async function verifyAsset(bytes, expected) {
  if (!globalThis.crypto?.subtle) return;
  const actual=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(actual!==expected) throw Error('建筑渲染组件资源校验失败');
}

// Standalone native geometry only needs Three and the procedural helpers.
// Defer the much larger builtin model catalog until a furnished scene needs it.
async function ensureGraphics() {
  if (!graphicsPromise) graphicsPromise=(async()=>{
    const source=await readAsset('graphics.js');
    await verifyAsset(source,GRAPHICS_SHA);
    const sourceText=new TextDecoder().decode(source);
    // Export only: the trusted pinned script bundles the full Three namespace.
    const exportStart='globalThis.DreamGraphics={shell:';
    if(!sourceText.includes(exportStart)) throw Error('建筑渲染模块版本不匹配');
    const patched=sourceText.replace(exportStart,'globalThis.DreamGraphics={Tfull:fs,initModels:models=>{g3=models},shell:');
    const blobURL=URL.createObjectURL(new Blob([patched],{type:'text/javascript'}));
    try {
      await new Promise((ok,no)=>{
        const script=document.createElement('script'); script.src=blobURL;
        script.onload=()=>{script.remove();ok();};
        script.onerror=()=>{script.remove();no(Error('建筑渲染组件执行失败'));};
        document.head.append(script);
      });
    } finally { URL.revokeObjectURL(blobURL); }
    const g=globalThis.DreamGraphics;
    if(!g?.Tfull?.Raycaster) throw Error('建筑渲染组件未初始化');
    return {g,T:g.Tfull};
  })().catch(e=>{graphicsPromise=null;throw e;});
  return graphicsPromise;
}
async function ensureArchitecture(meta) {
  const builtin=meta?.builtin;
  if (builtin && (builtin.revision!==REVISION || builtin.sha256!==MODEL_SHA)) {
    throw Error('该住宅使用尚未支持的内置家具版本，请下载原存档在匹配版本编辑器打开。');
  }
  if (!architecturePromise) architecturePromise=(async()=>{
    const [{g,T},rawModels]=await Promise.all([ensureGraphics(),readAsset('models.json')]);
    await verifyAsset(rawModels,MODEL_SHA);
    const models=JSON.parse(new TextDecoder().decode(rawModels));
    g.initModels(models);
    return {g,T,models};
  })().catch(e=>{architecturePromise=null;throw e;});
  return architecturePromise;
}

export function normalizedLevels(house) {
  return Array.isArray(house.levels) ? house.levels : [{...house,height:house.height??2.85,following:false}];
}

// Room-specific item indices supplied by the housing metadata are authoritative.
// Do not assume items belonging to one room are contiguous in the original list.
export function isolateLevel(level, index, levelMeta) {
  const spec=level.room, room=(spec.rooms||[spec])[index];
  if (!room) throw Error('找不到该空间');
  const rowIndices=levelMeta?.rooms?.find(r=>r.index===index)?.items;
  if (!Array.isArray(rowIndices)) throw Error('住宅空间索引缺失');
  const oldToNew=new Map(rowIndices.map((old,i)=>[old,i]));
  const belongs=(a,b)=>room.points.some(([x,z],i)=>{
    const [u,v]=room.points[(i+1)%room.points.length], len=(u-x)**2+(v-z)**2;
    return [a,b].every(([s,t])=>{
      const dot=(s-x)*(u-x)+(t-z)*(v-z);
      return dot>=-1e-6 && dot<=len+1e-6 && Math.abs((s-x)*(v-z)-(t-z)*(u-x))<1e-6;
    });
  });
  const openings=rows=>(rows||[]).filter(o=>belongs(o.a,o.b));
  return {
    data:{
      ...level, room:{...room,doors:openings(spec.doors||room.doors),
        windows:openings(spec.windows||room.windows),railings:(spec.railings||[]).filter(([a,b])=>belongs(a,b))},
      finishes:{...level.finishes,
        floors:(level.finishes?.floors||[]).filter(f=>f.room===index).map(f=>({...f,room:0}))},
      items:rowIndices.map(i=>level.items[i]),
      supports:(level.supports||[]).filter(([a,b])=>oldToNew.has(a)&&oldToNew.has(b))
        .map(([a,b])=>[oldToNew.get(a),oldToNew.get(b)])
    },
    rowIndices,
  };
}

function lighting(T,world,center,radius) {
  const sun=new T.DirectionalLight(0xfff5e8,2.12);
  sun.position.copy(center).add(new T.Vector3(radius,2*radius,radius));
  sun.target.position.copy(center);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1536,1536);
  sun.shadow.bias=-.0002;
  sun.shadow.normalBias=.009;
  Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,near:.1,far:4*radius});
  sun.shadow.camera.updateProjectionMatrix();
  const fill=new T.DirectionalLight(0xedefff,.64);
  fill.position.set(-3,4,-2);
  world.add(sun,sun.target,fill,new T.HemisphereLight(0xfff9f1,0xdecdbb,1.62));
  return sun;
}

function cutaway(walls,height,x,z,top,lowWall) {
  for(const w of Object.values(walls)){
    if(w===walls.base) continue;
    const {shared,normal,cap,railing}=w.userData;
    w.visible=top||shared||railing||!normal||normal[0]*x+normal[1]*z>.001;
    if(shared&&!railing) w.traverse(obj=>{
      if(!obj.isMesh||obj===cap)return;
      for(const mat of [obj.material].flat()){
        mat.clippingPlanes=top?null:[lowWall];mat.clipShadows=!top;
      }
    });
    if(cap){
      cap.position.y=shared&&!top?.48-height:0;
      cap.visible=!!shared||top;
      cap.material.opacity=.88;
    }
  }
}

// Cached builtin geometries/materials belong to the official shared renderer.
// Dispose all newly-created shell/lighting objects and custom meshes, but leave
// the immutable builtin cache available when changing floors or viewing components.
function freeScene(active) {
  if(!active)return;
  active.sun?.shadow?.dispose();
  const skip=new Set();
  for(const o of active.picks||[]){
    o.traverse(ch=>skip.add(ch));
    if(o.userData.galleryCustom)disposeGroup(o);
  }
  const geos=new Set(),mats=new Set();
  active.world.traverse(o=>{
    if(skip.has(o))return;
    if(o.geometry)geos.add(o.geometry);
    if(o.material)for(const m of [o.material].flat())mats.add(m);
  });
  for(const g of geos)g.dispose();
  for(const m of mats)m.dispose();
  active.world.clear();
}

function makeRenderer(host,T,onError){
  const canvas=document.createElement('canvas');
  canvas.className='house3d-canvas';
  canvas.style.cssText='display:block;width:100%;height:100%;touch-action:none;cursor:grab';
  canvas.setAttribute('aria-label','三维住宅展览：拖动旋转，滚轮或双指缩放，点击家具查看详情');
  canvas.tabIndex=0;
  const gpu=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  gpu.setClearColor(0xf5f2eb,1);
  gpu.localClippingEnabled=true;
  gpu.shadowMap.enabled=true;
  gpu.shadowMap.type=T.PCFShadowMap;
  host.replaceChildren(canvas);
  const lost=e=>{e.preventDefault();onError?.(Error('WebGL 上下文丢失，请切换预览后重试。'));};
  canvas.addEventListener('webglcontextlost',lost);
  return {canvas,gpu,release:()=>{canvas.removeEventListener('webglcontextlost',lost);gpu.forceContextLoss();}};
}

function getBounds(T,world) {
  const box=new T.Box3().setFromObject(world);
  if(box.isEmpty())throw Error('场景中没有可展示的模型');
  return {center:box.getCenter(new T.Vector3()),radius:box.getSize(new T.Vector3()).length()/2+1};
}

function makeViewer(host,T,assemble,{onError,onSelect,onCut,initialYaw=42,initialPitch=.59,initialZoom=1}={}){
  const {canvas,gpu,release}=makeRenderer(host,T,onError);
  let active,eye,frameScale,state={yaw:initialYaw,pitch:initialPitch,zoom:initialZoom};
  let disposed=false,raf=0;const pointers=new Map();let dragged=false,down;
  const raycaster=new T.Raycaster();
  const lowWall=new T.Plane(new T.Vector3(0,-1,0),.48);
  const notify=e=>{if(onError)onError(e);else console.error(e);};
  function render(){
    raf=0;
    if(disposed||!active)return;
    try{
      const rect=host.getBoundingClientRect();
      const width=Math.floor(rect.width), height=Math.floor(rect.height);
      if(width<2||height<2)return;
      const top=state.pitch>Math.PI/2-.005;
      onCut?.(active,state,lowWall);
      const {world,center,radius}=active;
      eye=new T.OrthographicCamera();
      eye.rotation.set(-state.pitch,state.yaw*DEG,0,'YXZ');
      eye.position.set(0,0,3*radius).applyQuaternion(eye.quaternion).add(center);
      eye.updateMatrixWorld();
      const bounds=new T.Box3();
      world.updateMatrixWorld(true);
      world.traverseVisible(o=>{
        if(!o.isMesh||o.material===undefined)return;
        if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
        bounds.union(o.geometry.boundingBox.clone().applyMatrix4(eye.matrixWorldInverse.clone().multiply(o.matrixWorld)));
      });
      const size=bounds.getSize(new T.Vector3()),mid=bounds.getCenter(new T.Vector3());
      frameScale=Math.max(size.x/width,size.y/height)*1.11/state.zoom;
      if(!(frameScale>0&&Number.isFinite(frameScale)))throw Error('场景相机边界无效');
      Object.assign(eye,{left:mid.x-width*frameScale/2,right:mid.x+width*frameScale/2,top:mid.y+height*frameScale/2,
        bottom:mid.y-height*frameScale/2,near:.01,far:6*radius});
      eye.updateProjectionMatrix();
      gpu.setPixelRatio(Math.min(1.6,window.devicePixelRatio||1));
      gpu.setSize(width,height,false);
      gpu.render(world,eye);
      if(gpu.getContext().isContextLost())throw Error('场景 WebGL 上下文丢失');
    }catch(e){notify(e);}
  }
  function schedule(){if(!disposed&&!raf)raf=requestAnimationFrame(render);}
  function rebuild(){
    if(disposed)return;
    const next=assemble();
    freeScene(active);active=next;
    gpu.renderLists.dispose();
    schedule();
  }
  function selectAt(x,y){
    if(!active||!eye||!onSelect)return;
    const r=canvas.getBoundingClientRect();
    raycaster.setFromCamera(new T.Vector2((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2),eye);
    // Ignore the official builtin's transparent contact-shadow plane and the
    // custom model's floor shadow, if present. Only real furniture is selectable.
    const hits=raycaster.intersectObjects(active.world.children,true);
    for(const hit of hits){
      const mat=Array.isArray(hit.object.material)?hit.object.material[hit.face?.materialIndex??0]:hit.object.material;
      if(!mat||mat.transparent&&(!mat.depthWrite||mat.opacity<.65))continue;
      if(mat.clippingPlanes?.some(plane=>plane.distanceToPoint(hit.point)<0))continue;
      let p=hit.object,item=null,hidden=false;
      while(p){if(p.visible===false){hidden=true;break;}
        if(p.userData.galleryPick)item=p.userData.galleryPick;p=p.parent;}
      if(hidden)continue;
      // The closest opaque visible geometry blocks picking through walls or
      // the roof. Transparent contact shadows/glazing are ignored.
      if(item)onSelect(item);
      return;
    }
  }
  const dist=()=>{const a=[...pointers.values()];return a.length>=2?Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y):0;};
  const onDown=e=>{
    canvas.setPointerCapture?.(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size===1){dragged=false;down={x:e.clientX,y:e.clientY};}
    else dragged=true;
    canvas.style.cursor='grabbing';
  };
  const onMove=e=>{
    const old=pointers.get(e.pointerId);if(!old)return;
    const oldDist=dist();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size>=2){
      const newDist=dist();if(oldDist>0&&newDist>0)state.zoom=clamp(state.zoom*newDist/oldDist,.55,4);
      dragged=true;
    }else{
      if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>4)dragged=true;
      if(dragged){state.yaw-=(e.clientX-old.x)*.38;state.pitch=clamp(state.pitch+(e.clientY-old.y)*.004,.07,Math.PI/2);}
    }
    schedule();
  };
  const onUp=e=>{
    if(e.type==='pointerup'&&pointers.size===1&&!dragged)selectAt(e.clientX,e.clientY);
    pointers.delete(e.pointerId);if(!pointers.size)canvas.style.cursor='grab';
  };
  const wheel=e=>{e.preventDefault();state.zoom=clamp(state.zoom*Math.exp(-e.deltaY*.0013),.55,4);schedule();};
  const keyboard=e=>{
    const d={ArrowLeft:-15,ArrowRight:15}[e.key];
    if(d){e.preventDefault();state.yaw+=d;schedule();}
    else if(e.key==='+'||e.key==='='){e.preventDefault();zoomBy(1.2);}
    else if(e.key==='-'){e.preventDefault();zoomBy(1/1.2);}
  };
  canvas.addEventListener('pointerdown',onDown);canvas.addEventListener('pointermove',onMove);
  canvas.addEventListener('pointerup',onUp);canvas.addEventListener('pointercancel',onUp);
  canvas.addEventListener('wheel',wheel,{passive:false});canvas.addEventListener('keydown',keyboard);
  const ro=new ResizeObserver(schedule);ro.observe(host);
  function zoomBy(factor){state.zoom=clamp(state.zoom*factor,.55,4);schedule();}
  function reset(){state={yaw:initialYaw,pitch:initialPitch,zoom:initialZoom};schedule();}
  function setView(view){
    const angles={iso:[initialYaw,initialPitch],front:[0,.12],back:[180,.12],left:[-90,.12],right:[90,.12],side:[90,.12],top:[0,Math.PI/2]};
    if(!own(angles,view))return;
    [state.yaw,state.pitch]=angles[view];state.zoom=1;schedule();
  }
  function dispose(){
    if(disposed)return;
    disposed=true;ro.disconnect();if(raf)cancelAnimationFrame(raf);
    freeScene(active);gpu.renderLists.dispose();gpu.dispose();release();
    canvas.remove();
  }
  try{rebuild();}catch(e){dispose();throw e;}
  return {rebuild,dispose,setView,reset,zoomIn:()=>zoomBy(1.2),zoomOut:()=>zoomBy(1/1.2),
    // Explicit diagnostic API useful for testing actual 3D placements.
    getScene:()=>active,getCamera:()=>eye,getView:()=>({...state}),renderNow:render,selectAt};
}

export async function mountHouse(host,house,meta,{onSelect,onError}={}){
  const {g,T,models}=await ensureArchitecture(meta);
  const dependencies=new Map(meta.dependencies.map(d=>[d.id,d]));
  if(meta.dependencies.some(d=>d.source==='catalog'))await ensureKit();
  const levels=normalizedLevels(house);
  let floor=meta.kind==='house'&&house.roof?0:1,roomIndex=null;
  function assemble(){
    const world=new T.Scene(),layers=[],picks=[],renderedSupports=[];
    world.background=new T.Color(0xf5f2eb);
    let y=0;
    for(const [i,original] of levels.entries()){
      const baseY=y;y+=original.height+.187;
      if(floor&&i!==floor-1)continue;
      const selected=roomIndex===null?{data:original,rowIndices:original.items.map((_,j)=>j)}:
        isolateLevel(original,roomIndex,meta.levels.find(l=>l.floor===i+1));
      const {data,rowIndices}=selected;
      const group=new T.Group();
      // Render single cutaway floor at y=0 (official low-wall clipping has
      // global Y coordinates). Exterior retains accumulated story height.
      group.position.y=floor?0:baseY;
      world.add(group);
      const walls=g.shell(group,data,i,levels,models);
      for(const [j,row] of data.items.entries()){
        const [id,x,z,turn,sx,sy,sz,variant='original',height=0]=row;
        const dependency=dependencies.get(id);
        if(!dependency)throw Error('缺少家具依赖：'+id);
        let obj,design=null,publishedModel=null;
        if(dependency.source==='catalog'){
          design=house.customFurniture?.[dependency.embeddedIndex];
          if(!design)throw Error('存档内缺少云端家具模型：'+dependency.ref);
          obj=buildGroup(design,variant,{center:true,ground:true});
          obj.position.set(x,.012+height,z);
          obj.rotation.y=turn*DEG;
          obj.scale.set(sx,sy,sz);
          obj.userData.galleryCustom=true;
        }else{
          obj=g.furniture(row);
          if(height)obj.position.y+=height;
          // No fake floor-contact shadow on an object mounted on a countertop.
          if(height)for(const c of obj.children)if(c.material?.transparent)c.visible=false;
          publishedModel=models[String(id)];
        }
        obj.userData.galleryPick={dependency,row,floor:i+1,index:rowIndices[j],design,
          builtinModel:publishedModel?{format:'dream-builtin-mesh/1',revision:REVISION,id,name:dependency.name,...publishedModel}:null};
        group.add(obj);
        picks.push(obj);
      }
      for(const [a,b] of data.supports||[])renderedSupports.push({floor:i+1,child:rowIndices[a],parent:rowIndices[b]});
      const connections=g.buildConnections(i,!!floor);
      if(roomIndex!==null){
        for(const obj of [...connections.children]){
          if(!g.containsXZ(data.room.points,obj.position.x,obj.position.z))obj.removeFromParent();
        }
      }
      group.add(connections);
      if(!floor&&house.roof)group.add(g.cover(data,walls,house.roof,levels[i+1]));
      layers.push({walls,height:data.height,group,floor:i+1});
    }
    if(house.lot&&roomIndex===null&&(!floor||floor===1)){
      const plot=DreamLotScene.build(T,house.lot,(row)=>{
        const [id,x,z,turn,sx,sy,sz,variant='original']=row,dependency=dependencies.get(id);
        if(!dependency)throw Error('缺少庭院家具依赖：'+id);
        const design=dependency.source==='catalog'?house.customFurniture?.[dependency.embeddedIndex]:null;
        const obj=design?buildGroup(design,variant,{center:true,ground:true}):g.furniture(row);
        if(design){obj.position.set(x,.012,z);obj.rotation.y=turn*DEG;obj.scale.set(sx,sy,sz);obj.userData.galleryCustom=true;}
        obj.userData.galleryPick={dependency,row,floor:0,index:house.lot.items.indexOf(row),design,
          builtinModel:design?null:{format:'dream-builtin-mesh/1',revision:REVISION,id,name:dependency.name,...models[String(id)]}};
        picks.push(obj);return obj;
      });world.add(plot);
    }
    const {center,radius}=getBounds(T,world);
    const sun=lighting(T,world,center,radius);
    return {world,layers,center,radius,sun,picks,renderedSupports,floor,roomIndex};
  }
  const viewer=makeViewer(host,T,assemble,{
    onError,onSelect,initialPitch:.59,
    onCut:(active,state,plane)=>{
      if(!floor)return;
      const top=state.pitch>Math.PI/2-.005,x=Math.sin(state.yaw*DEG),z=Math.cos(state.yaw*DEG);
      g.landingClip.constant=top?1.15:.18;
      for(const l of active.layers)cutaway(l.walls,l.height,x,z,top,plane);
    }
  });
  function setFloor(n){
    n=Number(n);
    if(!Number.isInteger(n)||n<0||n>levels.length)return;
    if(n===0&&(!house.roof||meta.kind!=='house'))n=1;
    if(n===floor&&roomIndex===null)return;
    const old=[floor,roomIndex];floor=n;roomIndex=null;
    try{viewer.rebuild();viewer.reset();}catch(e){[floor,roomIndex]=old;throw e;}
  }
  function setRoom(n){
    if(n!==null){
      n=Number(n);
      if(!Number.isInteger(n)||n<0)return;
      if(!floor)floor=1;
      if(!meta.levels.find(l=>l.floor===floor)?.rooms?.some(r=>r.index===n))return;
    }
    if(n===roomIndex)return;
    const old=roomIndex;roomIndex=n;
    try{viewer.rebuild();viewer.reset();}catch(e){roomIndex=old;throw e;}
  }
  // Optional exact cutaway state for UI and browser regression.
  return {...viewer,setFloor,setRoom,getFloor:()=>floor,getRoom:()=>roomIndex,
    getBuiltinModel:id=>builtinPayload(models,id,dependencies.get(Number(id))?.name)};
}

/**
 * Independent preview of a particular builtin mesh; original pinned mesh format
 * is read-only renderer data, not an editable dream-furniture/1 design.
 * Called from a house selection, after the official model table is initialized.
 */
function builtinPayload(models,id,name) {
  const mesh=models[String(id)];
  return mesh?{format:'dream-builtin-mesh/1',revision:REVISION,id:Number(id),name:name??('builtin:'+id),...mesh}:null;
}
export async function getBuiltinModel(id,name) {
  const {models}=await ensureArchitecture();
  return builtinPayload(models,id,name);
}
export async function mountBuiltin(host,dependency,row,{onError}={}){
  const {g,T,models}=await ensureArchitecture();
  const id=dependency.id;
  if(!models[String(id)])throw Error('内置家具模型缺失');
  let variant=row?.[7]||'original';
  function assemble(){
    const world=new T.Scene();world.background=new T.Color(0xf5f2eb);
    const obj=g.furniture([id,0,0,0,1,1,1,variant]);
    obj.userData.galleryPick={dependency,row};
    world.add(obj);
    const {center,radius}=getBounds(T,world);
    const sun=lighting(T,world,center,radius);
    return {world,center,radius,sun,picks:[obj]};
  }
  const viewer=makeViewer(host,T,assemble,{onError,initialYaw:30,initialPitch:.4});
  return {...viewer,
    variants:(models[String(id)].variants||[]).map(v=>v.key),setPalette:key=>{variant=key;viewer.rebuild();},
  };
}


// A native asset is a typed construction slot, not a downloadable furniture mesh.
// Render with the exact same geometry builders used by the editor and house stage.
export async function mountNativeComponent(host,entry,{onError,variant=0}={}){
  const {T}=await ensureGraphics();
  const A=globalThis.DreamNativeArchitecture;
  function assemble(){
    const world=new T.Scene();world.background=new T.Color(0xf5f2eb);
    const group=new T.Group();world.add(group);
    const wall=new T.MeshStandardMaterial({color:0xe8e2d0,roughness:.86});
    const platform=new T.MeshStandardMaterial({color:0xbbad96,roughness:.86});
    function box(w,h,d,x,y,z,mat=wall){
      const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;group.add(m);
    }
    if(entry.attach==='roof'){
      const w=5.5,d=3.6,points=[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]];
      const part={bounds:{l:-w/2,r:w/2,t:-d/2,b:d/2,width:w,depth:d,cx:0,cz:0,area:w*d},loops:[{points}]};
      group.add(A.roof(T,[part],.3,{kind:'xianxia',pitch:32,color:'slate',axis:'auto'},()=>{throw Error('非法预览屋面')}));
      box(w,.3,d,0,.15,0,platform)
    }else if(entry.attach==='door'){
      (entry.kind==="euro-panel"?A.europeanDoor:A.latticeDoor)(T,group,1.4,false,.14)
      box(.43,2.85,.14,-.925,1.425,0);box(.43,2.85,.14,.925,1.425,0);box(1.42,.65,.14,0,2.525,0)
      box(2.4,.1,.67,0,-.05,0,platform)
    }else if(entry.attach==='window'){
      const width=entry.size_m?.[0]||2.24,side=width/2+.16;
      (entry.kind==="euro-arch"?A.europeanWindow:A.latticeWindow)(T,group,width,false,.14)
      box(.32,2.85,.14,-side,1.425,0);box(.32,2.85,.14,side,1.425,0)
      box(width,.86,.14,0,.43,0);box(width,.35,.14,0,2.675,0);box(width+.76,.1,.7,0,-.05,0,platform)
    }else if(entry.attach==='wall-edge'){
      (entry.kind==="euro-colonnade"?A.europeanColonnade:A.colonnade)(T,group,4.6,2.85);box(4.75,.12,.66,0,-.06,0,platform)
    }else if(entry.attach==='railing'){
      globalThis.DreamNativeRailings.build(T,group,3.4,entry.kind,1.05);box(3.6,.1,.6,0,-.05,0,platform)
    }else if(['floor','wall','facade'].includes(entry.attach)){
      let map,w,h;
      if(entry.attach==='facade'){
        map=globalThis.DreamNativeSurfaces.facadeTile(T,{id:entry.kind,v:variant}).clone();map.repeat.set(1,1);w=3.2;h=4.8
      }else{
        const raw=globalThis.DreamNativeSurfaces.tile(entry.kind,variant);map=new T.CanvasTexture(raw.canvas);
        map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
        w=entry.attach==='floor'?3.5:3.2;h=entry.attach==='floor'?3.1:2.85;map.repeat.set(w/raw.w,h/raw.h)
      }
      const mat=new T.MeshStandardMaterial({map,color:0xffffff,roughness:.82,side:T.DoubleSide});
      const face=new T.Mesh(new T.PlaneGeometry(w,h),mat);face.receiveShadow=true;
      if(entry.attach==='floor'){face.rotation.x=-Math.PI/2;face.position.y=.004;box(w,.12,h,0,-.06,0,platform)}
      else{face.position.set(0,h/2,.081);box(w,h,.16,0,h/2,0,wall);box(w+.1,.1,.55,0,-.05,0,platform)}
      group.add(face)
    }else if(entry.attach==='lot'){
      const detail=new T.Group();group.add(detail);detail.scale.set(...entry.size_m);
      if(!globalThis.DreamNativeLandscape.build(T,detail,entry.kind)&&!globalThis.DreamNativeFantasy.build(T,detail,entry.kind))throw Error('未识别构件');
      box(entry.size_m[0]+.28,.08,entry.size_m[2]+.28,0,-.04,0,platform)
    }else throw Error('未知构件安装类型')
    const {center,radius}=getBounds(T,world);const sun=lighting(T,world,center,radius);
    return {world,center,radius,sun,picks:[]};
  }
  return makeViewer(host,T,assemble,{onError,initialPitch:entry.kind==='formation'?1.13:.48,initialZoom:1.0});
}
