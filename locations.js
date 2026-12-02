// Şirket referans portföyünden derlenen işletme seçenekleri.
export const locations = Object.freeze({
  'Adana': ['5 Ocak Devlet Hastanesi','Mercan Gemi Kafe','Mithat Paşa Ortaokulu','Evliya Çelebi Lisesi','Fatma Zehra İmam Hatip Lisesi','Paksoy Lisesi','Çukurova Üniversitesi İletişim Fakültesi','Çukurova Üniversitesi Karadeniz Kafe','Çukurova Üniversitesi Akdeniz Kafe','Tellidere Mercan Pastanesi'],
  'Afyonkarahisar': ['Afyon Kocatepe Üniversitesi ANS Kampüsü','Afyon Kocatepe Üniversitesi Fen-Edebiyat Fakültesi','Afyon Kocatepe Üniversitesi Eğitim Fakültesi','Afyon Kocatepe Üniversitesi İktisadi ve İdari Bilimler Fakültesi','Afyon Kocatepe Üniversitesi Vadi Kafe','Afyon Kocatepe Üniversitesi TÖMER','Afyon Kocatepe Üniversitesi Turizm Fakültesi','Afyon Kocatepe Üniversitesi Güzel Sanatlar Fakültesi','Afyon Kocatepe Üniversitesi Mühendislik Fakültesi','Afyon Kocatepe Üniversitesi Hukuk Fakültesi','Afyon Kocatepe Üniversitesi İlahiyat Fakültesi','Afyon Kocatepe Üniversitesi Karahisar Kampüsü','Recep Tayyip Erdoğan Anadolu Lisesi'],
  'Ankara': ['Gölbaşı Şehit Ahmet Özsoy Devlet Hastanesi','Ankara Üniversitesi Gölbaşı BESYO'],
  'Ardahan': ['Ardahan Devlet Hastanesi'],
  'Balıkesir': ['Balıkesir Devlet Hastanesi','Gönen Devlet Hastanesi','Balıkesir Üniversitesi Turizm Fakültesi'],
  'Bayburt': ['Bayburt Devlet Hastanesi','Bayburt Üniversitesi Sağlık Meslek Yüksekokulu','Bayburt Üniversitesi İktisadi ve İdari Bilimler Fakültesi'],
  'Bilecik': ['Bilecik Eğitim ve Araştırma Hastanesi','Bozüyük Devlet Hastanesi','Bilecik Şeyh Edebali Üniversitesi Öğrenci Otağı','Bilecik Şeyh Edebali Üniversitesi Kampüs Park Kafe'],
  'Bursa': ['Gürsu Şehit Cüneyt Yıldız Devlet Hastanesi','Mudanya Devlet Hastanesi'],
  'Denizli': ['Çivril Devlet Hastanesi'],
  'Erzurum': ['Erzurum Şehir Hastanesi – B Blok','Erzurum Şehir Hastanesi – C Blok','Erzurum Şehir Hastanesi – Bölge','Erzurum Şehir Hastanesi – Acil'],
  'Isparta': ['Süleyman Demirel Üniversitesi Tıp Fakültesi','Süleyman Demirel Üniversitesi Hukuk Fakültesi','Süleyman Demirel Üniversitesi İlahiyat Fakültesi','Süleyman Demirel Üniversitesi Diş Hekimliği Fakültesi'],
  'İstanbul': ['Alibeyköy Otogar – Restoran','Alibeyköy Otogar – Market','Alibeyköy Otogar – Mini Market','İstanbul Bilgi Üniversitesi Kuştepe Kampüsü'],
  'İzmir': ['Aliağa Devlet Hastanesi','Kemalpaşa Devlet Hastanesi'],
  'Kayseri': ['Develi Devlet Hastanesi'],
  'Konya': ['Akşehir Devlet Hastanesi'],
  'Kütahya': ['Kütahya Belediyesi Yedigöller Parkı','Simav Doç. Dr. İsmail Karakuyu Devlet Hastanesi','Kütahya Sağlık Bilimleri Üniversitesi Sağlık Meslek Yüksekokulu'],
  'Mersin': ['Toros Devlet Hastanesi','Mezitli Ortaokulu'],
  'Tokat': ['Turhal Devlet Hastanesi']
});
export const validLocation = (city,branch) => Object.hasOwn(locations,city) && locations[city].includes(branch);
