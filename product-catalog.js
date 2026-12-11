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
  "Çorba kasesi",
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

const index = products.map(name => ({name, search: normalize(name)}));

export function findProducts(value) {
  const query = normalize(value);
  if (!query) return [];

  const prefixes = [];
  const partial = [];
  for (const {name, search} of index) {
    if (search.startsWith(query)) prefixes.push(name);
    else if (query.length > 1 && search.includes(query)) partial.push(name);
  }
  return prefixes.concat(partial).slice(0, 10);
}
