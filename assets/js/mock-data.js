/**
 * ============================================================================
 * ATATÜRK ANADOLU LİSESİ — DİJİTAL PANO
 * YEDEK ÖRNEK VERİLER (MOCK DATA)
 * ============================================================================
 * NOT (Aşama 2 Geçişi):
 * Bu dosya yalnızca Aşama 1 arayüz ve motor doğrulaması içindir.
 * Aşama 2'de mevcut Excel klasörlerinden ("sinifların ders programi", "nobet",
 * "doğum tarihi ve yas") üretilecek gerçek JSON dosyaları `app.js` içindeki
 * `DataProvider.load()` üzerinden aynı şema ile yüklenecektir.
 */

(function attachMockData(global) {
  'use strict';

  /**
   * 24 şube (9-A'dan 12-G'ye kadar, her sayfada 8 sınıf -> 3 dengeli sayfa)
   * Her sınıf için 1..8. ders saatlerinin örnek ders/öğretmen eşleşmesini üretir.
   * Aşama 2'de her sınıfın haftanın 5 günü x 8 ders gerçek programı JSON'dan gelecektir.
   */
  const CLASS_NAMES = [
    '9-A', '9-B', '9-C', '9-D', '9-E', '9-F',
    '10-A', '10-B', '10-C', '10-D', '10-E', '10-F',
    '11-A', '11-B', '11-C', '11-D', '11-E', '11-F',
    '12-A', '12-B', '12-C', '12-D', '12-E', '12-G'
  ];

  // Gerçekçi Anadolu Lisesi branş & öğretmen havuzu (örnek veriler)
  const LESSON_POOL_BY_GRADE = {
    9: [
      { subject: 'Matematik', teacher: 'Ahmet Yılmaz' },
      { subject: 'Türk Dili ve Ed.', teacher: 'Zeynep Kaya' },
      { subject: 'Fizik', teacher: 'Murat Demir' },
      { subject: 'Kimya', teacher: 'Selin Arslan' },
      { subject: 'Biyoloji', teacher: 'Hakan Çelik' },
      { subject: 'İngilizce', teacher: 'Elif Şahin' },
      { subject: 'Tarih', teacher: 'Mustafa Aydın' },
      { subject: 'Coğrafya', teacher: 'Fatma Özkan' },
      { subject: 'Beden Eğitimi', teacher: 'Emre Yıldız' },
      { subject: 'Almanca', teacher: 'Ayşe Aksoy' }
    ],
    10: [
      { subject: 'Matematik', teacher: 'Mehmet Koç' },
      { subject: 'Türk Dili ve Ed.', teacher: 'Hatice Polat' },
      { subject: 'Fizik', teacher: 'İbrahim Yavuz' },
      { subject: 'Kimya', teacher: 'Derya Korkmaz' },
      { subject: 'Biyoloji', teacher: 'Osman Kurt' },
      { subject: 'Felsefe', teacher: 'Gülşen Arslan' },
      { subject: 'Tarih', teacher: 'Serkan Doğan' },
      { subject: 'İngilizce', teacher: 'Burcu Acar' },
      { subject: 'Coğrafya', teacher: 'Yusuf Karaca' },
      { subject: 'Din Kültürü', teacher: 'Ramazan Taş' }
    ],
    11: [
      { subject: 'İleri Matematik', teacher: 'Kemal Öztürk' },
      { subject: 'Türk Dili ve Ed.', teacher: 'Sema Güneş' },
      { subject: 'Fizik', teacher: 'Ali Rıza Tekin' },
      { subject: 'Kimya', teacher: 'Nihan Bulut' },
      { subject: 'Biyoloji', teacher: 'Volkan Keskin' },
      { subject: 'İngilizce', teacher: 'Merve Aslan' },
      { subject: 'Tarih', teacher: 'Cemal Yalçın' },
      { subject: 'Felsefe', teacher: 'Sibel Eren' },
      { subject: 'Seç. Coğrafya', teacher: 'Ömer Faruk Çetin' },
      { subject: 'Rehberlik', teacher: 'Esra Kılıç' }
    ],
    12: [
      { subject: 'Matematik (AYT)', teacher: 'Orhan Uslu' },
      { subject: 'Türk Dili ve Ed.', teacher: 'Nesrin Aktaş' },
      { subject: 'Fizik (AYT)', teacher: 'Turgut Şimşek' },
      { subject: 'Kimya (AYT)', teacher: 'Pınar Kaplan' },
      { subject: 'Biyoloji (AYT)', teacher: 'Bülent Sarı' },
      { subject: 'T.C. İnkılap Tarihi', teacher: 'Veli Çakır' },
      { subject: 'İngilizce', teacher: 'Gamze Yüksel' },
      { subject: 'Seç. Matematik', teacher: 'Ferhat Turan' },
      { subject: 'Din Kültürü', teacher: 'İsmail Özdemir' },
      { subject: 'Görsel Sanatlar', teacher: 'Tuğba Bayram' }
    ]
  };

  /**
   * Her sınıf ve haftanın 5 günü (1=Pzt .. 5=Cuma) için 8 derslik tutarlı örnek program oluşturur.
   */
  function buildMockClassSchedules() {
    const schedules = [];

    CLASS_NAMES.forEach((className, classIdx) => {
      const grade = parseInt(className.split('-')[0], 10);
      const pool = LESSON_POOL_BY_GRADE[grade] || LESSON_POOL_BY_GRADE[9];
      const days = {};

      for (let day = 1; day <= 5; day++) {
        const dayPeriods = {};
        for (let period = 1; period <= 8; period++) {
          // Aynı dersin art arda blok (2 saat) gelme hissini veren deterministik dağılım
          const blockSlot = Math.floor((period - 1) / 2);
          const poolIndex = (classIdx * 3 + day * 2 + blockSlot * 2 + (period % 3 === 0 ? 1 : 0)) % pool.length;
          dayPeriods[period] = {
            subject: pool[poolIndex].subject,
            teacher: pool[poolIndex].teacher
          };
        }
        days[day] = dayPeriods;
      }

      schedules.push({
        className,
        grade,
        days
      });
    });

    return schedules;
  }

  /**
   * Okulun gerçek zil saatleri (Pazartesi–Perşembe ve Cuma)
   */
  const BELL_SCHEDULE = {
    // Pazartesi (1), Salı (2), Çarşamba (3), Perşembe (4)
    monThu: [
      { type: 'lesson', period: 1, label: '1. DERS', start: '08:30', end: '09:10' },
      { type: 'recess', nextPeriod: 2, label: 'TENEFFÜS', start: '09:10', end: '09:25' },
      { type: 'lesson', period: 2, label: '2. DERS', start: '09:25', end: '10:05' },
      { type: 'recess', nextPeriod: 3, label: 'TENEFFÜS', start: '10:05', end: '10:15' },
      { type: 'lesson', period: 3, label: '3. DERS', start: '10:15', end: '10:55' },
      { type: 'recess', nextPeriod: 4, label: 'TENEFFÜS', start: '10:55', end: '11:05' },
      { type: 'lesson', period: 4, label: '4. DERS', start: '11:05', end: '11:45' },
      { type: 'recess', nextPeriod: 5, label: 'TENEFFÜS', start: '11:45', end: '11:50' },
      { type: 'lesson', period: 5, label: '5. DERS', start: '11:50', end: '12:30' },
      { type: 'lunch',  nextPeriod: 6, label: 'ÖĞLE ARASI', start: '12:30', end: '13:30' },
      { type: 'lesson', period: 6, label: '6. DERS', start: '13:30', end: '14:10' },
      { type: 'recess', nextPeriod: 7, label: 'TENEFFÜS', start: '14:10', end: '14:20' },
      { type: 'lesson', period: 7, label: '7. DERS', start: '14:20', end: '15:00' },
      { type: 'recess', nextPeriod: 8, label: 'TENEFFÜS', start: '15:00', end: '15:10' },
      { type: 'lesson', period: 8, label: '8. DERS', start: '15:10', end: '15:50' }
    ],
    // Cuma (5) — Öğle arası 12:30–13:40, son ders 16:00
    friday: [
      { type: 'lesson', period: 1, label: '1. DERS', start: '08:30', end: '09:10' },
      { type: 'recess', nextPeriod: 2, label: 'TENEFFÜS', start: '09:10', end: '09:25' },
      { type: 'lesson', period: 2, label: '2. DERS', start: '09:25', end: '10:05' },
      { type: 'recess', nextPeriod: 3, label: 'TENEFFÜS', start: '10:05', end: '10:15' },
      { type: 'lesson', period: 3, label: '3. DERS', start: '10:15', end: '10:55' },
      { type: 'recess', nextPeriod: 4, label: 'TENEFFÜS', start: '10:55', end: '11:05' },
      { type: 'lesson', period: 4, label: '4. DERS', start: '11:05', end: '11:45' },
      { type: 'recess', nextPeriod: 5, label: 'TENEFFÜS', start: '11:45', end: '11:50' },
      { type: 'lesson', period: 5, label: '5. DERS', start: '11:50', end: '12:30' },
      { type: 'lunch',  nextPeriod: 6, label: 'ÖĞLE ARASI', start: '12:30', end: '13:40' },
      { type: 'lesson', period: 6, label: '6. DERS', start: '13:40', end: '14:20' },
      { type: 'recess', nextPeriod: 7, label: 'TENEFFÜS', start: '14:20', end: '14:30' },
      { type: 'lesson', period: 7, label: '7. DERS', start: '14:30', end: '15:10' },
      { type: 'recess', nextPeriod: 8, label: 'TENEFFÜS', start: '15:10', end: '15:20' },
      { type: 'lesson', period: 8, label: '8. DERS', start: '15:20', end: '16:00' }
    ]
  };

  /**
   * Ana Mock Veri Nesnesi
   */
  global.MOCK_BOARD_DATA = {
    school: {
      name: 'ATATÜRK ANADOLU LİSESİ',
      subtitle: 'T.C. MİLLÎ EĞİTİM BAKANLIĞI • ANKARA',
      academicYear: '2026 – 2027 Eğitim Yılı',
      city: 'Ankara',
      coords: { lat: 39.9334, lon: 32.8597 }
    },

    bellSchedule: BELL_SCHEDULE,

    // Sol sütun: 24 sınıf x 5 gün x 8 ders
    classes: buildMockClassSchedules(),

    // Orta üst: 3 şık duyuru slaytı (ÖNEMLİ, ETKİNLİK, BAŞARI)
    announcements: [
      {
        id: 'ann-1',
        badgeType: 'important',
        badgeText: 'ÖNEMLİ',
        date: '30 Aralık 2026',
        title: '1. Dönem 2. Ortak Yazılı Sınav Takvimi ve Ders Çalışma Düzeni',
        summary:
          'Tüm sınıf düzeylerinde 2. yazılı sınavlar 4 Ocak Pazartesi günü başlayacaktır. Öğrencilerimizin sınav salon listelerini kat panolarından kontrol etmeleri ve sınav saatinden 10 dakika önce sınıflarında hazır bulunmaları gerekmektedir.',
        highlights: [
          'Başlangıç: 4 Ocak 2027 Pazartesi',
          'Kütüphane Etüt: 16:00 – 17:30',
          'Kimlik / Öğrenci Kartı Zorunlu'
        ],
        source: 'Okul Müdürlüğü',
        location: 'Tüm Sınıflar & Z-Kütüphane'
      },
      {
        id: 'ann-2',
        badgeType: 'event',
        badgeText: 'ETKİNLİK',
        date: '12 Ocak 2027',
        title: 'TÜBİTAK 4006 Bilim Fuarı ve Kültür-Sanat Proje Başvuruları',
        summary:
          'Fen bilimleri, yazılım, robotik, tarih ve edebiyat alanlarında özgün projelerini sergilemek isteyen öğrencilerimiz danışman öğretmenleriyle birlikte proje özet formlarını teslim edebilirler.',
        highlights: [
          'Son Başvuru: 12 Ocak Salı',
          'Danışman Onayı Gerekli',
          'Bilim & Teknoloji Kulübü'
        ],
        source: 'Proje Koordinasyon Kurulu',
        location: 'Konferans Salonu & Laboratuvar'
      },
      {
        id: 'ann-3',
        badgeType: 'success',
        badgeText: 'BAŞARI',
        date: '28 Aralık 2026',
        title: 'Ankara Okul Sporları Genç Erkekler Voleybol İl Birinciliği!',
        summary:
          'Okulumuz voleybol takımı, Ankara genelinde düzenlenen liseler arası turnuvada tüm müsabakalarını kazanarak İl 1.\'si oldu ve bölge finallerinde ilimizi temsil etme hakkı kazandı. Sporcularımızı ve beden eğitimi zümremizi kutluyoruz.',
        highlights: [
          'Ankara İl Şampiyonu',
          'Bölge Finalleri: Şubat 2027',
          'Tebrikler AAL!'
        ],
        source: 'Beden Eğitimi ve Spor Zümresi',
        location: 'Ankara Gençlik Spor Salonu'
      }
    ],

    // Orta alt: Önemli Günler & Dinamik Geri Sayım
    countdowns: [
      {
        id: 'cd-karne',
        title: '1. Dönem Sonu / Karne',
        targetDate: '2027-01-15',
        accent: 'cyan'
      },
      {
        id: 'cd-aratatil',
        title: '2. Dönem Ara Tatil',
        targetDate: '2027-03-19',
        accent: 'amber'
      },
      {
        id: 'cd-yks',
        title: 'YKS 2027 (TYT - AYT)',
        targetDate: '2027-06-19',
        accent: 'red'
      }
    ],

    // Sağ üst: Haftanın günlerine göre nöbetçi müdür yardımcısı ve 6 nöbet yeri
    dutiesByDay: {
      1: {
        vicePrincipal: 'Mustafa Karahan',
        locations: [
          { area: 'Bahçe', teacher: 'Emre Yıldız' },
          { area: 'Zemin', teacher: 'Zeynep Kaya' },
          { area: '1. Kat', teacher: 'Ahmet Yılmaz' },
          { area: '2. Kat', teacher: 'Selin Arslan' },
          { area: '3. Kat', teacher: 'Hakan Çelik' },
          { area: 'Ek Bina', teacher: 'Elif Şahin' }
        ]
      },
      2: {
        vicePrincipal: 'Ayşe Nur Demirtaş',
        locations: [
          { area: 'Bahçe', teacher: 'Serkan Doğan' },
          { area: 'Zemin', teacher: 'Hatice Polat' },
          { area: '1. Kat', teacher: 'Mehmet Koç' },
          { area: '2. Kat', teacher: 'Derya Korkmaz' },
          { area: '3. Kat', teacher: 'İbrahim Yavuz' },
          { area: 'Ek Bina', teacher: 'Burcu Acar' }
        ]
      },
      3: {
        vicePrincipal: 'Mustafa Karahan',
        locations: [
          { area: 'Bahçe', teacher: 'Volkan Keskin' },
          { area: 'Zemin', teacher: 'Sema Güneş' },
          { area: '1. Kat', teacher: 'Kemal Öztürk' },
          { area: '2. Kat', teacher: 'Nihan Bulut' },
          { area: '3. Kat', teacher: 'Ali Rıza Tekin' },
          { area: 'Ek Bina', teacher: 'Merve Aslan' }
        ]
      },
      4: {
        vicePrincipal: 'Mehmet Emin Özcan',
        locations: [
          { area: 'Bahçe', teacher: 'Turgut Şimşek' },
          { area: 'Zemin', teacher: 'Nesrin Aktaş' },
          { area: '1. Kat', teacher: 'Orhan Uslu' },
          { area: '2. Kat', teacher: 'Pınar Kaplan' },
          { area: '3. Kat', teacher: 'Bülent Sarı' },
          { area: 'Ek Bina', teacher: 'Gamze Yüksel' }
        ]
      },
      5: {
        vicePrincipal: 'Ayşe Nur Demirtaş',
        locations: [
          { area: 'Bahçe', teacher: 'Veli Çakır' },
          { area: 'Zemin', teacher: 'Fatma Özkan' },
          { area: '1. Kat', teacher: 'Murat Demir' },
          { area: '2. Kat', teacher: 'Gülşen Arslan' },
          { area: '3. Kat', teacher: 'Osman Kurt' },
          { area: 'Ek Bina', teacher: 'Ferhat Turan' }
        ]
      }
    },

    // Sağ alt: Bugün doğan örnek öğrenciler
    birthdays: [
      { name: 'Zeynep Arslan', className: '10-C' },
      { name: 'Emirhan Kaya', className: '11-A' },
      { name: 'Elif Nur Demir', className: '9-D' }
    ],

    // Alt bar: Akıcı kayan duyuru bandı
    tickerMessages: [
      '1. Dönem 2. Ortak Yazılı Sınavları 4 Ocak 2027 Pazartesi günü başlayacaktır; tüm öğrencilerimize başarılar dileriz.',
      '12. sınıf TYT-AYT deneme sınavı Cuma günü 13:40\'ta gerçekleştirilecektir.',
      'Z-Kütüphanemiz hafta içi her gün 08:30 – 17:30 saatleri arasında sessiz çalışma alanı olarak açıktır.',
      'TÜBİTAK 4006 Bilim Fuarı proje öneri formlarının teslimi için son tarih 12 Ocak Salı günüdür.',
      'Okul bahçesi ve koridorlarda temizlik ve düzen konusunda hassasiyet gösteren tüm öğrencilerimize teşekkür ederiz.',
      'Cuma günleri öğle arası 12:30 – 13:40, 8. ders bitiş saati 16:00 olarak uygulanmaktadır.'
    ]
  };
})(window);
