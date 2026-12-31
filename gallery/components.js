import {mountNativeComponent} from './house3d.js';
const $=id=>document.getElementById(id),stage=$('native-stage'),familyNames={architecture:'建筑原生构件',landscape:'庭院景观',surface:'墙地与饰面',fantasy:'玄幻灵境'},attachNames={roof:'整栋屋顶',door:'真实门洞',window:'真实窗洞','wall-edge':'连续墙段',railing:'栏杆',floor:'地板',wall:'内墙',facade:'外墙',lot:'独立地皮'};
let active,token=0,viewer,url;
function showError(e){stage.textContent='三维预览未能加载：'+e.message}
async function choose(row,write=true,variant=0){
 const turn=++token;active=row;viewer?.dispose();viewer=null;
 $('native-name').textContent=row.name;$('native-attach').textContent=familyNames[row.family]+' · '+attachNames[row.attach];$('native-ref').textContent=row.id;$('native-desc').textContent=row.description||('原生庭院模型 · 宽高深（米） '+row.size_m?.join(' × ')+(row.emissive?' · 静态发光材质':''));
 for(const item of $('native-side').querySelectorAll('button'))item.setAttribute('aria-pressed',String(item.dataset.id===row.id));
 if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(new Blob([JSON.stringify(row,null,2)],{type:'application/json'}));$('native-download').href=url;$('native-download').download=row.id+'.json';
 $('native-variant-label').hidden=!row.variants?.length; $('native-variant').replaceChildren(...(row.variants||[]).map((v,i)=>new Option(v.name,i)));$('native-variant').value=String(variant);
 if(write)history.replaceState(null,'','#'+encodeURIComponent(row.id));
 stage.dataset.ready='';stage.textContent='正在加载实时三维模型…';
 try{const v=await mountNativeComponent(stage,row,{variant,onError:e=>{if(turn===token)showError(e)}});if(turn!==token){v.dispose();return}viewer=v;stage.dataset.ready=row.id}catch(e){if(turn===token)showError(e)}
}
try{
 const res=await fetch('../components/index.json');if(!res.ok)throw Error('图鉴未初始化');
 const catalog=await res.json();if(catalog.format!=='dream-components/1')throw Error('构件图鉴格式不符');
 for(const t of catalog.styles||[]){const option=document.createElement('option');option.value=t.id;option.textContent=t.name;$('native-style').append(option)}
 const showList=()=>{
  const node=$('native-rows'),style=$('native-style').value;node.replaceChildren()
  const rows=catalog.items.filter(r=>!style||r.styleTags?.includes(style));
  for(const [family,title] of Object.entries(familyNames)){
   const group=rows.filter(x=>x.family===family);if(!group.length)continue
   const h=document.createElement('h3');h.textContent=title;node.append(h);
   for(const row of group){
    const btn=document.createElement('button');btn.dataset.id=row.id;btn.setAttribute('aria-pressed',String(active?.id===row.id));const name=document.createElement('span');name.textContent=row.name;const place=document.createElement('small');place.textContent=attachNames[row.attach];btn.append(name,place);btn.onclick=()=>choose(row);node.append(btn);
   }
  }
  if(!rows.length){const text=document.createElement('p');text.className='native-hint';text.textContent='该风格尚未上架。';node.append(text)}
 }
 showList();$('native-style').onchange=showList;
 const match=catalog.items.find(r=>r.id===decodeURIComponent(location.hash.slice(1)))||catalog.items[0];await choose(match,false)
}catch(e){showError(e)}
$('native-copy').onclick=async()=>{if(!active)return;try{await navigator.clipboard.writeText(active.id);$('native-copy').textContent='已复制';setTimeout(()=>$('native-copy').textContent='复制编号',1300)}catch{$('native-ref').textContent=active.id}};
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>viewer?.setView(b.dataset.view);
$('native-fit').onclick=()=>viewer?.reset();

$('native-variant').onchange=()=>{if(active)choose(active,false,+$('native-variant').value)};
