# 📺 Dijital Okul Panosu (16:9 Kiosk & Yönetim Sistemi)

Okul koridor TV'leri ve akıllı tahtalar için tasarlanmış, harici sunucu veya ücretli abonelik gerektirmeyen, tamamen yerel çalışan **açık kaynaklı 16:9 Dijital Okul ve Duyuru Panosu**.

Bilsa ders programı, nöbet çizelgesi, e-Okul öğrenci doğum günü listesi, okul kitap okuma listesi ve `*.meb.k12.tr` okul web sitesi haber/duyuruları ile doğrudan uyumludur; kod yazmadan herhangi bir okula 5 dakikada uyarlanabilir.

> **Demo Veri Notu:** Bu depodaki okul adı (**Atatürk Anadolu Lisesi — Ankara**), okul logosu, örnek ders programı, nöbet listesi, doğum günü listesi ve demo duyuruların tamamı **kurgusaldır**; hiçbir gerçek öğrenci, öğretmen veya kuruma ait kişisel veri içermez.

---

## ✨ Öne Çıkan Özellikler

- **16:9 Tam Ekran Kiosk Bento Grid:** Taşmasız, 3–5 metreden kolayca okunabilen 3 sütunlu kurumsal yerleşim.
- **Akıllı Zil ve Canlı Ders Motoru:** Bilsa Excel dosyasından Pzt–Per ve Cuma zil saatlerini otomatik okur; 25 dk ve üzeri araları otomatik **Öğle Arası** algılar; ders, teneffüs, öğle arası ve hafta sonu geri sayımlarını canlı gösterir.
- **Şu An Dersler (Otomatik Sayfalama):** Tüm şubelerin o anki dersini, öğretmenini ve sıradaki farklı dersini 8'li kartlar halinde otomatik sayfalar.
- **Dönüşümlü Sağ Üst Kart — Bugünün Nöbetçileri ↔ Bugünün Kitap Tavsiyesi:** Nöbetçi Müdür Yardımcısı ve kat nöbetçileri ile yıl içi güne göre seçilen tek parça sade **Bugünün Kitap Tavsiyesi** ekranı arasında yumuşak geçişle döner (manuel `••` geçişi + *Dönüşümlü / Sadece Hafta Sonu / Kapalı* modları).
- **Dönüşümlü Orta Alt Kart — Önemli Günler & Geri Sayım ↔ MEB Belirli Gün ve Haftalar:** Tarihi geçen hedefleri otomatik gizler, sabitlenmiş (pinned) YKS gibi hedefleri korur ve MEB çizelgesindeki belirli gün/haftalarla dönüşümlü çalışır.
- **Dönüşümlü Sağ Alt Kart — İyi Ki Doğdun! ↔ Günün Sözü:** O gün doğan öğrencileri kutlar ve seçkin özdeyişlerle yumuşak geçişle dönüşür.
- **Duyuru & Afiş Vitrini + MEB Web Çekici:** `text`, `stacked` (yatay haber), `split` ve `poster` slayt düzenleri; okulun `*.meb.k12.tr` Haberler / Duyurular sayfalarından tek tıkla başlık, özet ve görsel aktarımı.
- **Koyu Kurumsal & Açık (Gündüz) Tema:** Güneş alan koridorlar için yüksek kontrastlı Açık Tema ve loş ortamlar için Koyu Cam Tema arasında sayfa yenilenmeden anında geçiş.
- **PIN Korumalı Yönetici Paneli (`admin.html`):** Tuzlanmış SHA-256 PIN doğrulaması, Bearer token oturumu, aynı okul ağından (LAN) uzaktan yönetim, otomatik `backups/` yedekleme ve hatalı Excel yüklemelerinde geri alma (rollback) koruması.
- **7/24 TV Koruma & Çevrimdışı Dayanıklılık:** İnternet kesilse bile tüm yerel içerikler çalışır; 15 dakikada bir ±2 px ekran yanma (burn-in) koruması, tam ekranda imleç gizleme ve Wake Lock desteği içerir.

---

## 🚀 Hızlı Kurulum (Windows)

### Gereksinimler
- **Python 3.10+** ([python.org/downloads](https://www.python.org/downloads/) — kurulumda **"Add Python to PATH"** kutusunu işaretleyin).
- **Google Chrome** veya **Microsoft Edge** (Kiosk tam ekran görünümü için).

### Adım Adım Başlatma
1. Depoyu indirin veya klonlayın:
   ```bash
   git clone https://github.com/KULLANICI_ADINIZ/dijital-okul-panosu.git
   cd dijital-okul-panosu
   ```
2. Gerekli Excel kütüphanelerini (`pandas`, `xlrd`, `openpyxl`) tek tıkla kurun:
   - **`kurulum.bat`** dosyasına çift tıklayın (veya terminalde `py -m pip install -r requirements.txt` çalıştırın).
3. Panoyu başlatın:
   - **Koridor TV / Tam Ekran Kiosk için:** **`baslat_kiosk.bat`** dosyasına çift tıklayın.
   - **Sunucuyu konsolda görmek ve okul ağı IP'sini öğrenmek için:** **`baslat_sunucu.bat`** dosyasına çift tıklayın (`http://localhost:8080`).
   - **Durdurmak için:** **`durdur_pano.bat`** dosyasını çalıştırın.

---

## 🔐 Yönetici Paneli ve Kullanım Kılavuzu

- **Canlı Pano:** `http://localhost:8080`
- **Yönetici Paneli:** `http://localhost:8080/admin.html`
- **Ayrıntılı Kullanım Kılavuzu:** `http://localhost:8080/kilavuz.html`
- **İlk Kurulum Varsayılan PIN:** `1234`

> İlk çalıştırmada sunucu `data/auth.json` dosyasını otomatik olarak `1234` PIN koduyla (tuzlanmış SHA-256 özeti olarak) oluşturur. Giriş yaptıktan sonra **Ayarlar & Güvenlik** sekmesinden PIN kodunu hemen değiştirmeniz önerilir. PIN unutulursa sunucuyu durdurup `data/auth.json` dosyasını silmeniz ve sunucuyu yeniden başlatmanız yeterlidir.

---

## 🏫 Kendi Okulunuza 5 Dakikada Uyarlama

Kod düzenlemeden tüm kurumsal kimliği Yönetici Panelinden değiştirebilirsiniz:

1. **`http://localhost:8080/admin.html`** adresine `1234` ile giriş yapın.
2. **⚙️ Ayarlar & Güvenlik** sekmesinden:
   - Okul Adı, Alt Başlık (`T.C. MİLLÎ EĞİTİM BAKANLIĞI • İL`), Şehir ve Enlem/Boylam (hava durumu) bilgilerini kaydedin.
   - Sağdaki **Kurumsal Logolar** alanından kendi okul logonuzu yükleyin (önceki logo otomatik yedeklenir).
   - Okulunuzun `*.meb.k12.tr` Haberler ve Duyurular liste bağlantılarını kaydedin.
   - Dilerseniz **Koyu** veya **Açık / Gündüz** temasını ve kart dönüşüm sürelerini seçin.
3. **📊 Excel & Senkronizasyon** sekmesinden okulunuzun 4 Excel dosyasını yükleyin:
   - **Sınıfların Ders Programı:** Bilsa Haftalık Ders Dağıtımından Excel (`.xls`/`.xlsx`)
   - **Haftalık Nöbet Çizelgesi:** Bilsa Haftalık Ders Dağıtımından Excel (`.xls`/`.xlsx`)
   - **e-Okul Doğum Tarihi Listesi:** e-Okul → Raporlar → *"Sadece Veri (Excel)"*
   - **Kitap Okuma Listesi:** `Sıra No`, `Kitap İsmi`, `Yazar İsmi`, `Yayınevi` sütunlu Excel (`.xlsx`/`.xls`)
4. **📢 Duyurular & Afişler** sekmesinden kendi duyurularınızı ekleyin veya **MEB Okul Web Sitesinden İçerik Çek** ile okul sitenizdeki haberleri tek tıkla panoya aktarın.

---

## 📁 Proje Klasör Yapısı

```text
├── index.html                   # 16:9 Canlı Dijital Pano
├── admin.html                   # PIN korumalı Yönetici Paneli
├── kilavuz.html                 # İdareci & öğretmen kullanım kılavuzu
├── pano_sunucu.py               # Sıfır harici bağımlılıklı yerel HTTP + REST API sunucusu
├── veri_guncelle.py             # Bilsa / e-Okul / Kitap Listesi Excel -> JSON dönüştürücü
├── kurulum.bat                  # Python paket kurucu
├── baslat_kiosk.bat             # Sunucu + Chrome/Edge tam ekran Kiosk başlatıcı
├── baslat_sunucu.bat            # Konsol sunucu başlatıcı
├── durdur_pano.bat              # Port 8080 sunucu durdurucu
├── verileri_guncelle.bat        # Hızlı Excel senkronizasyon kısayolu
├── assets/                      # CSS, JS, kurumsal SVG logo ve örnek afişler
├── data/                        # Canlı JSON veri katmanı
├── sinifların ders programi/    # Örnek Bilsa ders programı (.xlsx)
├── nobet/                       # Örnek Bilsa nöbet çizelgesi (.xlsx)
├── doğum tarihi ve yas/         # Örnek e-Okul doğum tarihi listesi (.xlsx)
└── Kitap Listesi/               # Örnek okul kitap okuma listesi (.xlsx)
```

---

## 📄 Lisans

Bu proje **MIT Lisansı** ile lisanslanmıştır. Ayrıntılar için [LICENSE](LICENSE) dosyasına bakabilirsiniz. Tüm okullar ücretsiz olarak kullanabilir, uyarlayabilir ve paylaşabilir.
