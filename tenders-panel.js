const $=id=>document.getElementById(id);
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const button=(text,fn,cls='secondary')=>{const b=make('button',text,cls);b.type='button';b.onclick=fn;return b};
const field=(form,label,name,type='text',required=false)=>{const l=make('label',label),i=make(type==='textarea'?'textarea':'input');if(type!=='textarea')i.type=type;i.name=name;i.required=required;if(type==='text')i.maxLength=200;if(type==='file')i.accept='application/pdf,.pdf';l.append(i);form.append(l);return i};
const select=(form,label,name,values)=>{const l=make('label',label),s=make('select');s.name=name;for(const v of values)s.append(new Option(v,v));l.append(s);form.append(l);return s};
const submit=(form,t)=>{const b=make('button',t);b.type='submit';form.append(b);return b};
const fileUrl=(f,preview=false)=>'/api/operations?tenderFile='+encodeURIComponent(f.id)+(preview?'&preview=1':'');
const fileLink=f=>{const b=button(f.name||'PDF önizle',()=>openPDF(f),'document-link');b.title='PDF önizleme';return b};
let previewDialog;
function openPDF(f){if(!f?.id)return;if(previewDialog?.open)previewDialog.close();previewDialog?.remove();const dlg=make('dialog',undefined,'pdf-preview-dialog');previewDialog=dlg;dlg.setAttribute('aria-label','PDF önizleme');const bar=make('div',undefined,'pdf-preview-bar');bar.append(make('strong',f.name||'Belge'));const direct=make('a','Yeni sekmede aç');direct.href=fileUrl(f,true);direct.target='_blank';direct.rel='noopener';const download=make('a','İndir');download.href=fileUrl(f);download.download=f.name||'belge.pdf';bar.append(direct,download,button('Kapat',()=>dlg.close()));const frame=make('iframe');frame.title='Belge önizleme';frame.src=fileUrl(f,true);dlg.append(bar,frame,make('p','Önizleme görünmezse “Yeni sekmede aç” seçeneğini kullanın.','muted'));dlg.addEventListener('close',()=>{frame.src='about:blank';dlg.remove();if(previewDialog===dlg)previewDialog=null},{once:true});document.body.append(dlg);dlg.showModal()}

const post=async(body,summary=false)=>{const r=await fetch('/api/operations'+(body?'':summary==='documents'?'?tenders=documents':summary?'?tenders=summary':'?tenders=1'),body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'}:{cache:'no-store'});let d;try{d=await r.json()}catch{throw Error(r.status===413?'PDF dosyası sunucu yükleme sınırını aşıyor.':r.status===401?'Oturum sona erdi. Yeniden giriş yapın.':'Sunucu yanıtı okunamadı (HTTP '+r.status+').')}if(!r.ok)throw Error(d.error||'İşlem tamamlanamadı (HTTP '+r.status+')');return d};
const readPDF=async f=>{if(!f||!f.size||f.size>2800000)throw Error('Lütfen 2,8 MB veya daha küçük PDF yükleyin.');const bytes=new Uint8Array(await f.arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));return {name:f.name,data:btoa(raw)}};
const dayText=n=>n<0?'Süresi '+(-n)+' gün önce doldu':n===0?'Bugün sona eriyor':n+' gün kaldı';
const stamp=r=>[r.updated_by,r.updated_at?new Date(r.updated_at).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}):''].filter(Boolean).join(' · ');
const states=['Hazırlanıyor','Teklif verildi','Kazanıldı','Kaybedildi','İptal'],kinds=["TS 13284","TS 9433","ISO 9001","ISO 22000","ISO 14001","ISO 45001","ISO 10002","ISO 27001","ISO 50001","ISO 22005","ISO 22301","ISO 37001","ISO 17025",'ISO','TSE','Ustalık','Vergi levhası','İmza beyannamesi / sirküleri','Kimlik','İkametgâh','Oda kayıt belgesi','İş deneyim belgesi','Ticaret sicil gazetesi','Vekâletname','Banka belgesi','Diğer'];
function standardKey(value){const v=String(value||'').normalize('NFKC').toUpperCase().replace(/\bTSE\s*(?=\d)/g,'TS ');const iso=v.match(/\bISO\s*(?:\/IEC\s*)?(\d{4,5})\b/);if(iso)return 'ISO '+iso[1];const ts=v.match(/\b(?:TSE\s+)?TS\s*(\d{3,5})\b/);return ts?'TS '+ts[1]:''}
function sameDocument(req,doc){const key=standardKey(req);return key?key===standardKey(doc.kind)||key===standardKey(doc.name):String(req||'').trim().toLocaleLowerCase('tr-TR')===String(doc.name||'').trim().toLocaleLowerCase('tr-TR')}
function alertList(n,data,open){n.append(make('h2','İhale ve evrak hatırlatmaları'));if(!data.reminders.length)n.append(make('p','Önümüzdeki 30 günde yenilenecek kayıtlı ISO, TSE veya ustalık belgesi yok.','muted'));for(const r of data.reminders){const p=make('p',r.holder+' — '+r.name+' · '+dayText(r.days));p.style.color=r.days<=7?'#b91c1c':'#a16207';n.append(p)}if(open)n.append(button('İhale ve evrak merkezine git',open))}
export async function showTenderReminders(n,open){n.append(make('p','Belge hatırlatmaları yükleniyor…'));try{const d=await post(null,true);n.replaceChildren();alertList(n,d,open)}catch(e){n.replaceChildren(make('p','İhale hatırlatmaları alınamadı: '+e.message,'muted'))}}
let generation=0,tenderSearchQuery='',tenderFilter='pending';
function addTenderImport(root,tenders) {
  const section=make('details');
  section.append(make('summary','İlanları toplu içe aktar'));
  const form=make('form');
  const input=field(form,'Hazırlanan ilan kayıt dosyası','manifest','file',true);
  input.accept='.json,application/json';
  const submitButton=submit(form,'İlanları içe aktar');
  const progress=make('p');
  progress.setAttribute('role','status');
  const failures=make('ul');
  section.append(form,progress,failures);
  root.append(section);
  form.onsubmit=async event=>{
    event.preventDefault();
    submitButton.disabled=true;
    failures.replaceChildren();
    try {
      const rows=JSON.parse(await input.files[0].text());
      if(!Array.isArray(rows)||rows.length<1||rows.length>300)throw Error('Kayıt dosyasında 1–300 ilan olmalıdır.');
      if(rows.every(row=>row.completed===true)){
        const ids=rows.map(row=>{
          const key=row.importKey||'';
          const id=[key.slice(0,8),key.slice(8,12),key.slice(12,16),key.slice(16,20),key.slice(20,32)].join('-');
          const tender=tenders.find(t=>!t.archived&&(row.existingTitle?t.title===row.existingTitle&&t.date===row.date:t.id===id));
          if(!tender)throw Error('İhale kaydı bulunamadı: '+row.title);
          return tender.id;
        });
        let count=0;
        for(let offset=0;offset<ids.length;offset+=20){
          const result=await post({action:'tender-complete-batch',ids:ids.slice(offset,offset+20)});
          count+=result.count;
          progress.textContent=count+' / '+ids.length+' ihale Biten olarak işaretlendi.';
        }
        section.append(button('İhale listesini yenile',()=>{tenderFilter='completed';showTenderCenter(true,progress.textContent,true)}));
        return;
      }
      let saved=0, skipped=0, completed=0;
      for(const row of rows) {
        try {
          const existingTitle=row.existingTitle;
          const match=existingTitle?tenders.find(t=>t.title===existingTitle&&t.date===row.date&&!t.archived):null;
          if(existingTitle&&!match)throw Error('Mevcut ihale kaydı bulunamadı.');
          const result=await post(match?{action:'tender-attach',id:match.id,pdf:row.pdf,pdfRequirements:row.pdfRequirements}:{...row,action:'tender-import'});
          if(result.duplicate)skipped++;else saved++;
        } catch(error) {
          failures.append(make('li',(row?.title||'İlan')+' — '+error.message));
        }
        completed++;
        progress.textContent=completed+' / '+rows.length+' işlendi · '+saved+' kaydedildi · '+skipped+' mevcut · '+failures.childElementCount+' hata';
      }
      section.append(button('İhale listesini yenile',()=>showTenderCenter(true,progress.textContent,true)));
    } catch(error) {
      progress.textContent=error.message;
    } finally {
      submitButton.disabled=false;
    }
  };
}
export async function showTenderCenter(owner,successMessage='',focusList=false){const g=++generation,root=$('tenderCenter');if(!root)return;root.replaceChildren(make('p','İhale arşivi yükleniyor…'));let d;try{d=await post()}catch(e){if(g===generation)root.replaceChildren(make('p',e.message));return}if(g!==generation)return;root.replaceChildren();const notice=make('p',successMessage);notice.setAttribute('role','status');if(successMessage)notice.className='tender-saved';root.append(notice);const alerts=make('article');alertList(alerts,d);root.append(alerts);
const archiveLink=make('a','Belgelerimiz — tüm kişi ve firma evrakları');archiveLink.href='#documents';archiveLink.className='document-archive-link';root.append(archiveLink);
root.append(make('p','İlanı veya şartnameyi PDF yükleyin. Yapay zekâ alanları ve istenen belgeleri çıkarır. Katılımcıyı seçin, sonucu PDF ile karşılaştırıp onaylayın. Dosya başına 2,8 MB.','muted'));
if(owner) addTenderImport(root,d.tenders);
const grid=make('div',undefined,'grid2');root.append(grid);const tenderForm=make('form'),docForm=make('form');grid.append(tenderForm,docForm);let editTender=null,editDoc=null,busy=false,pendingPDF=null,pendingAnalysis=null;
const th=make('h2','Yeni ihale kaydı'),dh=make('h2','Yeni evrak kaydı');tenderForm.append(th);docForm.append(dh);
const aiBox=make('article');aiBox.append(make('h2','PDF’den otomatik ihale oluştur'),make('p','İlan veya şartnameyi yükleyin; belge analiz için Vercel AI Gateway üzerinden yapay zekâya gönderilir. Sadece kamuya açık ihale belgelerini kullanın. Analiz kullanım ücreti doğurabilir.','muted'));const aiFile=make('input');aiFile.type='file';aiFile.accept='application/pdf,.pdf';aiBox.append(aiFile);const aiStatus=make('p','');aiStatus.setAttribute('role','status');const aiDetails=make('div');const aiButton=button('PDF’yi analiz et',async()=>{if(busy)return;busy=true;aiButton.disabled=true;aiStatus.textContent='PDF okunuyor, ihale şartları çıkarılıyor…';aiDetails.replaceChildren();try{const f=await readPDF(aiFile.files[0]);const {analysis:x}=await post({action:'tender-analyze',pdf:f});editTender=null;pendingPDF=f;pendingAnalysis=x;tenderForm.reset();th.textContent='PDF’den çıkarılan ihale — kontrol edin';for(const k of ['title','institution','city','date','time'])tenderForm.elements[k].value=x[k]||'';tenderForm.elements.requirements.value=x.requirements.map(r=>r.name).join('\n');const notes=[['Muhammen bedel',x.estimatedAmount],['Geçici teminat',x.temporaryGuarantee],['Kesin teminat',x.finalGuarantee],['İhale usulü',x.procedure],['Teslim / ihale yeri',x.submissionAddress],['Süre',x.duration],['Diğer şartlar',x.otherConditions]].filter(z=>z[1]).map(z=>z.join(': '));for(const r of x.requirements)if(r.condition||r.page)notes.push(r.name+': '+r.condition+(r.page?' (PDF s. '+r.page+')':''));for(const w of x.warnings)notes.push('KONTROL: '+w);tenderForm.elements.note.value=notes.join('\n').slice(0,3000);aiDetails.append(make('strong','Çıkarılan '+x.requirements.length+' belge'),make('p',x.warnings.join(' · '),'muted'));for(const r of x.requirements)aiDetails.append(make('p',r.name+(r.condition?' — '+r.condition:'')+(r.page?' (PDF s. '+r.page+')':'')));aiStatus.textContent='Analiz tamamlandı. Katılımcıyı seçip bilgileri kontrol edin; kaydettiğinizde PDF de arşivlenir.';updatePreview()}catch(e){aiStatus.textContent=e.message}finally{busy=false;aiButton.disabled=false}},'');aiBox.append(aiButton,aiStatus,aiDetails);root.insertBefore(aiBox,grid);
field(tenderForm,'İhale adı','title','text',true);field(tenderForm,'İdare / kurum','institution','text',true);field(tenderForm,'Şehir','city');const applicant=field(tenderForm,'Katılacak kişi / firma (arşivden seçin veya yazın)','applicant','text',true);const holderList=make('datalist');holderList.id='tender-holders';for(const holder of (d.participants||[...new Set(d.docs.filter(r=>!r.archived).map(r=>r.holder))]).sort((a,b)=>a.localeCompare(b,'tr')))holderList.append(new Option(holder,holder));applicant.setAttribute('list',holderList.id);tenderForm.append(holderList);field(tenderForm,'İhale tarihi','date','date');field(tenderForm,'İhale saati','time','time');select(tenderForm,'İhale durumu','status',states);field(tenderForm,'İstenen belgeler (her satıra bir belge adı)','requirements','textarea').rows=7;field(tenderForm,'Teminat, teklif, şartname ve diğer notlar','note','textarea').rows=3;const preview=make('div');tenderForm.append(preview);function updatePreview(){preview.replaceChildren();if(!applicant.value.trim())return;const norm=v=>String(v||'').normalize('NFKC').trim().toLocaleLowerCase('tr-TR').replace(/\s+/g,' ');const date=tenderForm.elements.date.value;const names=[...new Set(tenderForm.elements.requirements.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];preview.append(make('h3','Arşiv kontrolü'));for(const name of names){const matches=d.docs.filter(r=>!r.archived&&norm(r.holder)===norm(applicant.value)&&sameDocument(name,r));const valid=matches.some(r=>!r.expiry||!date||r.expiry>=date);const p=make('p',(valid?'Mevcut — kontrol edin':matches.length?'Tarih / geçerlilik kontrolü':'Eksik')+' · '+name);p.style.color=valid?'#15803d':'#b91c1c';preview.append(p)}}applicant.addEventListener('input',updatePreview);tenderForm.elements.requirements.addEventListener('input',updatePreview);tenderForm.elements.date.addEventListener('change',updatePreview);submit(tenderForm,'İhaleyi ve PDF’yi kaydet');tenderForm.append(button('Yeni kayıt / temizle',()=>{editTender=null;pendingPDF=null;pendingAnalysis=null;tenderForm.reset();th.textContent='Yeni ihale kaydı';updatePreview()}));
const docKind=select(docForm,'Belge türü','kind',kinds);const docTitle=field(docForm,'Belge adı (ör. ISO 22000)','name','text',true);docTitle.defaultValue=standardKey(docKind.value)||'';docTitle.required=false;docKind.onchange=()=>{docTitle.value=['ISO','TSE','Diğer'].includes(docKind.value)?'':docKind.value};field(docForm,'Belge sahibi (kişi / firma)','holder','text',true);field(docForm,'Belge numarası','number');field(docForm,'Düzenlenme tarihi','issued','date');field(docForm,'Geçerlilik bitişi (süresiz ise boş)','expiry','date');field(docForm,'Not','note','textarea');field(docForm,'Belgenin PDF dosyası','pdf','file',true);submit(docForm,'Evrakı kaydet');docForm.append(button('Yeni kayıt / temizle',()=>{editDoc=null;docForm.reset();dh.textContent='Yeni evrak kaydı'}));
async function run(task,message='İşlem kaydedildi.',focus=false){if(busy)return;busy=true;notice.textContent='İşlem yapılıyor…';try{await task();await showTenderCenter(owner,message,focus)}catch(e){notice.className='';notice.textContent=e.message}finally{busy=false}}
const values=f=>Object.fromEntries(new FormData(f).entries());
tenderForm.onsubmit=e=>{e.preventDefault();const v=values(tenderForm);run(()=>post({...v,action:'tender-save',id:editTender||undefined,pdf:pendingPDF||undefined,pdfRequirements:pendingAnalysis?.requirements,pdfWarnings:pendingAnalysis?.warnings,requirements:v.requirements.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)}),'İhale kaydedildi. Kayıtlı ihaleler listesine eklendi.',true)};
const tenderDocStatus=make('p','');tenderDocStatus.setAttribute('role','status');docForm.append(tenderDocStatus);docForm.noValidate=true;docForm.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;tenderDocStatus.textContent='Belge kaydediliyor…';try{const v=values(docForm);await post({...v,action:'tender-doc-save',id:editDoc||undefined,pdf:await readPDF(docForm.elements.pdf.files[0])});await showTenderCenter(owner,'Belge başarıyla kaydedildi.')}catch(err){tenderDocStatus.textContent=err.message}finally{busy=false}};
const archive=(type,r)=>{if(confirm(r.archived?'Arşivden geri alınsın mı?':'Arşive kaldırılsın mı? PDF silinmez.'))run(()=>post({action:'tender-archive',type,id:r.id,archived:!r.archived}))};
const registered=make('section',undefined,'registered-tenders');registered.id='registeredTenders';registered.append(make('h2','Kayıtlı ihalelerimiz'));root.append(registered);
if(successMessage&&focusList)registered.append(make('p',successMessage,'tender-saved'));
const participationLabel={pending:'Bekliyor',entered:'Girildi', 'not-entered':'Girilmedi'};
const groups=[
  ['pending','Bekleyen',r=>!r.archived&&!isCompleted(r)&&(r.participation||'pending')==='pending'],
  ['entered','Girilen',r=>!r.archived&&r.participation==='entered'],
  ['not-entered','Girilmeyen',r=>!r.archived&&r.participation==='not-entered'],
  ['completed','Biten',r=>!r.archived&&isCompleted(r)]
];
function isCompleted(r){return r.completed||['Kazanıldı','Kaybedildi','İptal'].includes(r.status)}
if(owner&&d.tenders.some(r=>r.archived))groups.push(['archived','Arşivlenen',r=>r.archived]);

const rows=[...d.tenders].sort((a,b)=>(a.date||'9999-12-31').localeCompare(b.date||'9999-12-31')||(a.time||'').localeCompare(b.time||''));

const searchBox=make('article',undefined,'tender-search-box');searchBox.append(make('h3','Geçmiş ihalelerde belge ara'),make('p','TSE, TS 13284, ISO 22000, ustalık belgesi veya başka bir evrak yazın. Analiz edilen PDF’lerde belge şartı ve varsa sayfa numarası gösterilir.','muted'));
const query=make('input');query.type='search';query.value=tenderSearchQuery;query.placeholder='Örn. TSE';query.setAttribute('aria-label','İhale evrakı ara');searchBox.append(query);const results=make('div');results.setAttribute('aria-live','polite');searchBox.append(results);registered.append(searchBox);
const fold=v=>String(v||'').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]+/g,' ').trim();
function matchRequirement(q,name,condition=''){const normalizeStandard=v=>v.replace(/\btse\s*(?=\d)/g,'ts ');q=normalizeStandard(q);const n=normalizeStandard(fold(name+' '+condition)),words=n.split(' ');if(q==='tse')return words.includes('tse')||/turk standar[dt]lari enstitusu/.test(n)||words.some((w,i)=>w==='ts'&&/^\d/.test(words[i+1]||''));return n.includes(q)||n.replace(/ /g,'').includes(q.replace(/ /g,''))}
function runIndex(r,f){if(!confirm('Bu ihale PDF’si yapay zekâ ile analiz edilecek. Kullanım ücreti oluşabilir. Devam edilsin mi?'))return;run(()=>post({action:'tender-index-file',id:r.id,fileId:f.id}),'PDF belge listesi güncellendi.',true)}
function drawSearch(){results.replaceChildren();const q=fold(query.value);if(!q)return;const found=[];for(const r of rows){const recorded=(r.requirements||[]).filter(v=>matchRequirement(q,v));const fileMatches=(r.files||[]).filter(f=>Array.isArray(f.requirementIndex)).map(f=>({f,matches:f.requirementIndex.filter(v=>matchRequirement(q,v.name,v.condition))})).filter(v=>v.matches.length);if(recorded.length||fileMatches.length)found.push({r,recorded,fileMatches})}
results.append(make('p',found.length+' ihale bulundu.','muted'));for(const {r,recorded,fileMatches} of found){const item=make('div',undefined,'tender-search-result');item.append(make('strong',r.title),make('p',[r.institution,r.city,r.date,r.applicant?r.applicant+' adına':'',r.archived?'Arşivde':isCompleted(r)?'Biten':participationLabel[r.participation]].filter(Boolean).join(' · '),'muted'));
for(const {f,matches} of fileMatches){const p=make('p');p.append(fileLink(f));item.append(p);for(const m of matches)item.append(make('p',m.name+(m.condition?' — '+m.condition:'')+(m.page?' · PDF s. '+m.page:''),'tender-search-evidence'))}
if(recorded.length){item.append(make('p','Kayıtlı evrak listesinde: '+recorded.join(', ')));if(!fileMatches.length){item.append(make('p','Bu eşleşme ihale evrak listesinden geliyor; hangi PDF’de geçtiği henüz doğrulanmadı.','muted'));for(const f of r.files||[]){const p=make('p');p.append(fileLink(f));item.append(p)}}}
if(!(r.files||[]).length)item.append(make('p','Bu ihaleye henüz PDF eklenmemiş.','muted'));results.append(item)}
const unindexed=rows.reduce((n,r)=>n+(r.files||[]).filter(f=>!Array.isArray(f.requirementIndex)).length,0);if(unindexed)results.append(make('p',unindexed+' PDF henüz ayrı analiz edilmedi. Arama tüm PDF içeriklerini kapsamıyor. Aşağıdan eski PDF’leri analiz edebilirsiniz.','muted'))}
query.oninput=()=>{tenderSearchQuery=query.value;drawSearch()};drawSearch();
const oldFiles=rows.flatMap(r=>(r.files||[]).filter(f=>!Array.isArray(f.requirementIndex)).map(f=>({r,f})));
if(oldFiles.length){const backlog=make('details',undefined,'tender-index-backlog');backlog.append(make('summary','Analiz edilmemiş eski PDF’ler ('+oldFiles.length+')'));backlog.append(make('p','Eski dosyaları bir kez analiz ederek belge aramasına ekleyin. İhale dosyaları değişmez.','muted'));for(const {r,f} of oldFiles){const p=make('div',undefined,'tender-search-result');p.append(make('strong',r.title),fileLink(f),button('PDF’yi analiz et',()=>runIndex(r,f)));backlog.append(p)}searchBox.append(backlog)}

const list=make('div');registered.append(list);
function drawTenderGroup(title,items){const group=make('div',undefined,'tender-group');group.append(make('h3',title+' ('+items.length+')'));if(!items.length)group.append(make('p','Kayıt yok.','muted'));
for(const r of items){const details=make('details',undefined,'tender-record');const summary=make('summary');const name=make('div',undefined,'tender-record-name');name.append(make('strong',r.title),make('small',[r.institution,r.city,r.applicant].filter(Boolean).join(' · ')));const badges=make('div',undefined,'tender-record-meta');badges.append(make('span',r.date?(r.date.split('-').reverse().join('.')+(r.time?' · '+r.time:'')):'Tarih belirtilmedi','status'),make('span',r.dateEntry==='complete'?'Tarih / saat girildi':'Tarih / saat eksik','status '+(r.dateEntry==='complete'?'approved':'pending')),make('span',r.completed&&r.status==='Hazırlanıyor'?'Biten':r.status||'Hazırlanıyor','status'),make('span',isCompleted(r)&&r.participation==='pending'?'Katılım teyitsiz':participationLabel[r.participation]||'Bekliyor','status '+(r.participation==='entered'?'approved':r.participation==='not-entered'?'task-missing':'pending')));summary.append(name,badges);details.append(summary);
const a=make('div',undefined,'tender-record-detail');a.append(make('p',r.note||''),make('p',stamp(r),'muted'));
if(!r.archived){const controls=make('div',undefined,'toolbar');const label=make('label','İhaleye katılım durumu');const select=make('select');for(const [value,text] of Object.entries(participationLabel))select.append(new Option(text,value));select.value=r.participation||'pending';select.onchange=()=>run(()=>post({action:'tender-participation',id:r.id,participation:select.value}),'Katılım durumu kaydedildi.',true);label.append(select);controls.append(label);a.append(controls)}

const bidSection=make('section',undefined,'tender-bids'),bidRows=(r.bids||[]).filter(v=>!v.archived);bidSection.append(make('h3','Katılımcılar ve teklifler ('+bidRows.length+')'),make('p','İhalede resmen açıklanan veya yayımlanan teklifleri kaydedin. Diğer katılımcılar belge arşivimize eklenmez.','muted'));
const kindLabels={ours:'Bizim katılımcımız',other:'Diğer katılımcı'},periodLabels={monthly:'Aylık',annual:'Yıllık',total:'Toplam',unknown:'Belirtilmedi'},statusLabels={unknown:'Bilinmiyor',submitted:'Teklif verdi',won:'Kazandı',lost:'Kazanamadı',excluded:'Elendi',withdrawn:'Çekildi'};
let bidEdit=null,bidForm,formDetails;
if(!r.archived){formDetails=make('details');formDetails.append(make('summary','+ Katılımcı / teklif ekle'));bidForm=make('form');formDetails.append(bidForm);const grid=make('div',undefined,'grid2');bidForm.append(grid);
function pick(label,key,opts,initial){const l=make('label',label),s=make('select');s.name=key;for(const [k,v] of Object.entries(opts))s.append(new Option(v,k));s.value=initial;l.append(s);grid.append(l);return s}
const kind=pick('Katılımcı türü','kind',kindLabels,'other'),participant=field(grid,'Kişi / firma adı','name','text',true);kind.onchange=()=>{if(kind.value==='ours'&&!participant.value)participant.value=r.applicant||''};
const amount=field(grid,'Teklif tutarı (bilinmiyorsa boş)','amount','text');amount.inputMode='decimal';amount.placeholder='1.250.000,00';pick('Para birimi','currency',{TRY:'TL',USD:'USD',EUR:'EUR',GBP:'GBP'},'TRY');pick('Teklif dönemi','period',periodLabels,'unknown');pick('Sonuç','status',statusLabels,'unknown');field(grid,'Teklif turu (ilk / son)','round');field(grid,'Kaynak (tutanak vb.)','source');field(bidForm,'Not / elenme gerekçesi','note','textarea');submit(bidForm,'Teklifi kaydet');bidForm.append(button('Temizle',()=>{bidEdit=null;bidForm.reset();formDetails.firstChild.textContent='+ Katılımcı / teklif ekle'}));
function parseAmount(v){const s=String(v||'').trim();if(!s)return '';if(/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s))return s.replace(/\./g,'').replace(',','.');if(/^\d+(,\d{1,2})?$/.test(s))return s.replace(',','.');if(/^\d+(\.\d{1,2})?$/.test(s))return s;throw Error('Tutarı 1.250.000,00 biçiminde girin.')}
bidForm.onsubmit=e=>{e.preventDefault();const v=values(bidForm);try{v.amount=parseAmount(v.amount)}catch(e){notice.textContent=e.message;amount.focus();return}run(()=>post({...v,action:'tender-bid-save',id:r.id,bidId:bidEdit||undefined}),'Katılımcı / teklif kaydedildi.',true)};
}
if(!bidRows.length)bidSection.append(make('p','Henüz teklif kaydı yok.','muted'));else{const wrap=make('div',undefined,'document-table-wrap'),table=make('table',undefined,'document-table bid-table'),head=make('thead'),hr=make('tr');for(const label of ['Katılımcı','Tür','Teklif','Dönem / tur','Sonuç','Kaynak / not','İşlemler'])hr.append(make('th',label));head.append(hr);table.append(head);const body=make('tbody');
for(const v of bidRows){const tr=make('tr'),actions=make('td');if(!r.archived){actions.append(button('Düzenle',()=>{bidEdit=v.id;for(const k of ['name','kind','currency','period','status','round','source','note'])bidForm.elements[k].value=v[k]||'';bidForm.elements.amount.value=v.amountMinor==null?'':(v.amountMinor/100).toFixed(2).replace('.',',');formDetails.firstChild.textContent='Teklifi düzenle';formDetails.open=true;formDetails.scrollIntoView({behavior:'smooth',block:'nearest'})}));if(owner)actions.append(button('Kaldır',()=>{if(confirm('Teklif kaydı arşive kaldırılsın mı?'))run(()=>post({action:'tender-bid-remove',id:r.id,bidId:v.id}),'Teklif arşive kaldırıldı.',true)}))}
const money=v.amountMinor==null?'Belirtilmedi':new Intl.NumberFormat('tr-TR',{style:'currency',currency:v.currency||'TRY'}).format(v.amountMinor/100);tr.append(make('td',v.name),make('td',kindLabels[v.kind]||'—'),make('td',money),make('td',[periodLabels[v.period],v.round].filter(Boolean).join(' · ')),make('td',statusLabels[v.status]||'Bilinmiyor'),make('td',[v.source,v.note].filter(Boolean).join(' · ')||'—'),actions);body.append(tr)}table.append(body);wrap.append(table);bidSection.append(wrap)}
if(formDetails)bidSection.append(formDetails);a.append(bidSection);

const counts=r.checklist.filter(x=>x.status==='review').length;a.append(make('strong',counts+' / '+r.checklist.length+' belge arşivde mevcut, uygunluğu kontrol edilecek'));const ul=make('ul');for(const c of r.checklist){const li=make('li',(c.status==='review'?'Mevcut — kontrol edin':c.status==='expired'?'İhale tarihinde süresi dolmuş':'Eksik')+' · '+c.name);li.style.color=c.status==='review'?'#15803d':'#b91c1c';for(const doc of c.documents)li.append(document.createTextNode(' · '),fileLink(doc.file));ul.append(li)}a.append(ul,make('h4','İhale PDF arşivi'));for(const f of r.files){const p=make('p');p.append(fileLink(f),document.createTextNode(' · '+stamp(f)));a.append(p)}if(!r.archived){const f=make('form');field(f,'İlan / şartname PDF ekle','pdf','file',true);submit(f,'PDF arşivle');f.onsubmit=e=>{e.preventDefault();run(async()=>post({action:'tender-attach',id:r.id,pdf:await readPDF(f.elements.pdf.files[0])}))};a.append(f,button('İhaleyi / belge listesini düzenle',()=>{editTender=r.id;pendingPDF=null;pendingAnalysis=null;th.textContent='İhaleyi düzenle';for(const k of ['title','institution','city','applicant','date','time','status','note'])tenderForm.elements[k].value=r[k]||'';tenderForm.elements.requirements.value=r.requirements.join('\n');updatePreview();tenderForm.scrollIntoView({behavior:'smooth'})}))}if(owner)a.append(button(r.archived?'Arşivden çıkar':'Arşive kaldır',()=>archive('tender',r)));
details.append(a);group.append(details)}list.append(group)}
const filters=make('div',undefined,'toolbar');
filters.setAttribute('aria-label','İhale durumu filtreleri');
registered.insertBefore(filters,searchBox);
function showFilteredTenders(){
  filters.replaceChildren();
  list.replaceChildren();
  for(const [key,title,accepts] of groups){
    const items=rows.filter(accepts);
    const filter=button(title+' ('+items.length+')',()=>{tenderFilter=key;showFilteredTenders()},tenderFilter===key?'':'secondary');
    filter.setAttribute('aria-pressed',String(tenderFilter===key));
    filters.append(filter);
    if(tenderFilter===key)drawTenderGroup(title+' ihaleler',items);
  }
}
if(!groups.some(([key])=>key===tenderFilter))tenderFilter='pending';
showFilteredTenders();
if(focusList)requestAnimationFrame(()=>registered.scrollIntoView({behavior:'smooth',block:'start'}));
}

let documentGeneration=0;
export async function showDocumentArchive(owner,selectedHolder='',message=''){
const g=++documentGeneration,root=$('documentArchive');if(!root)return;
root.replaceChildren(make('p','Belgeler yükleniyor…'));let d;
try{d=await post(null,'documents')}catch(e){if(g===documentGeneration)root.replaceChildren(make('p','Belgeler alınamadı: '+e.message));return}
if(g!==documentGeneration)return;root.replaceChildren();
root.append(make('p','İhaleden bağımsız özel belge arşivi. Yüklenen dosyalar bütün ihalelerde tekrar kullanılabilir.','muted'));
const notice=make('p',message);notice.setAttribute('role','status');if(message)notice.className='tender-saved';root.append(notice);
const active=d.docs.filter(r=>!r.archived),stats=make('div',undefined,'stat-grid');
const statsRows=[['Aktif belge',active.length],['Kişi / firma',(d.participants||[]).length],['Yenileme gereken',d.reminders.length]];
for(const [label,value] of statsRows){const a=make('article');a.append(make('strong',String(value)),make('span',label));stats.append(a)}root.append(stats);
let edit=null,busy=false;
const upload=make('details',undefined,'document-upload');upload.append(make('summary','+ Elle belge yükle / düzelt'));root.append(upload);
const form=make('form'),heading=make('h2','Yeni belge');form.append(heading);upload.append(form);
const kindSelect=select(form,'Belge türü','kind',kinds);
const docName=field(form,'Belge adı','name','text',true);docName.defaultValue=standardKey(kindSelect.value)||'';docName.required=false;kindSelect.onchange=()=>{if(!['ISO','TSE','Diğer'].includes(kindSelect.value))docName.value=kindSelect.value;else docName.value=''};
const holder=field(form,'Belge sahibi (kişi / firma)','holder','text',true),holderList=make('datalist');holderList.id='archive-holders';const holders=(d.participants||[...new Set(d.docs.map(r=>r.holder))]).sort((a,b)=>a.localeCompare(b,'tr'));for(const h of holders)holderList.append(new Option(h,h));holder.setAttribute('list',holderList.id);form.append(holderList);
field(form,'Belge numarası','number');field(form,'Düzenlenme tarihi','issued','date');field(form,'Geçerlilik bitişi (süresiz ise boş)','expiry','date');field(form,'Not','note','textarea');field(form,'PDF dosyası (en fazla 2,8 MB)','pdf','file',true);const manualSave=submit(form,'Belgeyi kaydet');const manualStatus=make('p','');manualStatus.setAttribute('role','status');manualStatus.style.whiteSpace='pre-wrap';form.append(manualStatus);
form.append(button('Temizle / yeni belge',()=>{edit=null;form.reset();heading.textContent='Yeni belge';upload.firstChild.textContent='+ Yeni belge yükle'}));
async function mutate(task){if(busy)return;busy=true;notice.textContent='İşlem yapılıyor…';try{await task();await showDocumentArchive(owner,byHolder.value,'İşlem kaydedildi.')}catch(e){notice.textContent=e.message}finally{busy=false}}
form.noValidate=true;
form.onsubmit=async e=>{e.preventDefault();if(busy)return;const v=Object.fromEntries(new FormData(form).entries());manualStatus.textContent='';manualStatus.style.color='#a12b25';
if(!String(v.holder||'').trim()){manualStatus.textContent='Belge sahibini seçin veya yazın.';holder.focus();return}
v.name=String(v.name||'').trim()||standardKey(v.kind)||(!['ISO','TSE','Diğer'].includes(v.kind)?v.kind:'');
if(!v.name){manualStatus.textContent='Belge adını girin.';docName.focus();return}
if(v.issued&&v.expiry&&v.expiry<v.issued){manualStatus.textContent='Geçerlilik bitişi düzenlenme tarihinden önce olamaz.';form.elements.expiry.focus();return}
busy=true;manualSave.disabled=true;manualStatus.style.color='';manualStatus.textContent='Belge kaydediliyor…';
try{const pdf=await readPDF(form.elements.pdf.files[0]);await post({...v,action:'tender-doc-save',id:edit||undefined,pdf});await showDocumentArchive(owner,v.holder,'Belge başarıyla kaydedildi.')}catch(err){manualStatus.style.color='#a12b25';manualStatus.textContent=err.message||'Belge kaydedilemedi. Tekrar deneyin.'}finally{busy=false;manualSave.disabled=false}};

const tools=make('article');tools.append(make('h2','Belge listesi'));const search=make('input');search.type='search';search.placeholder='Belge, kişi, firma veya numara ara';search.setAttribute('aria-label','Belge ara');tools.append(search);
const filters=make('div',undefined,'grid2');tools.append(filters);
function filter(label,values){const l=make('label',label),s=make('select');s.append(new Option('Tümü',''));for(const v of values)s.append(new Option(v,v));l.append(s);filters.append(l);return s}
const byHolder=filter('Kişi / firma',holders),byKind=filter('Belge türü',kinds),byStatus=filter('Durum',owner?['Geçerli','Yenilenecek','Süresi dolmuş','Süresiz / tarih yok','Arşivde']:['Geçerli','Yenilenecek','Süresi dolmuş','Süresiz / tarih yok']);root.append(tools);
const folders=make('article');folders.append(make('h2','İhale katılımcıları'),make('p','Kişiyi seçin; henüz hiç belge yüklenmemiş olsa bile dosyası burada görünür.','muted'));const addRow=make('div',undefined,'toolbar');const newName=make('input');newName.placeholder='Yeni kişi / firma adı';newName.maxLength=150;newName.setAttribute('aria-label','Yeni katılımcı adı');addRow.append(newName,button('Katılımcı ekle',()=>{if(!newName.value.trim()){notice.textContent='Katılımcı adı girin.';return}mutate(()=>post({action:'tender-participant-add',name:newName.value.trim()}))}));folders.append(addRow);const folderGrid=make('div',undefined,'participant-grid');folders.append(folderGrid);root.insertBefore(folders,upload);

const autoBox=make('article');autoBox.append(make('h2','PDF yükle, otomatik kaydet'),make('p','Kişiyi seç ve PDF yükle. Belge türü, adı, numarası ve tarihleri okunur. Bilgiler doğrulanabiliyorsa otomatik kaydedilir; şüpheli bilgiler elle kontrol edilir.','muted'));
const autoForm=make('form');autoBox.append(autoForm);const autoHolder=field(autoForm,'Belge sahibi (kişi / firma)','holder','text',true);autoHolder.setAttribute('list',holderList.id);const autoFile=field(autoForm,'PDF dosyası (en fazla 2,8 MB)','pdf','file',true);
const consentLabel=make('label'),consent=make('input');consent.type='checkbox';consent.required=true;consentLabel.append(consent,document.createTextNode(' Bu belgenin sınıflandırma amacıyla Vercel AI Gateway üzerinden harici yapay zekâ sağlayıcısına gönderilmesini onaylıyorum. Yalnızca işlemeye yetkili olduğunuz belgeleri yükleyin; analiz ücret oluşturabilir.'));autoForm.append(consentLabel);const autoBtn=submit(autoForm,'PDF’yi incele ve kaydet');const autoStatus=make('p','');autoStatus.setAttribute('role','status');autoForm.append(autoStatus);
root.insertBefore(autoBox,upload);
autoForm.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;autoBtn.disabled=true;autoStatus.textContent='Belge inceleniyor…';const chosen=autoHolder.value.trim(),source=autoFile.files[0];try{const result=await post({action:'tender-doc-auto',holder:chosen,consent:consent.checked,pdf:await readPDF(source)});if(result.review){edit=null;form.reset();const f=result.fields;if(![...kindSelect.options].some(o=>o.value===f.kind))kindSelect.append(new Option(f.kind,f.kind));for(const k of ['kind','name','holder','number','issued','expiry','note'])form.elements[k].value=f[k]||'';try{const dt=new DataTransfer();dt.items.add(source);form.elements.pdf.files=dt.files}catch{}upload.open=true;heading.textContent='Kontrol gerekli — kaydetmeden önce doğrulayın';autoStatus.textContent=result.reasons.join(' ')+' Aşağıdaki formda kontrol edip kaydedin. PDF alanı boşsa dosyayı tekrar seçin.';upload.scrollIntoView({behavior:'smooth',block:'nearest'})}else{await showDocumentArchive(owner,chosen,result.duplicate?'Bu PDF zaten bu kişinin arşivinde kayıtlı.':(result.name||'Belge')+' otomatik kaydedildi.')}}catch(e){autoStatus.textContent=e.message}finally{busy=false;autoBtn.disabled=false}};

const selectedLabel=make('p','Tüm katılımcıların belgeleri','muted');tools.append(selectedLabel);
function chooseHolder(name){byHolder.value=name;search.value='';byKind.value='';byStatus.value='';selectedLabel.textContent=name?name+' — belge dosyası':'Tüm katılımcıların belgeleri';if(name){edit=null;form.reset();holder.value=name;autoHolder.value=name;heading.textContent=name+' — yeni belge';upload.firstChild.textContent='+ '+name+' için elle belge yükle';upload.open=false}draw()}
folderGrid.append(button('Tüm belgeler',()=>chooseHolder(''),'participant-folder'));for(const name of holders){const b=button('',()=>chooseHolder(name),'participant-folder');b.append(make('strong',name),make('small',active.filter(r=>String(r.holder||'').trim().toLocaleLowerCase('tr-TR')===name.trim().toLocaleLowerCase('tr-TR')).length+' belge'));folderGrid.append(b)}
const total=make('p',undefined,'muted'),list=make('div',undefined,'document-table-wrap');tools.append(total);root.append(list);
const status=r=>{if(r.archived)return 'Arşivde';if(!r.expiry)return 'Süresiz / tarih yok';const days=Math.round((Date.parse(r.expiry)-Date.parse(d.today))/86400000);return days<0?'Süresi dolmuş':days<=30?'Yenilenecek':'Geçerli'};
const normalize=x=>String(x||'').toLocaleLowerCase('tr-TR').trim();
function draw(){list.replaceChildren();const q=normalize(search.value),rows=d.docs.filter(r=>(!r.archived||byStatus.value==='Arşivde')&&(!byHolder.value||normalize(r.holder)===normalize(byHolder.value))&&(!byKind.value||r.kind===byKind.value)&&(!byStatus.value||status(r)===byStatus.value)&&(!q||normalize([r.name,r.holder,r.number,r.kind,r.file?.name].join(' ')).includes(q))).sort((a,b)=>a.holder.localeCompare(b.holder,'tr')||a.name.localeCompare(b.name,'tr'));total.textContent=rows.length+' belge listeleniyor';if(!rows.length){list.append(make('article',active.length?'Filtreye uygun belge bulunamadı.':'Henüz belge yüklenmemiş. Yukarıdan ilk PDF belgenizi ekleyin.','muted'));return}const table=make('table',undefined,'document-table'),head=make('thead'),hr=make('tr');for(const h of ['Belge / dosya','Kişi / firma','Tür','Geçerlilik','Durum','İşlemler'])hr.append(make('th',h));head.append(hr);table.append(head);const body=make('tbody');
for(const r of rows){const tr=make('tr'),first=make('td');first.append(button(r.name,()=>openPDF(r.file),'document-link'),make('small',r.file?.name||''));const actions=make('td'),st=status(r),statusCell=make('td');statusCell.append(make('span',st,'status '+(st==='Süresi dolmuş'?'task-missing':st==='Yenilenecek'?'pending':st==='Geçerli'?'approved':'')));if(!r.archived)actions.append(button('Yenile',()=>{edit=r.id;heading.textContent='Belgeyi yenile — eski PDF korunacak';for(const k of ['kind','name','holder','number','issued','expiry','note'])form.elements[k].value=r[k]||'';form.elements.pdf.value='';upload.open=true;upload.firstChild.textContent='Belgeyi yenile';upload.scrollIntoView({behavior:'smooth'})}));if(r.history?.length){const hist=make('details');hist.append(make('summary','Geçmiş ('+r.history.length+')'));for(const old of [...r.history].reverse()){const p=make('p');p.append(fileLink(old.file),document.createTextNode(' · '+(old.expiry||'Tarih yok')));hist.append(p)}actions.append(hist)}if(owner)actions.append(button(r.archived?'Geri al':'Arşivle',()=>{if(confirm(r.archived?'Belge geri alınsın mı?':'Belge arşive kaldırılsın mı? PDF silinmez.'))mutate(()=>post({action:'tender-archive',type:'doc',id:r.id,archived:!r.archived}))}));tr.append(first,make('td',r.holder),make('td',r.kind),make('td',r.expiry||'—'),statusCell,actions);body.append(tr)}table.append(body);list.append(table)}
search.oninput=draw;byHolder.onchange=()=>chooseHolder(byHolder.value);byKind.onchange=draw;byStatus.onchange=draw;if(selectedHolder&&holders.includes(selectedHolder))chooseHolder(selectedHolder);else draw();
}
