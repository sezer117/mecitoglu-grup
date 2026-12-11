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

function normalize(value) {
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
  for (const product of catalog) {
    const search = normalize(product.name);
    if (search.startsWith(query)) prefixes.push(product);
    else if (query.length > 1 && search.includes(query)) partial.push(product);
  }
  return prefixes.concat(partial).slice(0, 10);
}

export function splitQuantity(value = '') {
  const match = /^(\S+)\s+(.+)$/.exec(value);
  const unit = match && units.find(entry => normalize(entry) === normalize(match[2]));
  return unit ? [match[1], unit] : [value, value ? '' : 'Adet'];
}
