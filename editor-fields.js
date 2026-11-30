const F=(key,label,selector,type='text')=>({key,label,selector,type});
export const groups=[
 {title:'Ana sayfa',fields:[F('heroTitle','Ana başlık','#anasayfa h1','headline'),F('heroCopy','Tanıtım yazısı','.hero-copy','long'),F('heroPhoto','Ana sayfa arka planı','.hero-media','background'),F('heroBadge','Tecrübe yazısı','.heritage-badge span'),F('statYears','Tecrübe yılı','.stats-strip article:nth-child(1) .counter','number'),F('statCities','Hizmet verilen il','.stats-strip article:nth-child(2) .counter','number'),F('statArea','Hizmet alanı sayısı','.stats-strip article:nth-child(3) .counter','number')]},
 {title:'Hakkımızda',fields:[F('aboutTitle','Bölüm başlığı','#hakkimizda h2'),F('aboutLead','İlk paragraf','.about-copy .lead','long'),F('aboutCopy','İkinci paragraf','.about-copy > p:nth-of-type(2)','long'),F('aboutPhoto','Hakkımızda fotoğrafı','.about-image img','image'),F('aboutCaption','Fotoğraf açıklaması','.about-image figcaption')]},
 {title:'Hizmetlerimiz',fields:[F('servicesTitle','Bölüm başlığı','#hizmetler h2'),...Array.from({length:4},(_,i)=>[F('serviceTitle'+i,'Hizmet '+(i+1)+' başlık','.service-grid article:nth-child('+(i+1)+') h3'),F('serviceCopy'+i,'Hizmet '+(i+1)+' açıklama','.service-grid article:nth-child('+(i+1)+') p','long')]).flat()]},
 {title:'Hizmet ağı ve referanslar',fields:[F('networkTitle','Hizmet ağı başlığı','#hizmet-agi h2'),F('networkCopy','Hizmet ağı açıklaması','#hizmet-agi .section-intro','long')]},
 {title:'Mevcut galeri fotoğrafları',fields:[F('galleryTitle','Galeri başlığı','#galeri h2'),...Array.from({length:6},(_,i)=>[F('galleryPhoto'+i,'Fotoğraf '+(i+1),'#live-gallery > .gallery-item.reveal:nth-child('+(i+1)+' of .gallery-item.reveal) img','image'),F('galleryText'+i,'Fotoğraf '+(i+1)+' başlığı','#live-gallery > .gallery-item.reveal:nth-child('+(i+1)+' of .gallery-item.reveal) span'),F('galleryHide'+i,'Fotoğraf '+(i+1)+' gizle','#live-gallery > .gallery-item.reveal:nth-child('+(i+1)+' of .gallery-item.reveal)','hide')]).flat()]},
 {title:'Belgeler ve duyurular',fields:[F('docsTitle','Belgeler başlığı','#belgeler h2'),F('docsCopy','Belgeler açıklaması','#belgeler .section-intro','long'),F('docsNote','Belge notu','.cert-note','long'),F('newsTitle','Haberler başlığı','#haberler h2'),F('newsCopy','Haberler açıklaması','#haberler .section-intro','long')]},
 {title:'İletişim',fields:[F('contactTitle','İletişim başlığı','#iletisim h2'),F('contactCopy','İletişim açıklaması','.contact-copy > p:not(.eyebrow)','long'),F('phone','Telefon','.contact-list a[href^="tel:"] strong','phone'),F('email','E-posta','.contact-list a[href^="mailto:"] strong','email'),F('address','Adres','.contact-list a:last-child strong','long'),F('whatsapp','WhatsApp numarası','.whatsapp-float','whatsapp'),F('map','Google Haritalar adresi','.contact-list a:last-child','map')]},
 {title:'Bölüm görünürlüğü',fields:[F('hideGallery','Galeri bölümünü gizle','#galeri','hide'),F('hideNews','Haberler bölümünü gizle','#haberler','hide'),F('hideDocs','Belgeler bölümünü gizle','#belgeler','hide'),F('hideNetwork','Hizmet ağı bölümünü gizle','#hizmet-agi','hide')]}
];
export const fields=groups.flatMap(g=>g.fields);
export const staticImages=['galeri-1.jpeg','galeri-2.jpeg','galeri-3.jpeg','galeri-4.jpeg','galeri-5.jpeg','galeri-6.jpeg','magaza4.jpg','magaza5.jpg','magaza6.jpg','magaza7.jpg','magaza9.jpg','magaza10.jpg','magaza20.jpg'].map(x=>'assets/images/'+x);
export function validateSettings(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const out={};
 for(const f of fields){if(!Object.hasOwn(input,f.key))continue;const v=input[f.key];
 if(f.type==='hide'){if(typeof v!=='boolean')return null;out[f.key]=v;continue}
 if(typeof v!=='string'||v.length>(f.type==='long'?2000:500))return null;
 if(['image','background'].includes(f.type)&&!staticImages.includes(v)&&!/^\/api\/content\?photo=[0-9]{13}-[a-f0-9-]{36}$/.test(v))return null;
 if(f.type==='number'&&!/^\d{1,4}$/.test(v))return null;
 if(f.type==='phone'&&!/^[+0-9 ()-]{5,25}$/.test(v))return null;
 if(f.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))return null;
 if(f.type==='whatsapp'&&!/^\d{9,15}$/.test(v))return null;
 if(f.type==='map'){try{const u=new URL(v);if(u.protocol!=='https:'||!['www.google.com','maps.google.com','maps.app.goo.gl'].includes(u.hostname))return null}catch{return null}}
 out[f.key]=v;
 }return out;
}
