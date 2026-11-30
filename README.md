# Mecitoğlu Grup Catering Web Sitesi

## Yayınlama
Bu klasörün içindeki tüm dosyaları GitHub deposunun ana dizinine yükleyin. Vercel, `main` dalındaki değişiklikleri otomatik yayınlar.

## Son sürüm özellikleri
- Kurumsal ana sayfa ve mobil menü
- 18 il işaretli, tıklanmayan Türkiye hizmet ağı haritası
- Adana Kano Keyfi galerisi, Google Maps ve Google Takvim rezervasyonu
- ISO 9001, ISO 14001, ISO 22000, ISO 45001, TS 13284 ve TÜRKAK alanları
- Haberler ve duyurular bölümü
- E-posta uygulamasını açan kurumsal teklif formu
- Galeri ışık kutusu, animasyonlu sayaçlar ve zaman çizelgesi

## Önemli
Resmî sertifika PDF'leri, belge numaraları ve geçerlilik tarihleri şirket kayıtları doğrulandıktan sonra belge kartlarına eklenmelidir.

## Son sürüm notları
- Haberlerde kurum, işletme veya yeni lokasyon adları paylaşılmaz.
- Türkiye haritasındaki büyük ışıklı noktalar doğrulanmış hizmet illerini temsil eder; küçük parıltılar yalnızca dekoratif ağ efektidir.
- Galeri kategori filtreleri ve mobil hızlı işlem menüsü eklenmiştir.


Güncelleme: Adana Kano Keyfi bölümü aynen korunmuştur; kano fotoğrafları genel Galeri bölümünden kaldırılmıştır.


## Bu sürümde yapılan değişiklikler
- Tüm Kano Rezervasyonu bağlantıları yeni özel rezervasyon sistemine bağlandı.
- Footer bölümüne sade bir Yönetici Girişi bağlantısı eklendi.
- Yönetici paneli: https://mecitoglu-kano-platform.vercel.app/admin/login
- Rezervasyon: https://mecitoglu-kano-platform.vercel.app/rezervasyon

## Memnuniyet sistemi
- Anket: /memnuniyet.html — anonim veya isteğe bağlı iletişim bilgisi
- Yönetim: /yonetim.html — şifre ile erişim, filtreler, kayıt durumu
- Vercel Environment Variables: DATABASE_URL (veya POSTGRES_URL), ADMIN_PASSWORD (en az 16 karakter), ADMIN_SESSION_SECRET (en az 32 karakter). PostgreSQL bağlantısı gerekli. Tablo ilk istekte oluşturulur. Değerler GitHub'a yazılmaz.
- Canlıdan önce veri saklama politikası ve işletme listesi doğrulanmalı; anonim formda hassas veri istenmez.
