import {groups,staticImages} from './editor-fields.js';
const panel=document.getElementById('editor-panel'),target=document.getElementById('site-fields'),form=document.getElementById('site-editor-form'),status=document.getElementById('editor-status');let loaded=false,baseline={},saved={};
async function init(){status.textContent='Yükleniyor…';try{
const [source,res,media]=await Promise.all([fetch('/'),fetch('/api/settings'),fetch('/api/content?admin=1')]);if(!source.ok||!res.ok||!media.ok)throw Error();
const doc=new DOMParser().parseFromString(await source.text(),'text/html'),{settings}=await res.json(),{rows}=await media.json();
const images=rows.filter(r=>r.kind==='photo'&&!r.hidden);target.replaceChildren();baseline={};saved=settings;
for(const g of groups){const section=document.createElement('details');section.className='editor-group';const heading=document.createElement('summary');heading.textContent=g.title;section.append(heading);if(g===groups[0])section.open=true;
for(const f of g.fields){const el=doc.querySelector(f.selector);if(!el)continue;const label=document.createElement('label');label.textContent=f.label;let input;
if(f.type==='hide'){input=document.createElement('input');input.type='checkbox';input.checked=settings[f.key]??false}
else if(['image','background'].includes(f.type)){input=document.createElement('select');input.add(new Option('Mevcut fotoğrafı koru',''));for(const src of staticImages)input.add(new Option(src.split('/').pop(),src));for(const photo of images)input.add(new Option(photo.title,'/api/content?photo='+photo.id));input.value=settings[f.key]??(f.type==='image'?el.getAttribute('src'):'assets/images/galeri-3.jpeg');if(!input.value)input.value=''}
else {input=document.createElement(f.type==='long'?'textarea':'input');if(f.type==='long')input.rows=3;let val=el.textContent.trim();if(f.type==='number')val=el.dataset.target;if(f.type==='whatsapp')val=el.getAttribute('href').split('/').pop();if(f.type==='map')val=el.getAttribute('href');if(f.type==='headline')val=el.innerHTML.replace(/<br\s*\/?\s*>/gi,' ').replace(/<[^>]+>/g,'');input.value=settings[f.key]??val;input.maxLength=f.type==='long'?2000:500;}
input.name=f.key;baseline[f.key]=input.type==='checkbox'?input.checked:input.value;label.append(input);section.append(label)}
target.append(section)}loaded=true;status.textContent='Ana sayfa içerikleri hazır. Değişiklikler kaydettiğinizde yayınlanır.';
}catch{status.textContent='İçerikler yüklenemedi. Tekrar deneyin.'}}
document.getElementById('tab-editor').addEventListener('click',()=>{if(!loaded)init()});document.getElementById('editor-reload').onclick=init;
form.onsubmit=async e=>{e.preventDefault();const values={...saved};for(const el of form.querySelectorAll('[name]')){const value=el.type==='checkbox'?el.checked:el.value;if(value!==baseline[el.name]){if(value==='')delete values[el.name];else values[el.name]=value}}
status.textContent='Kaydediliyor…';try{const r=await fetch('/api/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({settings:values})});if(!r.ok)throw Error();saved=values;status.textContent='Değişiklikler yayınlandı. Ana sayfayı yenileyerek görebilirsiniz.'}catch{status.textContent='Kaydedilemedi. Alanları kontrol edip tekrar deneyin.'}};
