import {mountNativeComponent} from './house3d.js';
import {componentPrimaryStyle, styleOptions, styleLabel} from './taxonomy.js';
const $=id=>document.getElementById(id),stage=$('native-stage'),familyNames={architecture:'建筑原生构件',landscape:'庭院景观',surface:'墙地与饰面',fantasy:'玄幻灵境'},attachNames={roof:'整栋屋顶',door:'真实门洞',window:'真实窗洞','wall-edge':'连续墙段',railing:'栏杆',floor:'地板',wall:'内墙',facade:'外墙',lot:'独立地皮'};
let active,token=0,viewer,url;
function showError(e){stage.textContent='三维预览未能加载：'+e.message}
function setAvailable(available){
 $('native-copy').disabled=!available;
 $('native-copy').textContent='复制编号';
 $('native-download').hidden=!available;
 for(const b of document.querySelectorAll('[data-view],#native-fit'))b.disabled=!available;
}
function releaseDownload(){
 if(url)URL.revokeObjectURL(url);
 url=null;
 const link=$('native-download');link.removeAttribute('href');link.removeAttribute('download');
}
function clearSelection(message='该风格尚未上架。'){
 ++token;active=null;viewer?.dispose();viewer=null;releaseDownload();setAvailable(false);
 $('native-name').textContent='暂无匹配构件';$('native-attach').textContent='';$('native-ref').textContent='';$('native-desc').textContent='';
 $('native-variant-label').hidden=true;$('native-variant').replaceChildren();
 for(const item of $('native-side').querySelectorAll('button'))item.setAttribute('aria-pressed','false');
 stage.dataset.ready='';stage.textContent=message;history.replaceState(null,'',location.pathname+location.search);
}
async function choose(row,write=true,variant=0){
 const turn=++token;active=row;viewer?.dispose();viewer=null;setAvailable(true);
 $('native-name').textContent=row.name;$('native-attach').textContent=familyNames[row.family]+' · '+attachNames[row.attach]+' · '+styleLabel(componentPrimaryStyle(row));$('native-ref').textContent=row.id;$('native-desc').textContent=row.description||('原生庭院模型 · 宽高深（米） '+row.size_m?.join(' × ')+(row.emissive?' · 静态发光材质':''));
 for(const item of $('native-side').querySelectorAll('button'))item.setAttribute('aria-pressed',String(item.dataset.id===row.id));
 releaseDownload();url=URL.createObjectURL(new Blob([JSON.stringify(row,null,2)],{type:'application/json'}));$('native-download').href=url;$('native-download').download=row.id+'.json';
 $('native-variant-label').hidden=!row.variants?.length; $('native-variant').replaceChildren(...(row.variants||[]).map((v,i)=>new Option(v.name,i)));$('native-variant').value=String(variant);
 if(write)history.replaceState(null,'','#'+encodeURIComponent(row.id));
 stage.dataset.ready='';const host=document.createElement('div');host.style.cssText='width:100%;height:100%;display:flex;align-items:center;justify-content:center';host.textContent='正在加载实时三维模型…';stage.replaceChildren(host);
 try{const v=await mountNativeComponent(host,row,{variant,onError:e=>{if(turn===token)showError(e)}});if(turn!==token){v.dispose();return}viewer=v;stage.dataset.ready=row.id}catch(e){if(turn===token)showError(e)}
}
setAvailable(false);
try{
 const res=await fetch('../components/index.json');if(!res.ok)throw Error('图鉴未初始化');
 const catalog=await res.json();if(catalog.format!=='dream-components/1')throw Error('构件图鉴格式不符');
 for(const [id,label] of styleOptions(catalog.items,componentPrimaryStyle)){$('native-style').append(new Option(label,id))}
 const requestedStyle=new URL(location.href).searchParams.get('style');
 if([...$('native-style').options].some(o=>o.value===requestedStyle))$('native-style').value=requestedStyle;
 const showList=()=>{
  const node=$('native-rows'),style=$('native-style').value;node.replaceChildren()
  const rows=catalog.items.filter(r=>!style||componentPrimaryStyle(r)===style);
  for(const [family,title] of Object.entries(familyNames)){
   const group=rows.filter(x=>x.family===family);if(!group.length)continue
   const h=document.createElement('h3');h.textContent=title;node.append(h);
   for(const row of group){
    const btn=document.createElement('button');btn.dataset.id=row.id;btn.setAttribute('aria-pressed',String(active?.id===row.id));const name=document.createElement('span');name.textContent=row.name;const place=document.createElement('small');place.textContent=attachNames[row.attach];btn.append(name,place);btn.onclick=()=>choose(row);node.append(btn);
   }
  }
  if(!rows.length){const text=document.createElement('p');text.className='native-hint';text.textContent='该风格尚未上架。';node.append(text)}
  return rows;
 }
 const initial=showList();
 $('native-style').onchange=()=>{
  const filterURL=new URL(location.href);const value=$('native-style').value;if(value)filterURL.searchParams.set('style',value);else filterURL.searchParams.delete('style');history.replaceState(null,'',filterURL);
  const rows=showList();
  if(!rows.length)clearSelection();
  else if(!rows.some(row=>row.id===active?.id))return choose(rows[0]);
 };
 let requested='';try{requested=decodeURIComponent(location.hash.slice(1))}catch{}
 const match=initial.find(r=>r.id===requested)||initial[0];
 if(match)await choose(match,Boolean(requestedStyle)&&match.id!==requested);else clearSelection()
}catch(e){showError(e)}
$('native-copy').onclick=async()=>{const row=active;if(!row)return;try{await navigator.clipboard.writeText(row.id);if(active!==row)return;$('native-copy').textContent='已复制';setTimeout(()=>{if(active===row)$('native-copy').textContent='复制编号'},1300)}catch{if(active===row)$('native-ref').textContent=row.id}};
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>viewer?.setView(b.dataset.view);
$('native-fit').onclick=()=>viewer?.reset();

$('native-variant').onchange=()=>{if(active)choose(active,false,+$('native-variant').value)};
