(async()=>{try{
 const r=await fetch('/api/content');if(!r.ok)return;const {rows}=await r.json(),gallery=document.getElementById('live-gallery'),news=document.getElementById('live-news');
 for(const item of rows){
  if(item.kind==='photo'&&gallery){const b=document.createElement('button');b.type='button';b.className='gallery-item';const url='/api/content?photo='+encodeURIComponent(item.id),img=document.createElement('img');img.src=url;img.alt=item.title;img.loading='lazy';const label=document.createElement('span');label.textContent=item.title;b.append(img,label);b.addEventListener('click',()=>{const lightbox=document.querySelector('.lightbox');lightbox.querySelector('img').src=url;lightbox.classList.add('open');lightbox.setAttribute('aria-hidden','false')});gallery.prepend(b)}
  if(item.kind==='news'&&news){const card=document.createElement('article');card.className='news-card';const category=document.createElement('span');category.textContent='Duyuru';const title=document.createElement('h3');title.textContent=item.title;const description=document.createElement('p');description.textContent=item.description;const date=document.createElement('time');date.textContent=new Date(item.created_at).toLocaleDateString('tr-TR');card.append(category,title,description,date);news.prepend(card)}
 }
}catch{}})();
