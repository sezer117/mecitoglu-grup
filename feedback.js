import {locations as defaults} from './locations.js';
let locations=defaults;try{const r=await fetch('/api/management');if(r.ok)locations=(await r.json()).locations}catch{}
const form=document.querySelector('#feedback'), ratings=document.querySelector('#ratings'), message=form.elements.message, result=document.querySelector('#result');
const city=form.elements.city,branch=form.elements.branch;
const $=id=>document.getElementById(id),steps=[...document.querySelectorAll('.survey-step')];let step=1;
for(const name of Object.keys(locations).sort((a,b)=>a.localeCompare(b,'tr')))city.add(new Option(name,name));
function updateBranches(){branch.replaceChildren(new Option(city.value?'Hastane / işletme seçiniz':'Önce il seçiniz',''));branch.disabled=!city.value;for(const name of locations[city.value]??[])branch.add(new Option(name,name))}
city.addEventListener('change',updateBranches);
const params=new URLSearchParams(location.search);
const scoped=params.has('q');
let locked=null;
if(scoped){
  try{
    const response=await fetch('/api/management?code='+encodeURIComponent(params.get('q')));
    if(response.ok)locked=await response.json();
  }catch{}
}else if(params.has('city') || params.has('branch')){
  const name=params.get('city'), place=params.get('branch');
  if(Object.hasOwn(locations,name) && locations[name].includes(place))locked={city:name,branch:place};
}
if(scoped || params.has('city') || params.has('branch')){
  if(!locked){
    form.replaceChildren(Object.assign(document.createElement('p'),{textContent:'Bu işletmenin QR kodu doğrulanamadı. Lütfen tekrar okutun.'}));
    throw new Error('Invalid branch link');
  }
  city.replaceChildren(new Option(locked.city,locked.city,true,true));
  branch.replaceChildren(new Option(locked.branch,locked.branch,true,true));
  city.disabled=branch.disabled=true;
  const first=steps[0];
  first.querySelector('h2').textContent=locked.branch;
  first.querySelector('p.muted').textContent=locked.city+' · Görüşünüz bu işletmeye iletilecek.';
}else updateBranches();
const keys={quality:'Ürün kalitesi',cleanliness:'Temizlik ve hijyen',staff:'Personel ilgisi',speed:'Servis hızı',value:'Fiyat / performans',overall:'Genel memnuniyet'};
const labels=['Çok kötü','Kötü','Orta','İyi','Çok iyi'],faces=['☹','◔','●','☺','★'];
for(const [key,label] of Object.entries(keys)){const field=document.createElement('fieldset');field.className='rating-row';const legend=document.createElement('legend');legend.textContent=label;field.append(legend);for(let i=1;i<=5;i++){const l=document.createElement('label'),r=document.createElement('input');r.type='radio';r.name=key;r.value=i;r.required=true;r.setAttribute('aria-label',label+': '+i+' – '+labels[i-1]);const span=document.createElement('span'),small=document.createElement('small');span.textContent=faces[i-1]+' '+i;small.textContent=labels[i-1];span.append(small);l.append(r,span);field.append(l)}$('rating-fields').append(field)}
const isSurvey=()=>form.elements.kind.value==='survey';
function toggle(){const survey=isSurvey();ratings.hidden=!survey;ratings.querySelectorAll('input').forEach(x=>x.disabled=!survey);message.required=true;$('complaint-message').hidden=survey;$('final-title').textContent=survey?'Son olarak, sizi dinliyoruz.':'Şikâyet veya önerinizi yazın.'}
form.addEventListener('change',toggle);toggle();
function show(n){step=n;steps.forEach(el=>el.hidden=Number(el.dataset.step)!==n);const total=isSurvey()?3:2,display=!isSurvey()&&n===3?2:n;const percent=Math.round(display/total*100);$('step-label').textContent='ADIM '+display+' / '+total;$('step-percent').textContent='%'+percent;$('step-progress').style.width=percent+'%';$('back').hidden=n===1;$('next').hidden=n===3;$('send').hidden=n!==3;const place=[city.value,branch.value].filter(Boolean).join(' · ');$('selected-branch').textContent=place;$('final-branch').textContent=place;result.textContent='';if(n>1)steps[n-1].querySelector('h2').setAttribute('tabindex','-1'),steps[n-1].querySelector('h2').focus({preventScroll:true})}
function validateStep(){if(step===1&&(!city.value||!branch.value)){result.textContent='Lütfen il ve hastane / işletme seçiniz.';(!city.value?city:branch).focus();return false}if(step===2&&isSurvey()){for(const key of Object.keys(keys)){if(!form.elements[key].value){result.textContent='Lütfen her başlık için puan verin.';form.elements[key][0].focus();return false}}}if(step===3&&!message.value.trim()){result.textContent='Lütfen yorumunuzu yazın.';message.focus();return false}return true}
form.elements.kind.forEach(r=>r.addEventListener('change',()=>show(1)));
$('next').addEventListener('click',()=>{if(validateStep())show(step===1&&!isSurvey()?3:step+1)});$('back').addEventListener('click',()=>show(step===3&&!isSurvey()?1:step-1));
form.addEventListener('submit',async e=>{e.preventDefault();if(step!==3||!validateStep())return;const button=$('send');button.disabled=true;result.textContent='Gönderiliyor…';try{const data=Object.fromEntries(new FormData(form));if(locked)Object.assign(data,locked);const endpoint=scoped?'/api/feedback?q='+encodeURIComponent(params.get('q')):'/api/feedback';const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});if(response.status===429){result.textContent='Aynı değerlendirme kısa süre önce gönderildi.';return}if(!response.ok)throw new Error();form.hidden=true;$('thank-you').hidden=false;$('step-label').textContent='TAMAMLANDI';$('step-percent').textContent='%100';$('step-progress').style.width='100%'}catch{result.textContent='Gönderilemedi. Lütfen daha sonra tekrar deneyin.'}finally{button.disabled=false}});
$('restart').addEventListener('click',()=>{form.reset();if(!locked)updateBranches();toggle();form.hidden=false;$('thank-you').hidden=true;show(1)});show(1);
