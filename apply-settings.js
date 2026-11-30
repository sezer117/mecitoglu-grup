import {fields} from './editor-fields.js';
(async()=>{try{
const r=await fetch('/api/settings');if(!r.ok)return;
const {settings}=await r.json();
for(const f of fields){if(!Object.hasOwn(settings,f.key))continue;const v=settings[f.key],el=document.querySelector(f.selector);if(!el)continue;
if(f.type==='hide'){if(v){el.style.setProperty('display','none','important');if(el.id)document.querySelectorAll('a[href="#'+el.id+'"]').forEach(a=>a.style.setProperty('display','none','important'))}continue}
if(f.type==='image'){el.src=v;if(el.closest('.gallery-item'))el.closest('.gallery-item').dataset.image=v;continue}
if(f.type==='background'){el.style.backgroundImage='url("'+v+'")';continue}
if(f.type==='number'){el.dataset.target=v;el.textContent=v+(el.dataset.suffix||'');continue}
if(f.type==='phone'){document.querySelectorAll('a[href^="tel:"]').forEach(a=>a.href='tel:'+v.replace(/[^+0-9]/g,''))}
if(f.type==='email'){document.querySelectorAll('a[href^="mailto:"]').forEach(a=>a.href='mailto:'+v)}
if(f.type==='whatsapp'){document.querySelectorAll('a[href^="https://wa.me/"]').forEach(a=>a.href='https://wa.me/'+v);continue}
if(f.type==='map'){const old=el.getAttribute('href');document.querySelectorAll('a').forEach(a=>{if(a.getAttribute('href')===old)a.href=v});continue}
el.textContent=v;
}
}catch{}})();
