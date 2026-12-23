import {findProducts,initialCatalog,splitQuantity,units} from './product-catalog.js?v=4';
import {combineItems,eligibleGroups,collapseMergedRows,locationKey,similarPairs,mergeSourceRows,validateShipmentItems,sameShipmentItems} from './shipment-tools.js?v=3';
import {showTenderCenter,showTenderReminders,showDocumentArchive} from './tenders-panel.js?v=20261211-tender-status';
const $=id=>document.getElementById(id);
let data=null,busy=false,active='home',productView=null,edits={product:null,personnel:null,audits:null};
const say=t=>$('notice').textContent=t;
const el=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(cls)n.className=cls;return n};
const key=x=>JSON.stringify([x.city,x.branch]);
const loc=v=>{const [city,branch]=JSON.parse(v);return {city,branch}};
const statuses={pending:'Onay bekliyor',approved:'Onaylandı',dispatched:'Sevkiyatta',received:'Teslim alındı',rejected:'Reddedildi'};
const date=v=>new Date(v).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'});
const moduleNames={products:'Ürün ve sevkiyat',personnel:'Personel ve izin',audits:'Hijyen ve denetim',announcements:'Şirket duyuruları'};
const menuDefs=[['home','Ana sayfa'],['tenders','İhale ve evrak merkezi','tenders'],['documents','Belgelerimiz','tenders'],['product',moduleNames.products,'products'],['personnel',moduleNames.personnel,'personnel'],['audits',moduleNames.audits,'audits'],['announcements',moduleNames.announcements,'announcements'],['alerts','Müşteri yorumları','reports'],['reports','İşletme raporları','reports'],['activity','Sorumlu işlem takibi','owner'],['accounts','Kullanıcılar ve yetkiler','owner'],['guide','Kullanım rehberi']];
const allowed=m=>!m||(m==='owner'?data?.owner:m==='reports'?data?.canReports:m==='tenders'?data?.canTender:data?.modules?.includes(m));
const owns=r=>data.owner||r.created_by===data.username;
async function api(body,query=''){const r=await fetch('/api/operations'+query,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'}:{cache:'no-store'});const d=await r.json();if(!r.ok){const e=Error(d.error||'İşlem başarısız');e.status=r.status;throw e}return d}
const button=(t,fn,cls)=>{const b=el('button',t,cls);b.type='button';b.onclick=fn;return b};
function sidebar(open){$('sidebar').hidden=!open;$('shade').hidden=!open||!matchMedia('(max-width:760px)').matches;document.body.classList.toggle('menu-open',open);$('menuToggle').setAttribute('aria-expanded',String(open))}
$('menuToggle').onclick=()=>{if(data)sidebar($('sidebar').hidden)};
$('shade').onclick=()=>sidebar(false);
function showView(id){const def=menuDefs.find(x=>x[0]===id);if(!def||!allowed(def[2]))id='home';active=id;for(const s of document.querySelectorAll('.view'))s.hidden=s.id!==id;for(const b of $('menu').querySelectorAll('button'))b.setAttribute('aria-current',b.dataset.view===id?'page':'false');if(location.hash!=='#'+id)history.replaceState(null,'','#'+id);if(matchMedia('(max-width:760px)').matches)sidebar(false);window.scrollTo(0,0);if(id==='tenders')showTenderCenter(data.owner);if(id==='documents')showDocumentArchive(data.owner);if(id==='product')loadCatalog()}
function menu(){const n=$('menu');n.replaceChildren();for(const [id,label,mod] of menuDefs){if(!allowed(mod))continue;const b=button(label,()=>showView(id));b.dataset.view=id;b.setAttribute('aria-current',active===id?'page':'false');n.append(b)}if(data.owner||data.canReports){const a=el('a',data.owner?'Anket ve site yönetimi':'Anketler ve müşteri yorumları');a.href='/yonetim.html';n.append(a)}}
window.addEventListener('hashchange',()=>{if(data)showView(location.hash.slice(1))});
$('logout').onclick=async()=>{try{await fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'logout'})});location.replace('/yonetim.html')}catch{say('Çıkış yapılamadı.')}};
async function send(body,done,feedback){
  if(busy)return;
  busy=true;
  if(feedback)feedback.textContent='Kaydediliyor…';
  try{
    await api(body);
    done?.();
    await refresh();
    say('İşlem kaydedildi.');
  }catch(e){
    say(e.message);
    if(feedback)feedback.textContent=e.message;
  }finally{busy=false}
}
function list(target,rows,draw){const n=$(target);n.replaceChildren();if(!rows.length)n.append(el('p','Henüz kayıt yok.','muted'));for(const r of rows){const a=el('article');draw(a,r);n.append(a)}}
function metadata(a,r){a.append(el('p',(r.global?'Tüm işletmeler':r.city+' / '+r.branch)+' · '+date(r.created_at)+' · '+r.created_by,'muted'))}
function simple(a,r){a.append(el('h3',r.title));metadata(a,r);if(r.note)a.append(el('p',r.note));if(r.updated_by)a.append(el('p','Son düzenleme: '+r.updated_by,'muted'))}
function editProduct(r){const f=$('productForm');edits.product=r.id;f.elements.location.value=key(r);f.elements.location.disabled=true;$('items').replaceChildren();for(const i of r.items)addItem(i);$('productHeading').textContent='Ürün talebini düzenle';$('productForm').querySelector('[type=submit]').textContent='Değişiklikleri Kaydet';$('cancelProduct').hidden=false;showView('product');setProductView('new');f.scrollIntoView({behavior:'smooth'})}
function resetProduct(){edits.product=null;$('productForm').elements.location.disabled=false;$('items').replaceChildren();addItem();$('productHeading').textContent='Yeni ürün talebi';$('productForm').querySelector('[type=submit]').textContent='Talebi Gönder';$('cancelProduct').hidden=true}
function printList(rows,title){
if(!rows.length){say('Yazdırılacak kayıt bulunmuyor.');return}
const sheet=$('printSheet');sheet.replaceChildren();const head=el('div',undefined,'print-header');const img=el('img');img.src='/assets/images/logo.jpeg';img.alt='';const brand=el('div');brand.append(el('strong','MECİTOĞLU GRUP CATERING'),el('h1',title),el('p','Çıktı tarihi: '+date(new Date().toISOString())));head.append(img,brand);sheet.append(head);
const sorted=[...rows].sort((a,b)=>(a.city+' / '+a.branch).localeCompare(b.city+' / '+b.branch,'tr')||b.created_at.localeCompare(a.created_at));
for(const r of sorted){const section=el('section',undefined,'print-request');if(r.combined)section.classList.add('compact-shipment');section.append(el('h2',r.city+' / '+r.branch),el('p',(r.combined?'Sevkiyat no: ':'Talep no: ')+r.id+' | Tarih: '+date(r.created_at)),el('p',(r.combined?'Birleştiren: ':'Talep eden: ')+r.created_by+' | Durum: '+(statuses[r.status]||r.status)));if(r.combined)section.append(el('p','Birleştirilen '+r.sourceIds.length+' talep: '+r.sourceIds.map(id=>id.slice(0,8)).join(', ')));if(r.updated_by)section.append(el('p','Son işlem: '+r.updated_by+' · '+date(r.updated_at)));const table=el('table'),thead=el('thead'),tr=el('tr');for(const t of ['Sıra','Ürün adı','Miktar / birim','Hazırlanan / teslim'])tr.append(el('th',t));thead.append(tr);table.append(thead);const body=el('tbody');(r.items||[]).forEach((item,i)=>{const row=el('tr');for(const v of [String(i+1),item.name,item.quantity,''])row.append(el('td',v));body.append(row)});table.append(body);section.append(table);const sig=el('div',undefined,'print-sign');for(const t of ['Talep eden','Hazırlayan / onaylayan','Teslim alan'])sig.append(el('span',t+' / İmza'));section.append(sig);sheet.append(section)}
const prev=document.title;document.title='Mecitoglu-'+title+'-'+(data?.today||'');const restore=()=>{document.title=prev;sheet.replaceChildren()};window.addEventListener('afterprint',restore,{once:true});window.print()
}
const productFilter=rows=>rows.filter(r=>$('productLocation').value==='all'||key(r)===$('productLocation').value);
const managesProducts=()=>data.canApprove||data.canDispatch;
const requestRows=()=>productFilter(data.products)
  .filter(r=>managesProducts()||!data.canRequest||$('productScope').value==='all'||r.created_by===data.username)
  .sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending'));
const shippingRows=()=>productFilter([
  ...data.products.filter(r=>['approved','dispatched','received'].includes(r.status)&&!r.shipment_id),
  ...(data.shipments||[]).map(s=>({...s,combined:true}))
]).sort((a,b)=>Number(b.status==='approved')-Number(a.status==='approved')||b.created_at.localeCompare(a.created_at));
const mergeCandidates=(includePending=false)=>eligibleGroups(productFilter(data.products),{includePending:includePending&&data.canApprove,includePrepared:true});
function askMerge(rows){
  if(document.querySelector('.merge-dialog[open]'))return;
  const pending=rows.filter(r=>r.status==='pending');
  if(pending.length&&!data.canApprove)return say('Onay bekleyen talepleri birleştirmek için önce ürün onayı gerekli.');
  if(rows.length>50||rows.reduce((n,r)=>n+r.items.length,0)>1500){say('Bu şubede çok fazla talep var. Birleştirme için en fazla 50 talep ve 1500 ürün satırı seçilebilir.');return}
  const dialog=el('dialog',undefined,'merge-dialog');
  const title=el('h2',rows[0].branch+' · Sevkiyat birleştirme');
  dialog.setAttribute('aria-label',title.textContent);
  dialog.append(title,el('p',rows.length+' talep bulundu. Eski talepler saklanır ve tek sevkiyat formu hazırlanır.'));
  if(pending.length)dialog.append(el('p',pending.length+' talep onay bekliyor. Aşağıdaki işlemi onaylarsanız bunlar da onaylanacak; sevkiyata çıkmış sayılmayacak.','merge-warning'));
  const chosen=el('div',undefined,'merge-sources');
  for(const r of rows) chosen.append(el('p',date(r.created_at)+' · '+r.created_by+' · '+r.items.length+' satır · '+(statuses[r.status]||r.status),'muted'));
  dialog.append(chosen);
  const prepared=(data.shipments||[]).filter(s=>rows.some(r=>r.shipment_id===s.id));
  const sources=mergeSourceRows(rows,prepared);
  if(prepared.length)dialog.append(el('p','Hazırlanmış listelerdeki önceki düzenlemeler korunarak yeni talepler eklenir.','muted'));
  const pairs=similarPairs(sources),selected=new Map();
  const aliases=()=>[...selected.values()].map(({from,to})=>({from,to}));
  let baseline=[],draft=[],aliasError='';
  const review=el('div',undefined,'merge-review');
  if(pairs.length){
    review.append(el('h3','Benzer ürünleri kontrol edin'),el('p','Aynı ürünü işaretle. Marka, boyut veya çeşit farklıysa ayrı bırak.','muted'));
    for(const pair of pairs.slice(0,50)){
      const label=el('label'),check=el('input');check.type='checkbox';
      check.dataset.from=pair.from;
      check.onchange=()=>{
        if(isDirty()&&!confirm('Benzer ürün seçimini değiştirmek mevcut satır düzenlemelerini sıfırlayacak. Devam edilsin mi?')){
          check.checked=selected.get(pair.from)?.check===check;return;
        }
        if(check.checked)selected.set(pair.from,{from:pair.from,to:pair.to,check});
        else if(selected.get(pair.from)?.check===check)selected.delete(pair.from);
        for(const c of review.querySelectorAll('input'))if(c!==check&&selected.get(c.dataset.from)?.check!==c&&c.dataset.from===pair.from)c.checked=false;
        resetDraft();
      };
      label.append(check,document.createTextNode(' '+pair.fromName+' = '+pair.toName));review.append(label);
    }
    dialog.append(review);
  }
  const preview=el('div',undefined,'merge-preview'),feedback=el('p',undefined,'muted');
  feedback.setAttribute('role','status');
  const bar=el('div',undefined,'toolbar');
  const cancel=button('Vazgeç',()=>{
    if(!isDirty()||confirm('Kaydedilmemiş düzenlemeler silinsin mi?'))dialog.close();
  },'secondary');
  const approve=button(pending.length?'Bekleyenleri onayla ve birleştir':'Düzenlenen listeyi kaydet ve birleştir',async()=>{
    if(busy||aliasError)return;
    let editedItems;
    try{editedItems=validateShipmentItems(draftItems())}catch(e){feedback.textContent=e.message;return}
    const changed=isDirty();
    const expectedDraft=baseline.map(i=>({...i}));
    const chosenAliases=aliases();
    busy=true;
    dialog.querySelectorAll('button,input,select').forEach(c=>c.disabled=true);
    feedback.textContent='Kaydediliyor…';
    let approvedCount=0,saved=false;
    try{
      for(const r of pending){
        await api({action:'transition',id:r.id,status:'approved'});approvedCount++;
      }
      await api({action:'shipment-merge',...loc(key(rows[0])),ids:rows.map(r=>r.id),aliases:chosenAliases,expectedDraft,...(changed?{editedItems}:{})});
      saved=true;
      dialog.close();
      await refresh();setProductView('shipping');say('Son liste kaydedildi ve talepler birleştirildi.');
      Promise.resolve(catalogLoad).then(()=>loadCatalog(true));
    }catch(e){
      if(saved)say('Liste kaydedildi; ancak ekran yenilenemedi. Sayfayı yeniden yükleyin.');
      else{feedback.textContent=(approvedCount?approvedCount+' bekleyen talep onaylandı; birleştirme tamamlanmadı. ':'')+e.message;try{await refresh()}catch{}}
    }finally{
      busy=false;
      if(dialog.open){dialog.querySelectorAll('button,input,select').forEach(c=>c.disabled=false);updateStatus(false)}
    }
  });
  const titleRow=el('div',undefined,'merge-editor-title');
  const editorHeading=el('h3','Sevkiyat listesini düzenle');
  const counter=el('span',undefined,'merge-counter');
  titleRow.append(editorHeading,counter);
  const editor=el('div',undefined,'merge-editor');
  const actions=el('div',undefined,'toolbar merge-editor-actions');
  const add=button('+ Ürün ekle',()=>{
    if(draft.length>=1500){feedback.textContent='En fazla 1500 satır eklenebilir.';return}
    draft.push({name:'',amount:'',unit:'Adet',original:''});renderEditor();
    editor.querySelectorAll('.merge-name')[draft.length-1]?.focus();
  },'secondary');
  const restore=button('İlk toplama dön',()=>{
    if(!isDirty()||confirm('Elle yaptığınız değişiklikler sıfırlansın mı?'))resetDraft();
  },'secondary');
  actions.append(add,restore);
  const datalist=el('datalist');datalist.id='merge-catalog-options';
  const refreshOptions=()=>{datalist.replaceChildren(...catalog.slice(0,2000).map(p=>{const o=el('option');o.value=p.name;return o}))};
  refreshOptions();loadCatalog().then(refreshOptions);
  preview.append(titleRow,el('p','Ürün adını, miktarını ve birimini değiştir; gerekirse satır ekle veya kaldır. Orijinal taleplere dokunulmaz.','muted'),editor,actions,datalist);
  function draftItems(){return draft.map(i=>({name:i.name.trim(),quantity:i.amount.trim()?[i.amount.trim(),i.unit].filter(Boolean).join(' '):''}))}
  function isDirty(){return !sameShipmentItems(baseline,draftItems())}
  function updateStatus(clear=true){
    counter.textContent=baseline.length+' ilk satır · '+draft.length+' son satır';
    restore.disabled=busy||!isDirty();add.disabled=busy||draft.length>=1500||!!aliasError;
    try{
      if(aliasError)throw Error(aliasError);
      validateShipmentItems(draftItems());
      approve.disabled=busy;
      if(clear)feedback.textContent=isDirty()?'Düzenlemeler henüz kaydedilmedi.':'Liste kayda hazır.';
    }catch(e){approve.disabled=true;if(clear)feedback.textContent=e.message}
  }
  function renderEditor(){
    editor.replaceChildren();
    const headers=el('div',undefined,'merge-edit-head');
    for(const t of ['Ürün adı','Miktar','Birim',''])headers.append(el('span',t));
    editor.append(headers);
    for(const [index,i] of draft.entries()){
      const row=el('div',undefined,'merge-edit-row');
      const name=el('input');name.className='merge-name';name.value=i.name;name.maxLength=150;name.placeholder='Ürün adı';name.setAttribute('aria-label','Ürün adı '+(index+1));name.setAttribute('list',datalist.id);name.autocomplete='off';
      const amount=el('input');amount.value=i.amount;amount.maxLength=60;amount.inputMode='decimal';amount.placeholder='Miktar';amount.setAttribute('aria-label','Miktar '+(index+1));
      const unit=el('select');unit.setAttribute('aria-label','Birim '+(index+1));unit.replaceChildren(...units.map(u=>new Option(u,u)),new Option('Özel / birimsiz',''));unit.value=i.unit;
      const detail=el('small',i.original?'İlk miktar: '+i.original:'Yeni satır','merge-original');
      const nameCell=el('div',undefined,'merge-name-cell');nameCell.append(name,detail);
      name.oninput=()=>{i.name=name.value;updateStatus()};
      amount.oninput=()=>{i.amount=amount.value;updateStatus()};
      unit.onchange=()=>{i.unit=unit.value;updateStatus()};
      const remove=button('Kaldır',()=>{draft.splice(index,1);renderEditor()},'secondary remove-merge-row');remove.setAttribute('aria-label',(i.name||'Ürün '+(index+1))+' satırını kaldır');
      row.append(nameCell,amount,unit,remove);editor.append(row);
    }
    if(!draft.length)editor.append(el('p','Liste boş. Devam etmek için ürün ekleyin.','muted'));
    updateStatus();
  }
  function resetDraft(){
    try{
      aliasError='';
      baseline=combineItems(sources,aliases());
      draft=baseline.map(i=>{const [amount,unit]=splitQuantity(i.quantity);return {name:i.name,amount,unit,original:i.quantity}});
      renderEditor();
    }catch(e){aliasError=e.message;baseline=[];draft=[];renderEditor()}
  }
  bar.append(cancel,approve);dialog.append(preview,feedback,bar);document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.addEventListener('cancel',e=>{if(busy||(isDirty()&&!confirm('Kaydedilmemiş düzenlemeler silinsin mi?')))e.preventDefault()});
  resetDraft();dialog.showModal();

}
function dispatchPrompt(r){
  const group=mergeCandidates(true).find(rows=>rows.some(row=>row.id===r.id||row.shipment_id===r.id));
  if(group&&confirm(r.branch+' için '+group.length+' aynı şubeye ait açık talep var. Birleştirme önizlemesini açalım mı?')){askMerge(group);return false}
  return true;
}
$('printProducts').onclick=()=>{
  if(productView==='shipping'){
    const candidates=mergeCandidates(true);
    if(data.canDispatch&&candidates.length&&confirm(candidates.length+' şubede birleştirilebilecek talepler var. Önce birleştirmeyi incelemek ister misiniz?'))return askMerge(candidates[0]);
    printList(shippingRows(),'Sevkiyat ve teslimat listesi');
  }else {
    const candidates=mergeCandidates(true);
    if(data.canDispatch&&candidates.length&&confirm(candidates.length+' şubede birleştirilebilecek talepler var. Önce birleştirmeyi incelemek ister misiniz?'))return askMerge(candidates[0]);
    printList(collapseMergedRows(requestRows(),data.shipments),'Ürün talep listesi');
  }
};
$('productLocation').onchange=()=>{if(data)renderProductLists()};
$('productScope').onchange=()=>{if(data)renderProductLists()};
function renderProductLists(){
  const open=new Set([...$('products').querySelectorAll('details[open]')].map(detail=>detail.dataset.request));
  list('products',requestRows(),(article,request)=>{
    const details=el('details',undefined,'product-history-card');
    details.dataset.request=request.id;
    details.open=open.has(request.id)||(managesProducts()&&request.status==='pending');
    const heading=el('summary');
    heading.append(el('strong',request.branch),el('span',statuses[request.status],'status '+request.status),
      el('small',date(request.created_at)+' · '+request.items.length+' ürün kalemi'));
    details.append(heading);
    productRow(details,request,false);
    article.append(details);
  });
  for(const target of ['mergeSuggestions','requestMergeSuggestions']){
    const suggestions=$(target);if(!suggestions)continue;suggestions.replaceChildren();
    if(data.canDispatch){
      const groups=mergeCandidates(true);
      for(const rows of groups){
        const box=el('article',undefined,'merge-suggestion');
        const pending=rows.filter(r=>r.status==='pending').length;
        box.append(el('h3',rows[0].city+' / '+rows[0].branch),el('p',rows.length+' açık talep'+(pending?' · '+pending+' onay bekliyor':'')+'. Tek sevkiyat formu hazırlayın.'));
        box.append(button(pending?'İncele, onayla ve birleştir':'Birleştirmeyi incele',()=>askMerge(rows)));
        suggestions.append(box);
      }
      if(!groups.length&&target==='mergeSuggestions')suggestions.append(el('p','Birleştirilebilecek en az iki açık talep bulunamadı. Sevkiyata çıkmış veya teslim edilmiş listeler dahil edilmez.','muted'));
    }
  }
  list('shipping',shippingRows(),(article,r)=>productRow(article,r));
}
function productRow(a,r,showStatus=true){
  if(showStatus)a.append(el('span',statuses[r.status]||r.status,'status '+r.status));
  metadata(a,r);
  if(r.combined){
    a.append(el('p',r.sourceIds.length+' talep birleştirildi · Orijinal talepler geçmişte saklanır.','muted'));
    if(r.requestedItems){
      a.append(el('p','Liste birleştirilirken '+r.edited_by+' tarafından düzenlendi.','status approved'));
      const original=el('details',undefined,'merge-original-details'),summary=el('summary','Düzenleme öncesi toplamları göster'),lines=el('ul');
      for(const i of r.requestedItems)lines.append(el('li',i.name+' — '+i.quantity));
      original.append(summary,lines);a.append(original);
    }else if((r.previousShipments||[]).some(s=>s.requestedItems))a.append(el('p','Önceki sevkiyat düzenlemeleri korundu.','muted'));
  }
  if(r.shipment_id)a.append(el('p','Birleşik sevkiyata bağlı ('+r.shipment_count+' talep).','muted'));
  const items=el('ul');
  for(const item of r.items)items.append(el('li',item.name+' — '+item.quantity));
  a.append(items);
  if(r.updated_by)a.append(el('p','Son işlem: '+r.updated_by+' · '+date(r.updated_at),'muted'));
  const bar=el('div',undefined,'toolbar');
  const feedback=el('div');
  feedback.setAttribute('role','status');
  const transition=(status,label,message,cls)=>bar.append(button(label,async()=>{
    if(busy)return;
    if(status==='dispatched'&&!dispatchPrompt(r))return;
    if(!confirm(r.city+' / '+r.branch+' — '+message))return;
    const controls=[...bar.querySelectorAll('button')];
    controls.forEach(control=>{control.disabled=true});
    try{await send(r.combined?{action:'shipment-transition',...loc(key(r)),id:r.id,status}:{action:'transition',id:r.id,status},undefined,feedback)}
    finally{controls.forEach(control=>{control.disabled=false})}
  },cls));
  if(r.status==='pending'){
    if(data.canApprove){
      transition('approved','Talebi onayla','Bu ürün talebi onaylansın mı?');
      transition('rejected','Reddet','Bu ürün talebi reddedilsin mi?','secondary');
    }
    if(data.canRequest&&owns(r))bar.append(button('Düzenle / ürün ekle',()=>editProduct(r),'secondary'));
  }
  if(!r.shipment_id&&r.status==='approved'&&data.canDispatch)transition('dispatched','Sevkiyata çıkar','Ürünler sevkiyata çıkarıldı olarak kaydedilsin mi?');
  if(!r.shipment_id&&r.status==='dispatched'&&data.canRequest)transition('received','Teslim alındı','Teslimat tamamlandı olarak kaydedilsin mi?');
  if(r.shipment_id)bar.append(button('Birleşik sevkiyatı aç',()=>setProductView('shipping'),'secondary'));
  else bar.append(button('Yazdır / PDF',()=>{
    if(r.status==='approved'&&data.canDispatch&&!dispatchPrompt(r))return;
    printList([r],r.combined?'Birleşik sevkiyat formu':'Ürün talep ve sevkiyat formu');
  },'secondary'));
  a.append(bar,feedback);
}
function editRecord(kind,r){const f=$(kind+'Form');edits[kind]=r.id;f.elements.location.value=key(r);f.elements.location.disabled=true;f.elements.category.value=r.category||f.elements.category.options[0].value;f.elements.note.value=r.note||'';if(kind==='personnel'){f.elements.name.value=r.name||r.title;f.elements.start.value=r.start||data.today;f.elements.end.value=r.end||data.today;$('cancelPersonnel').hidden=false}else{f.elements.date.value=r.date||data.today;f.elements.result.value=r.result||'';f.elements.photo.required=!r.hasPhoto;f.elements.photo.value='';$('cancelAudit').hidden=false}f.scrollIntoView({behavior:'smooth'})}
function resetRecord(kind){const f=$(kind+'Form');edits[kind]=null;f.reset();f.elements.location.disabled=false;if(kind==='personnel'){f.elements.start.value=data.today;f.elements.end.value=data.today;$('cancelPersonnel').hidden=true}else{f.elements.date.value=data.today;f.elements.photo.required=true;$('cancelAudit').hidden=true}}
const displayName=r=>r.displayName||String(r.username||'').replace(/[._-]+/g,' ').split(' ').filter(Boolean).map(s=>s[0].toLocaleUpperCase('tr-TR')+s.slice(1)).join(' ');
const captions={quality:'Ürün kalitesi',cleanliness:'Temizlik ve hijyen',staff:'Personel ilgisi',speed:'Servis hızı',value:'Fiyat / performans',overall:'Genel memnuniyet'};
function stat(label,value){const a=el('article');a.append(el('strong',String(value)),el('span',label));return a}
function activityList(){
if(!data.owner)return;
const threshold=Number($('inactiveDays').value)||3,now=Date.now(),rows=(data.activity||[]).map(r=>({...r,days:r.last?Math.max(0,Math.floor((now-Date.parse(r.last.at))/86400000)):null})).sort((a,b)=>(b.days??Infinity)-(a.days??Infinity));
list('activityRows',rows,(a,r)=>{const flagged=r.days===null||r.days>=threshold;a.classList.toggle('inactive',flagged);a.append(el('h3',displayName(r)),el('p',(r.allBranches?'Tüm işletmeler':(r.scopes?.length?r.scopes:[r]).map(x=>x.city+' / '+x.branch).join(' · ')),'muted'));a.append(el('span',r.days===null?'Henüz kayıtlı işlem yok':r.days===0?'Bugün / son 24 saatte işlem yaptı':r.days+' gündür işlem yok',flagged?'status inactive-tag':'status active-tag'));if(r.last)a.append(el('p',r.last.action+' · '+date(r.last.at)+' · '+[r.last.city,r.last.branch].filter(Boolean).join(' / ')))});
}
function branchReport(){
if(!data.canReports)return;const selected=$('reportLocation').value,period=$('reportPeriod').value;const since=period==='all'?null:Date.now()-Number(period)*86400000;
const inPeriod=r=>since===null||Date.parse(r.created_at)>=since||Date.parse(r.updated_at)>=since;
const filter=rs=>rs.filter(r=>(selected==='all'||key(r)===selected)&&inPeriod(r));
const p=filter(data.products);$('printReportProducts').onclick=()=>printList(collapseMergedRows(p,data.shipments),'İşletme ürün raporu');$('printReportProducts').disabled=!p.length;const s=filter(data.personnel),a=filter(data.audits),f=filter(data.feedbackScores||[]);
const summary=$('reportSummary');summary.replaceChildren();const grid=el('div',undefined,'stat-grid');grid.append(stat('Ürün talebi',p.length),stat('Personel işlemi',s.length),stat('Yapılan denetim',a.length),stat('Müşteri değerlendirmesi',f.length));summary.append(grid);
const details=$('reportDetails');details.replaceChildren();const ratings=el('article');ratings.append(el('h2','Müşteri memnuniyet puanları'));if(!f.length)ratings.append(el('p','Bu dönemde puanlı değerlendirme yok.','muted'));else{const scores=el('div',undefined,'score-grid');for(const [k,label] of Object.entries(captions)){const vals=f.map(r=>Number(r.ratings?.[k])).filter(v=>v>=1&&v<=5);const avg=vals.length?vals.reduce((x,y)=>x+y,0)/vals.length:null;const tile=el('div',undefined,'score');tile.append(el('span',label),el('strong',avg===null?'—':avg.toFixed(2).replace('.',',')+' / 5'));const bar=el('div',undefined,'score-track');const fill=el('i');fill.style.width=(avg===null?0:avg*20)+'%';bar.append(fill);tile.append(bar);scores.append(tile)}ratings.append(scores)}ratings.append(button('Müşteri yorumlarını aç',()=>{ $('commentLocation').value=selected;renderComments();showView('alerts')},'secondary'));details.append(ratings);
function group(title,rows,draw){const box=el('div',undefined,'report-group');box.append(el('h2',title));if(!rows.length)box.append(el('p','Bu dönemde kayıt bulunmuyor.','muted'));for(const row of rows){const card=el('article');draw(card,row);box.append(card)}details.append(box)}
group('Hijyen ve denetim kayıtları',a,(card,r)=>{simple(card,r);card.append(el('p',(r.date||'')+' · '+(r.result==='Uygun'?'Yapıldı / uygun':r.result||'Sonuç girilmemiş')));if(r.hasPhoto){const link=el('a','Denetim fotoğrafını aç');link.href='/api/operations?photo='+encodeURIComponent(r.id);link.target='_blank';link.rel='noopener';card.append(link)}});
group('Personel ve izin işlemleri',s,(card,r)=>{simple(card,r);if(r.start)card.append(el('p',r.start+' — '+r.end))});
group('Ürün ve sevkiyat kayıtları',p,(card,r)=>{card.append(el('h3',statuses[r.status]||r.status));metadata(card,r);for(const i of r.items||[])card.append(el('p',i.name+' — '+i.quantity));if(r.updated_by)card.append(el('p','Son işlem: '+r.updated_by+' · '+date(r.updated_at),'muted'));for(const e of r.history||[])card.append(el('p',(statuses[e.status]||e.status)+' · '+e.by+' · '+date(e.at),'muted'))});
}
function home(){const n=$('quickActions');n.replaceChildren();for(const [id,label,mod] of menuDefs){if(id==='home'||!allowed(mod)||['accounts','alerts'].includes(id))continue;const b=button('',()=>showView(id),'quick-card');const icons={product:'▤',personnel:'♙',audits:'✓',announcements:'◈',reports:'▥',activity:'◷'};b.append(el('span',icons[id]||'›','quick-icon'),el('span',label,'quick-label'),el('span','→','quick-arrow'));n.append(b)}$('tasks').replaceChildren();if(data.canTender){const box=el('article');$('tasks').append(box);showTenderReminders(box,()=>showView('tenders'))}if(data.owner){const count=(data.activity||[]).filter(r=>!r.last||Date.now()-Date.parse(r.last.at)>=3*86400000).length;const box=el('article');box.append(el('h2','Sorumlu işlem takibi'),el('p',count+' sorumlunun son 3 günde kayıtlı işlemi yok.'),button('İşlem raporunu aç',()=>showView('activity')));$('tasks').append(box)}}
$('reportLocation').onchange=branchReport;$('reportPeriod').onchange=branchReport;$('inactiveDays').onchange=activityList;
function renderComments(){if(!data?.canReports){$('alertRows').replaceChildren();return}const branch=$('commentLocation').value,kind=$('commentKind').value;const rows=(data.feedbackComments||[]).filter(r=>(branch==='all'||key(r)===branch)&&(kind==='all'||kind==='low'&&Number(r.ratings?.overall)>=1&&Number(r.ratings?.overall)<=2||r.kind===kind));list('alertRows',rows,(a,r)=>{a.append(el('h3',r.kind==='complaint'?'Şikâyet / öneri':'Müşteri değerlendirmesi'),el('p',r.city+' / '+r.branch+' · '+date(r.created_at),'muted'));if(r.message)a.append(el('p',r.message));for(const [k,label] of Object.entries(captions)){const v=Number(r.ratings?.[k]);if(v>=1&&v<=5)a.append(el('p',label+': '+v+' / 5','muted'))}})}
$('commentLocation').onchange=renderComments;$('commentKind').onchange=renderComments;
const deputyPresets=[['mustafa.tekin','Mustafa Tekin'],['orhan.turgutalp','Orhan Turgutalp'],['ayhan.turgutalp','Ayhan Turgutalp']];
function accountType(){const d=$('accountType').value==='deputy';$('branchPermissions').hidden=d;$('deputyHint').hidden=!d;$('deputyPresets').hidden=!d}
$('accountType').onchange=accountType;$('deputyPreset').onchange=()=>{const p=deputyPresets.find(x=>x[0]===$('deputyPreset').value);if(!p)return;const f=$('accountForm');f.elements.username.value=p[0];f.elements.displayName.value=p[1];f.elements.password.value=''};
function render(){renderProductLists();list('personnelRows',data.personnel,(a,r)=>{simple(a,r);if(r.start)a.append(el('p',r.start+' — '+r.end));if(data.canPersonnel&&owns(r))a.append(button('Düzenle',()=>editRecord('personnel',r),'secondary'))});list('auditsRows',data.audits,(a,r)=>{simple(a,r);if(r.date)a.append(el('p',r.date+' · '+r.result));if(r.hasPhoto){const link=el('a');link.href='/api/operations?photo='+encodeURIComponent(r.id);link.target='_blank';link.rel='noopener';const img=el('img');img.className='thumb';img.alt='Denetim fotoğrafı';img.loading='lazy';img.src=link.href;link.append(img);a.append(link)}if(data.canAudits&&owns(r))a.append(button('Düzenle',()=>editRecord('audits',r),'secondary'))});list('announcementsRows',data.announcements,simple);renderComments();home();branchReport();activityList();const ov=$('overview');ov.replaceChildren();const grid=el('div',undefined,'stat-grid');for(const [module,t,num] of [['products','Onay bekleyen ürün',data.products.filter(r=>r.status==='pending').length],['products','Sevkiyatta',data.products.filter(r=>r.status==='dispatched').length],['announcements','Duyuru',data.announcements.length],['owner','Aktif işletme',data.locations.length],['owner','Aktif sorumlu',data.accounts.filter(a=>a.enabled).length],['reports','Açık müşteri bildirimi',data.alerts.filter(r=>r.status!=='resolved').length]]){if(allowed(module)){const a=el('article');a.append(el('strong',String(num)),el('span',t));grid.append(a)}}ov.append(grid);if(data.owner){const activeAccounts=data.accounts.filter(r=>r.enabled),archived=data.accounts.filter(r=>!r.enabled);$('archivedCount').textContent=String(archived.length);list('archivedRows',archived,(a,r)=>{a.append(el('strong',displayName(r)+' · '+r.username),el('p','Giriş kapatıldı','muted'))});list('accountRows',activeAccounts,(a,r)=>{a.append(el('strong',displayName(r)+' · '+r.username+' · '+(r.deputy?'Yönetici yardımcısı · ':'')+(r.enabled?'Aktif':'Kapalı')));a.append(el('p',(r.allBranches?'Tüm işletmeler':(r.scopes?.length?r.scopes:[r]).map(x=>x.city+' / '+x.branch).join('; '))));a.append(el('p','Menüler: '+(r.modules||((r.requestProducts||r.approveProducts)?['products']:[])).map(m=>moduleNames[m]||m).join(', '),'muted'));if(r.tenderEligible){const l=el('label'),c=el('input');c.type='checkbox';c.checked=!!r.tenderAccess;c.onchange=async()=>{if(busy){c.checked=!c.checked;return}busy=true;c.disabled=true;try{await api({action:'account-tender-access',username:r.username,enabled:c.checked});await refresh();say('İhale ve evrak yetkisi güncellendi.')}catch(e){c.checked=!c.checked;say(e.message)}finally{busy=false;c.disabled=false}};l.append(c,document.createTextNode(' İhale ve evrak merkezine erişebilir'));a.append(l)}if(r.enabled)a.append(button('Yetkileri düzenle',()=>{const f=$('accountForm');f.elements.accountType.value=r.deputy?'deputy':'branch';$('deputyPreset').value='';accountType();f.elements.username.value=r.username;f.elements.displayName.value=r.displayName||'';f.elements.password.value='';for(const k of ['allBranches','requestProducts','approveProducts','editPersonnel','editAudits'])f.elements[k].checked=!!r[k];const keys=(r.scopes?.length?r.scopes:[r]).map(key);for(const c of $('scopes').querySelectorAll('input'))c.checked=keys.includes(c.value);for(const c of f.querySelectorAll('[name=modules]'))c.checked=(r.modules||[]).includes(c.value);scope();f.scrollIntoView()},'secondary'));a.append(button('Hesabı kaldır',()=>{if(confirm(displayName(r)+' hesabının giriş yetkisi kapatılsın mı? Geçmiş işlemler silinmez.'))send({action:'account-disable',username:r.username})},'danger-button'))})}}
const productTabs={new:'newProductTab',requests:'productTab',shipping:'shippingTab',catalog:'catalogTab'};
function setProductView(view){
  productView=view;
  for(const [name,id] of Object.entries(productTabs)){
    const tab=$(id);
    tab.classList.toggle('secondary',name!==view);
    tab.setAttribute('aria-pressed',String(name===view));
    $(tab.getAttribute('aria-controls')).hidden=name!==view;
  }
  $('productListTools').hidden=view!=='requests'&&view!=='shipping';
  $('productScopeLabel').hidden=view!=='requests'||managesProducts()||!data.canRequest;
  if(view==='catalog')loadCatalog();
}
for(const [view,id] of Object.entries(productTabs))$(id).onclick=()=>setProductView(view);
let catalog=initialCatalog;
let catalogLoad;
let catalogLoadedAt=0;
const catalogForm=$('catalogForm');
const catalogNotice=$('catalogNotice');
catalogForm.elements.unit.replaceChildren(...units.map(unit=>new Option(unit,unit)));
function catalogPicker(id=catalogForm.elements.record.value){
  const select=catalogForm.elements.record;
  select.replaceChildren(new Option('Yeni ürün',''),...catalog.map(product=>new Option(product.name,product.id)));
  if(catalog.some(product=>product.id===id))select.value=id;
}
catalogForm.elements.record.onchange=()=>{
  const product=catalog.find(entry=>entry.id===catalogForm.elements.record.value);
  catalogForm.elements.productName.value=product?.name||'';
  catalogForm.elements.category.value=product?.category||'';
  catalogForm.elements.unit.value=product?.unit||'Adet';
};
function loadCatalog(force=false){
  if(catalogLoad)return catalogLoad;
  if(!force&&Date.now()-catalogLoadedAt<15000)return Promise.resolve();
  catalogLoad=api(undefined,'?catalog=1').then(result=>{
    catalog=result.catalog;
    catalogLoadedAt=Date.now();
    if(data.owner)catalogPicker();
  }).catch(error=>{
    if(data.owner)catalogNotice.textContent=error.message;
  }).finally(()=>{catalogLoad=null});
  return catalogLoad;
}
catalogForm.onsubmit=async event=>{
  event.preventDefault();
  if(!data?.owner||busy)return;
  busy=true;
  const submit=catalogForm.querySelector('button[type=submit]');
  submit.disabled=true;
  try{
    const fields=catalogForm.elements;
    const {product}=await api({action:'catalog-save',id:fields.record.value,name:fields.productName.value,
      category:fields.category.value,unit:fields.unit.value});
    await catalogLoad;
    catalog=[...catalog.filter(entry=>entry.id!==product.id),product].sort((a,b)=>a.name.localeCompare(b.name,'tr'));
    catalogPicker(product.id);
    fields.record.onchange();
    catalogNotice.textContent='Ürün kataloğa kaydedildi.';
  }catch(error){
    catalogNotice.textContent=error.message;
  }finally{busy=false;submit.disabled=false}
};
function setup(){const k=data.locations.map(key).join('|');if($('panel').dataset.locations!==k){$('panel').dataset.locations=k;for(const f of document.querySelectorAll('select[name=location]')){const prev=f.value;f.replaceChildren(...data.locations.map(x=>new Option(x.city+' / '+x.branch,key(x))));if([...f.options].some(o=>o.value===prev))f.value=prev}const pf=$('productLocation'),pv=pf.value;pf.replaceChildren(new Option('Tüm yetkili işletmeler','all'),...data.locations.map(x=>new Option(x.city+' / '+x.branch,key(x))));if([...pf.options].some(o=>o.value===pv))pf.value=pv;if(data.canReports){for(const id of ['reportLocation','commentLocation']){const sel=$(id),prev=sel.value;sel.replaceChildren(new Option('Tüm işletmeler','all'),...data.locations.map(x=>new Option(x.city+' / '+x.branch,key(x))));if([...sel.options].some(o=>o.value===prev))sel.value=prev}}if(data.owner){const old=[...$('scopes').querySelectorAll('input:checked')].map(c=>c.value);$('scopes').replaceChildren();for(const x of data.locations){const l=el('label'),c=el('input');c.type='checkbox';c.value=key(x);c.checked=old.includes(c.value);l.append(c,document.createTextNode(' '+x.city+' / '+x.branch));$('scopes').append(l)}scope()}}document.body.classList.toggle('owner-view',data.canReports);$('identity').textContent=data.username;$('panelLabel').textContent=data.owner?'YÖNETİCİ PANELİ':data.deputy?'YÖNETİCİ YARDIMCISI':'ŞUBE SORUMLUSU';$('welcomeRole').textContent=data.owner?'GENEL YÖNETİM':data.deputy?'YÖNETİM VE ONAY':'ŞUBE ÇALIŞMA ALANI';$('greeting').textContent='Hoş geldiniz, '+(data.owner?'Sezer Bey':displayName(data));$('dashboardDate').textContent=new Date().toLocaleDateString('tr-TR',{dateStyle:'long',timeZone:'Europe/Istanbul'});$('welcomeText').textContent=data.canReports?'İşletmelerin çalışmalarını ve müşteri memnuniyetini tek yerden takip edin.':'Yaptığınız işlemleri bildirin, taleplerinizi ve teslimatlarınızı takip edin.';$('logout').hidden=false;$('loginHint').hidden=true;$('newProductTab').hidden=!data.canRequest;$('catalogTab').hidden=!data.owner;$('productTab').textContent=managesProducts()||!data.canRequest?'Ürün Talepleri':'Taleplerim';if(!productView||$(productTabs[productView]).hidden)setProductView(data.canRequest&&!managesProducts()?'new':'requests');$('personnelForm').hidden=!data.canPersonnel;$('auditsForm').hidden=!data.canAudits;$('announcementsForm').hidden=!data.owner;const f=$('personnelForm');if(!f.elements.start.value)f.elements.start.value=data.today;if(!f.elements.end.value)f.elements.end.value=data.today;if(!$('auditsForm').elements.date.value)$('auditsForm').elements.date.value=data.today;$('auditsForm').elements.date.max=data.today;for(const a of document.querySelectorAll('[data-guide-module]'))a.hidden=!allowed(a.dataset.guideModule);menu();$('panel').hidden=false;if(!menuDefs.some(x=>x[0]===active&&allowed(x[2])))showView('home')}
let initial=true;async function refresh(){try{data=await api();setup();render();if(active==='product')loadCatalog();if(initial){initial=false;showView(location.hash.slice(1)||'home');if(!matchMedia('(max-width:760px)').matches)sidebar(true)}say('')}catch(e){$('panel').hidden=true;$('loginHint').hidden=false;sidebar(false);say(e.status===401?'Önce yönetim panelinden giriş yapın.':e.message);throw e}}
let productInputId=0;
function addItem(item={}){
  const row=el('div',undefined,'product-entry');
  const field=el('div',undefined,'product-field');
  const name=el('input');
  const quantity=el('input');
  const unitSelect=el('select');
  const [amount,unit]=splitQuantity(item.quantity);
  const options=el('div',undefined,'product-suggestions');
  options.id='product-suggestions-'+(++productInputId);
  options.setAttribute('role','listbox');
  options.setAttribute('aria-label','Ürün önerileri');
  options.hidden=true;

  name.placeholder='Ürün adı';
  name.autocomplete='off';
  name.setAttribute('aria-label','Ürün adı');
  name.setAttribute('role','combobox');
  name.setAttribute('aria-autocomplete','list');
  name.setAttribute('aria-controls',options.id);
  name.setAttribute('aria-expanded','false');
  name.required=quantity.required=true;
  name.maxLength=150;
  name.className='productName';
  name.value=item.name||'';
  quantity.placeholder='Örn. 2';
  quantity.inputMode='decimal';
  quantity.setAttribute('aria-label','Miktar');
  quantity.maxLength=60;
  quantity.className='productQuantity';
  quantity.value=amount;
  unitSelect.className='productUnit';
  unitSelect.replaceChildren(...units.map(option=>new Option(option,option)),new Option('Özel / birimsiz',''));
  unitSelect.value=unit;

  let matches=[];
  let selected=-1;
  function close(){
    options.hidden=true;
    name.setAttribute('aria-expanded','false');
    name.removeAttribute('aria-activedescendant');
  }
  function choose(product){
    name.value=product.name;
    unitSelect.value=product.unit;
    close();
    quantity.focus();
  }
  function suggest(){
    close();
    selected=-1;
    matches=findProducts(name.value,catalog);
    options.replaceChildren(...matches.map((product,index)=>{
      const option=el('div',product.name);
      if(product.category)option.append(el('small',product.category+' · '+product.unit));
      option.id=options.id+'-'+index;
      option.setAttribute('role','option');
      option.setAttribute('aria-selected','false');
      option.onmousedown=e=>e.preventDefault();
      option.onclick=()=>choose(product);
      return option;
    }));
    options.hidden=matches.length===0;
    name.setAttribute('aria-expanded',String(!options.hidden));
  }
  name.addEventListener('input',suggest);
  name.addEventListener('focus',()=>{loadCatalog().then(()=>{if(document.activeElement===name)suggest()})});
  name.addEventListener('blur',event=>{
    if(!options.contains(event.relatedTarget))close();
  });
  // Keep focus within the field while a suggestion is tapped.
  options.addEventListener('pointerdown',event=>event.preventDefault());
  name.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!options.hidden){
      event.preventDefault();
      close();
    }
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      if(options.hidden)suggest();
      if(!matches.length)return;
      event.preventDefault();
      const next=event.key==='ArrowDown'?selected+1:selected<0?matches.length-1:selected-1;
      selected=(next+matches.length)%matches.length;
      for(const [index,option] of [...options.children].entries()){
        option.setAttribute('aria-selected',String(index===selected));
      }
      const activeOption=options.children[selected];
      name.setAttribute('aria-activedescendant',activeOption.id);
      activeOption.scrollIntoView({block:'nearest'});
    }
    if(event.key==='Enter'&&!options.hidden&&selected>=0){
      event.preventDefault();
      choose(matches[selected]);
    }
  });
  function label(text,input){
    const wrapper=el('label',text);
    wrapper.append(input);
    return wrapper;
  }
  field.append(label('Ürün ara',name),options);
  row.append(field,label('Miktar',quantity),label('Birim',unitSelect),button('Kaldır',()=>{
    if($('items').children.length>1)row.remove();
    else {name.value='';quantity.value='';unitSelect.value='Adet';name.focus()}
  },'secondary'));
  $('items').append(row);
  return name;
}
$('addItem').onclick=()=>{
  if($('items').children.length<200)addItem().focus();
  else say('Bir talebe en fazla 200 ürün eklenebilir.');
};
addItem();
$('cancelProduct').onclick=resetProduct;
$('productForm').onsubmit=event=>{
  event.preventDefault();
  const form=event.target;
  if(!form.elements.location.value)return say('İşletme seçiniz.');
  const items=[...$('items').children].map(row=>{
    const name=row.querySelector('.productName').value.trim();
    const amount=row.querySelector('.productQuantity').value.trim();
    const unit=row.querySelector('.productUnit').value;
    return {name,quantity:amount&&[amount,unit].filter(Boolean).join(' ')};
  });
  if(items.some(item=>!item.name||!item.quantity))return say('Her ürün için ad ve miktar girin.');
  send({action:'products',...loc(form.elements.location.value),...(edits.product?{id:edits.product}:{}),items},()=>{
    resetProduct();
    setProductView('requests');
    Promise.resolve(catalogLoad).then(()=>loadCatalog(true));
  });
};
$('cancelPersonnel').onclick=()=>resetRecord('personnel');$('cancelAudit').onclick=()=>resetRecord('audits');
$('personnelForm').onsubmit=e=>{e.preventDefault();const f=e.target;send({action:'personnel',...loc(f.elements.location.value),...(edits.personnel?{id:edits.personnel}:{}),name:f.elements.name.value,category:f.elements.category.value,start:f.elements.start.value,end:f.elements.end.value,note:f.elements.note.value},()=>resetRecord('personnel'))};
async function photo64(file){if(!file||file.size>20000000)throw Error('En fazla 20 MB boyutunda fotoğraf seçin.');const bmp=await createImageBitmap(file);try{const scale=Math.min(1,1500/Math.max(bmp.width,bmp.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(bmp.width*scale));c.height=Math.max(1,Math.round(bmp.height*scale));const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bmp,0,0,c.width,c.height);let s=c.toDataURL('image/jpeg',.8).split(',')[1];if(s.length>1700000)s=c.toDataURL('image/jpeg',.5).split(',')[1];if(!s||s.length>1700000)throw Error('Daha küçük fotoğraf seçin.');return s}finally{bmp.close()}}
$('auditsForm').onsubmit=async e=>{e.preventDefault();if(busy)return;const f=e.target;try{if(f.elements.result.value==='Eksiklik var'&&!f.elements.note.value.trim())throw Error('Eksikliği açıklayın.');const file=f.elements.photo.files[0];const photo=file?await photo64(file):undefined;await send({action:'audits',...loc(f.elements.location.value),...(edits.audits?{id:edits.audits}:{}),category:f.elements.category.value,date:f.elements.date.value,result:f.elements.result.value,note:f.elements.note.value,photo},()=>resetRecord('audits'))}catch(e){say(e.message)}};
$('announcementsForm').onsubmit=e=>{e.preventDefault();const f=e.target,global=f.elements.global.checked;send({action:'announcements',...(global?{}:loc(f.elements.location.value)),global,title:f.elements.title.value,note:f.elements.note.value},()=>{f.elements.title.value='';f.elements.note.value=''})};
function scope(){const all=$('accountForm').elements.allBranches.checked;for(const c of $('scopes').querySelectorAll('input'))c.disabled=all}
$('accountForm').elements.allBranches.onchange=scope;
$('accountForm').onsubmit=e=>{e.preventDefault();const f=e.target,allBranches=f.elements.allBranches.checked;send({action:'account',deputy:f.elements.accountType.value==='deputy',username:f.elements.username.value.trim(),displayName:f.elements.displayName.value.trim(),password:f.elements.password.value,allBranches,scopes:allBranches?[]:[...$('scopes').querySelectorAll('input:checked')].map(c=>loc(c.value)),modules:[...f.querySelectorAll('[name=modules]:checked')].map(c=>c.value),requestProducts:f.elements.requestProducts.checked,approveProducts:f.elements.approveProducts.checked,editPersonnel:f.elements.editPersonnel.checked,editAudits:f.elements.editAudits.checked},()=>{f.reset();accountType();for(const c of $('scopes').querySelectorAll('input'))c.checked=false;scope()})};
refresh().catch(()=>{});setInterval(()=>{if(!busy&&!document.hidden&&!document.activeElement?.closest('form,dialog'))refresh().catch(()=>{})},30000);

