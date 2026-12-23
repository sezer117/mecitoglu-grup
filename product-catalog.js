const products = [
  "2'li kâğıt havlu",
  "Antep fıstığı",
  "Ateşler çekirdek",
  "Atlet poşet çeşitleri",
  "Avşar Coconut",
  "Avşar Karadut",
  "Avşar Limon",
  "Ayçiçek yağı",
  "Badem",
  "Bayan kilot",
  "Bayan pijama takımı",
  "Bebek bezi 1 numara",
  "Bebek bezi çeşitleri",
  "Bitki çayı çeşitleri",
  "Büyük meyve suyu çeşitleri",
  "Büyük tırnak makası",
  "Cafe Crown 2’si 1 Arada",
  "Cafe Crown çeşitleri",
  "Cafe Crown Latte",
  "Capri-Sun çeşitleri",
  "Coşbu takmalı oyuncak",
  "Çay",
  "Çekirdek",
  "Çiçek çeşitleri",
  "Çorba kâsesi",
  "Çöp poşeti",
  "Dalin şampuan",
  "Diş fırçası",
  "Diş macunu",
  "Duble çay bardağı",
  "Eldiven",
  "Enerji içeceği çeşitleri",
  "Erkek çorap",
  "Erkek gecelik",
  "Erkek pijama takımı",
  "Erkek terlik çeşitleri",
  "Fındık içi",
  "Freşa çeşitleri",
  "Fruitbox çeşitleri",
  "Islak mendil",
  "Jacobs çeşitleri",
  "Kâğıt havlu",
  "Kahve Dünyası çeşitleri",
  "Kare peçete",
  "Karışık kuruyemiş",
  "Karıştırıcı",
  "Karton bardak",
  "Kızartma yağı",
  "Kızılay maden suyu çeşitleri",
  "Kokteyl kuruyemiş",
  "Küçük meyve suyu çeşitleri",
  "Maske",
  "Mini poşet",
  "Nescafé Extra",
  "Nescafé Fındıklı",
  "Nescafé Gold Classic",
  "Orkid",
  "Orta boy kolonya",
  "Orta boy sprey kolonya",
  "Oyuncak çeşitleri",
  "Peçete",
  "Pınar Frii çeşitleri",
  "Pipet",
  "Plastik çorba kaşığı",
  "Plastik kaşık ve çatal",
  "Poğaça kâğıdı",
  "POS rulo kâğıdı",
  "Red Bull",
  "Sargılı şeker",
  "Sıvı el sabunu",
  "Sil-Sil",
  "Soğuk kahve çeşitleri",
  "Şampuan çeşitleri",
  "Terlik çeşitleri",
  "Tost kâğıdı",
  "Turşu çeşitleri",
  "Türk kahvesi bardağı",
  "Type-C şarj takımı",
  "Vücut temizleme ürünü",
  "Yemeklik yağ"
];

export function normalize(value) {
  return value.trim().toLocaleLowerCase('tr-TR').normalize('NFD')
    .replace(/\p{M}/gu, '').replaceAll('ı', 'i').replace(/\s+/g, ' ');
}

export const units = ['Adet', 'Koli', 'Paket', 'Kg', 'Litre', 'Kutu', 'Kasa', 'Gram'];

export const initialCatalog = products.map(name => ({
  id: 'seed-' + encodeURIComponent(name),
  name,
  category: '',
  unit: 'Adet'
}));

export function findProducts(value, catalog = initialCatalog) {
  const query = normalize(value);
  if (!query) return [];

  const prefixes = [];
  const partial = [];
  const similar = [];
  for (const product of catalog) {
    const search = normalize(product.name);
    if (search.startsWith(query)) prefixes.push(product);
    else if (query.length > 1 && search.includes(query)) partial.push(product);
    else if(query.length>=5&&Math.abs(query.length-search.length)<=1&&oneEdit(query,search)) similar.push(product);
  }
  return prefixes.concat(partial,similar).slice(0, 10);
}

export function splitQuantity(value = '') {
  const match = /^(\S+)\s+(.+)$/.exec(value);
  const unit = match && units.find(entry => normalize(entry) === normalize(match[2]));
  return unit ? [match[1], unit] : [value, value ? '' : 'Adet'];
}


// A shared, conservative matching rule: keep size, flavour, brand and punctuation intact.
export function learnedCatalog(records) {
  const names = new Map();
  for (const record of [...records].sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||'')))) {
    for (const item of [...(record.learnedProducts||[]),...(record.items||[])]) {
      if (typeof item.name !== 'string' || !item.name.trim()) continue;
      const key = normalize(item.name);
      if (!names.has(key)) names.set(key,{
        id:'learned-'+encodeURIComponent(key),name:item.name.trim(),
        category:'Otomatik eklenen',unit:splitQuantity(item.quantity)[1]||'Adet'
      });
    }
  }
  return [...names.values()];
}
export function buildCatalog(records, changes, seed=initialCatalog) {
  const catalog=new Map(learnedCatalog(records).map(p=>[p.id,p]));
  for (const p of seed) catalog.set(p.id,p);
  for (const {product} of [...changes].sort((a,b)=>a.at.localeCompare(b.at)||a.eventId.localeCompare(b.eventId))) catalog.set(product.id,product);
  // Manual/seed products take priority over automatically learned entries.
  const byName=new Map();
  for (const p of [...catalog.values()].sort((a,b)=>Number(a.id.startsWith('learned-')&&a.category==='Otomatik eklenen')-Number(b.id.startsWith('learned-')&&b.category==='Otomatik eklenen'))) {
    if (!byName.has(normalize(p.name))) byName.set(normalize(p.name),p);
  }
  return [...byName.values()].sort((a,b)=>a.name.localeCompare(b.name,'tr'));
}

export function oneEdit(a,b) {
  if(Math.abs(a.length-b.length)>1)return false;
  if(a.length>b.length)[a,b]=[b,a];
  let edits=0,i=0,j=0;
  while(i<a.length&&j<b.length){
    if(a[i]===b[j]){i++;j++;continue}
    if(++edits>1)return false;
    if(a.length===b.length)i++;
    j++;
  }
  return edits+(b.length-j)===1;
}
