import {groups,fields,staticImages} from './editor-fields.js';
const panel=document.getElementById('editor-panel'),target=document.getElementById('site-fields'),form=document.getElementById('site-editor-form'),status=document.getElementById('editor-status');let loaded=false,baseline={},saved={},sourceDoc=null,activeField=null,originals=new Map();
async function init(){status.textContent='Yükleniyor…';try{
const [source,res,media]=await Promise.all([fetch('/'),fetch('/api/settings'),fetch('/api/content?admin=1')]);if(!source.ok||!res.ok||!media.ok)throw Error();
const doc=new DOMParser().parseFromString(await source.text(),'text/html'),{settings}=await res.json(),{rows}=await media.json();
const images=rows.filter(r=>r.kind==='photo'&&!r.hidden);target.replaceChildren();baseline={};saved=settings;sourceDoc=doc;activeField=null;
for(const g of groups){const section=document.createElement('details');section.className='editor-group';const heading=document.createElement('summary');heading.textContent=g.title;section.append(heading);if(g===groups[0])section.open=true;
for(const f of g.fields){const el=doc.querySelector(f.selector);if(!el)continue;const label=document.createElement('label');label.textContent=f.label;let input;
if(f.type==='hide'){input=document.createElement('input');input.type='checkbox';input.checked=settings[f.key]??false}
else if(['image','background'].includes(f.type)){input=document.createElement('select');input.add(new Option('Mevcut fotoğrafı koru',''));for(const src of staticImages)input.add(new Option(src.split('/').pop(),src));for(const photo of images)input.add(new Option(photo.title,'/api/content?photo='+photo.id));input.value=settings[f.key]??(f.type==='image'?el.getAttribute('src'):'assets/images/galeri-3.jpeg');if(!input.value)input.value=''}
else {input=document.createElement(f.type==='long'?'textarea':'input');if(f.type==='long')input.rows=3;let val=el.textContent.trim();if(f.type==='number')val=el.dataset.target;if(f.type==='whatsapp')val=el.getAttribute('href').split('/').pop();if(f.type==='map')val=el.getAttribute('href');if(f.type==='headline')val=el.innerHTML.replace(/<br\s*\/?\s*>/gi,' ').replace(/<[^>]+>/g,'');input.value=settings[f.key]??val;input.maxLength=f.type==='long'?2000:500;}
input.name=f.key;baseline[f.key]=input.type==='checkbox'?input.checked:input.value;label.append(input);section.append(label)}
target.append(section)}loaded=true;buildPreview();status.textContent='Ana sayfa içerikleri hazır. Değişiklikler kaydettiğinizde yayınlanır.';
}catch{status.textContent='İçerikler yüklenemedi. Tekrar deneyin.'}}
document.getElementById('tab-editor').addEventListener('click',()=>{if(!loaded)init()});document.getElementById('editor-reload').onclick=init;
form.onsubmit=async e=>{e.preventDefault();const values={...saved};for(const el of form.querySelectorAll('[name]')){const value=el.type==='checkbox'?el.checked:el.value;if(value!==baseline[el.name]){if(value==='')delete values[el.name];else values[el.name]=value}}
status.textContent='Kaydediliyor…';try{const r=await fetch('/api/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({settings:values})});if(!r.ok)throw Error();saved=values;for(const el of form.querySelectorAll('[name]'))baseline[el.name]=el.type==='checkbox'?el.checked:el.value;status.textContent='Değişiklikler yayınlandı. Ana sayfayı yenileyerek görebilirsiniz.'}catch{status.textContent='Kaydedilemedi. Alanları kontrol edip tekrar deneyin.'}};

const frame=document.getElementById('site-preview'),caption=document.getElementById('preview-caption');
function buildPreview(){
 const copy=sourceDoc.cloneNode(true);
 copy.querySelectorAll('script,iframe,object,embed,base,meta[http-equiv]').forEach(e=>e.remove());
 for(const el of copy.querySelectorAll('*'))for(const a of [...el.attributes])if(/^on/i.test(a.name))el.removeAttribute(a.name);
 const base=copy.createElement('base');base.href=location.origin+'/';copy.head.prepend(base);
 const style=copy.createElement('style');style.textContent='.intro,.lightbox,.cursor-glow{display:none!important}.reveal{opacity:1!important;transform:none!important}.preview-selected{outline:3px solid #ffd400!important;outline-offset:4px!important;scroll-margin-top:100px}html{scroll-behavior:auto!important}';copy.head.append(style);
 frame.onload=()=>{const d=frame.contentDocument;originals=new Map();for(const f of fields){const el=d.querySelector(f.selector);if(el)originals.set(f.key,{el,text:el.innerHTML,src:el.getAttribute('src'),background:el.style.backgroundImage,display:el.style.display,target:el.dataset.target});}
 d.addEventListener('click',e=>{e.preventDefault();const f=fields.find(f=>{const el=originals.get(f.key)?.el;return el&&(el===e.target||el.contains(e.target))});if(f){const input=form.elements.namedItem(f.key);if(input){input.closest('details').open=true;input.scrollIntoView({block:'nearest'});input.focus({preventScroll:true});}}},true);d.addEventListener('submit',e=>e.preventDefault(),true);refreshPreview(true);};
 frame.srcdoc='<!doctype html>'+copy.documentElement.outerHTML;
}
function refreshPreview(scroll=false){
 if(!originals.size)return;
 for(const f of fields){const orig=originals.get(f.key),input=form.elements.namedItem(f.key);if(!orig||!input)continue;const {el}=orig,v=input.type==='checkbox'?input.checked:input.value;const changed=v!==baseline[f.key],configured=Object.hasOwn(saved,f.key);if(f.type==='hide'){el.style.display=v?'none':orig.display;continue}
 if(f.type==='image'){if(v)el.src=v;else if(orig.src!==null)el.setAttribute('src',orig.src);continue}
 if(f.type==='background'){el.style.backgroundImage=v?'url('+JSON.stringify(v)+')':orig.background;continue}
 if(f.type==='number'){el.textContent=v+(el.dataset.suffix||'');continue}
 if(['map','whatsapp'].includes(f.type))continue;
 if(changed||configured)el.textContent=v;else if(el.innerHTML!==orig.text)el.innerHTML=orig.text;
 }
 frame.contentDocument.querySelectorAll('.preview-selected').forEach(el=>el.classList.remove('preview-selected'));
 const orig=originals.get(activeField);if(orig){const el=orig.el;const visible=el.getClientRects().length?el:el.parentElement;visible.classList.add('preview-selected');if(scroll)visible.scrollIntoView({block:'center',inline:'nearest'});}
}
form.addEventListener('focusin',e=>{if(!e.target.name)return;activeField=e.target.name;caption.textContent='Düzenlenen alan: '+(fields.find(f=>f.key===activeField)?.label||activeField);refreshPreview(true)});
form.addEventListener('input',()=>refreshPreview());form.addEventListener('change',()=>refreshPreview());
for(const [id,mobile] of [['preview-mobile',true],['preview-desktop',false]])document.getElementById(id).onclick=()=>{frame.classList.toggle('desktop-preview',!mobile);document.getElementById('preview-mobile').setAttribute('aria-pressed',String(mobile));document.getElementById('preview-desktop').setAttribute('aria-pressed',String(!mobile));refreshPreview(true)};
