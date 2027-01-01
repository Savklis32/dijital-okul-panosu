/**
 * ============================================================================
 * ATATÜRK ANADOLU LİSESİ — DİJİTAL PANO MOTORU
 * ============================================================================
 * Sorumluluklar:
 * 1. Tam JSON Veri Katmanı (`data/*.json`):
 *    - settings.json, announcements.json, countdowns.json, ticker.json, quotes.json
 *    - schedule.json, duties.json, birthdays.json
 *    - mock-data.js yalnızca JSON okunamazsa son çare yedek (fallback) olarak kullanılır.
 * 2. Duyuru & Afiş Slayt Motoru: `text` / `split` / `poster` düzenleri, tarih aralığı
 *    filtreleme (`startDate`–`endDate`), slayta özel süre (`durationSec`), görsel hata
 *    durumunda otomatik `text` yedeği ve boş durum kurumsal karşılama kartı.
 * 3. Akıllı Geri Sayım Motoru: Geçmiş etkinlikleri gizler, yaklaşanları sıralar,
 *    ilk 3'ü gösterir, 0 gün için parlak "BUGÜN!", 1–7 gün için vurgu uygular.
 * 4. Doğum Günü Köşesi & "Günün Sözü": Doğum günü varsa sayfalamalı gösterim,
 *    0 öğrenci varsa "Günün Sözü" başlığıyla `data/quotes.json` özdeyişi.
 * 5. Kesintisiz Kayan Yazı Bandı (`ticker.json` + `highlight` + `speedSec`).
 * 6. Arka Planda Otomatik Veri Yenileme (Auto-Polling) & Gece Yarısı Tazeleme.
 */

(function initDigitalBoard() {
  'use strict';

  /* ==================== SABİTLER & TÜRKÇE TAKVİM ==================== */
  const TURKISH_MONTHS = [
    'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
    'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
  ];

  const TURKISH_DAYS = [
    'Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'
  ];

  const FALLBACK_QUOTES = [
    { text: 'Hayatta en hakiki mürşit ilimdir, fendir.', author: 'Mustafa Kemal Atatürk' },
    { text: 'Bütün ümidim gençliktedir.', author: 'Mustafa Kemal Atatürk' }
  ];

  const ICONS = {
    cake: `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"></path>
        <path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"></path>
        <path d="M2 21h20"></path>
        <path d="M7 8v3M12 8v3M17 8v3"></path>
        <path d="M7 4h.01M12 4h.01M17 4h.01"></path>
      </svg>`,
    quote: `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z"></path>
        <path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"></path>
      </svg>`,
    calendar: `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2"></rect>
        <line x1="16" y1="2" x2="16" y2="6"></line>
        <line x1="8" y1="2" x2="8" y2="6"></line>
        <line x1="3" y1="10" x2="21" y2="10"></line>
      </svg>`,
    specialDays: `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2"></rect>
        <line x1="16" y1="2" x2="16" y2="6"></line>
        <line x1="8" y1="2" x2="8" y2="6"></line>
        <line x1="3" y1="10" x2="21" y2="10"></line>
        <polygon points="12 12.6 13.05 14.7 15.35 15.05 13.68 16.65 14.08 18.95 12 17.85 9.92 18.95 10.32 16.65 8.65 15.05 10.95 14.7 12 12.6"></polygon>
      </svg>`,
    shield: `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
        <path d="m9 12 2 2 4-4"></path>
      </svg>`,
    bookOpen: `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
      </svg>`
  };

  const CONFIG = {
    LESSONS_PER_PAGE: 8,               // 19-22 sınıf -> sayfa başı 8 sınıf
    LESSON_PAGE_INTERVAL_MS: 8000,     // settings.json'dan güncellenebilir
    BIRTHDAYS_PER_PAGE: 4,             // 4'ten fazla doğum günü varsa sayfalama
    BIRTHDAY_PAGE_INTERVAL_MS: 6000,   // 6 saniyede bir doğum günü sayfa geçişi
    QUOTE_ALTERNATE_SEC: 10,           // settings.json (quoteAlternateSec) ile güncellenir
    SPECIAL_DAYS_ALTERNATE_SEC: 10,    // settings.json (specialDaysAlternateSec) ile güncellenir
    BOOK_ALTERNATE_SEC: 10,            // settings.json (bookAlternateSec) ile güncellenir
    DEFAULT_SLIDE_SEC: 9,              // announcements.json'dan güncellenebilir
    CONTENT_POLL_SEC: 60,              // settings.json (autoRefreshSec) ile güncellenir
    CORE_DATA_POLL_MS: 60 * 1000,      // Arka planda schedule/duties/birthdays tazeleme
    LUNCH_THRESHOLD_MIN: 25,           // >= 25 dk ders arası otomatik ÖĞLE ARASI sayılır
    WEATHER_REFRESH_MS: 15 * 60 * 1000,// 15 dakikada bir hava durumu güncellemesi
    WEATHER_CACHE_MAX_MS: 6 * 3600 * 1000, // Çevrimdışı durumda maks. 6 saatlik hava önbelleği
    PIXEL_SHIFT_MS: 15 * 60 * 1000,    // 15 dakikada bir ±2px TV ekran yanma koruması
    CURSOR_HIDE_MS: 5000               // Tam ekranda 5 sn hareketsizlikte imleç gizle
  };

  const WEATHER_CACHE_KEY = 'aal_weather_cache_v1';

  /* mock-data.js yüklenemese dahi panonun çökmeden çalışmasını sağlayan gömülü minimal yedek */
  const DEFAULT_FALLBACK_BOARD_DATA = {
    school: {
      name: 'ATATÜRK ANADOLU LİSESİ',
      subtitle: 'T.C. MİLLÎ EĞİTİM BAKANLIĞI • ANKARA',
      academicYear: '2026 – 2027 Eğitim Yılı',
      city: 'Ankara',
      coords: { lat: 39.9334, lon: 32.8597 }
    },
    bellSchedule: {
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
        { type: 'lunch', nextPeriod: 6, label: 'ÖĞLE ARASI', start: '12:30', end: '13:30' },
        { type: 'lesson', period: 6, label: '6. DERS', start: '13:30', end: '14:10' },
        { type: 'recess', nextPeriod: 7, label: 'TENEFFÜS', start: '14:10', end: '14:20' },
        { type: 'lesson', period: 7, label: '7. DERS', start: '14:20', end: '15:00' },
        { type: 'recess', nextPeriod: 8, label: 'TENEFFÜS', start: '15:00', end: '15:10' },
        { type: 'lesson', period: 8, label: '8. DERS', start: '15:10', end: '15:50' }
      ],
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
        { type: 'lunch', nextPeriod: 6, label: 'ÖĞLE ARASI', start: '12:30', end: '13:40' },
        { type: 'lesson', period: 6, label: '6. DERS', start: '13:40', end: '14:20' },
        { type: 'recess', nextPeriod: 7, label: 'TENEFFÜS', start: '14:20', end: '14:30' },
        { type: 'lesson', period: 7, label: '7. DERS', start: '14:30', end: '15:10' },
        { type: 'recess', nextPeriod: 8, label: 'TENEFFÜS', start: '15:10', end: '15:20' },
        { type: 'lesson', period: 8, label: '8. DERS', start: '15:20', end: '16:00' }
      ]
    },
    classes: [],
    announcements: [],
    countdowns: [],
    dutiesByDay: {},
    birthdays: [],
    tickerMessages: []
  };

  function getFallbackBoardData() {
    const ext = window.MOCK_BOARD_DATA;
    if (!ext || typeof ext !== 'object') return DEFAULT_FALLBACK_BOARD_DATA;
    return {
      ...DEFAULT_FALLBACK_BOARD_DATA,
      ...ext,
      school: {
        ...DEFAULT_FALLBACK_BOARD_DATA.school,
        ...(ext.school || {}),
        coords: {
          ...DEFAULT_FALLBACK_BOARD_DATA.school.coords,
          ...(ext.school?.coords || {})
        }
      },
      bellSchedule: ext.bellSchedule || DEFAULT_FALLBACK_BOARD_DATA.bellSchedule
    };
  }

  /* ==================== JSON FETCH & FALLBACK YARDIMCILARI ==================== */
  async function fetchJsonSafe(url, label) {
    try {
      const bustUrl = `${url}?t=${Date.now()}`;
      const res = await fetch(bustUrl, { cache: 'no-store' });
      if (!res.ok) {
        console.warn(`[Dijital Pano] ${label} yüklenemedi (HTTP ${res.status}); yedek veri kullanılacak.`);
        return null;
      }
      return await res.json();
    } catch (err) {
      console.warn(`[Dijital Pano] ${label} okunamadı (${err.message}); yedek veri kullanılacak.`);
      return null;
    }
  }

  function extractBooksList(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    if (Array.isArray(raw.items)) return raw.items;
    if (Array.isArray(raw.books)) return raw.books;
    if (raw.data && Array.isArray(raw.data.items)) return raw.data.items;
    if (raw.data && Array.isArray(raw.data.books)) return raw.data.books;
    return [];
  }

  function normalizeMockSchedule(mockClasses) {
    return (mockClasses || []).map((cls) => {
      const normalizedDays = {};
      for (let d = 1; d <= 5; d++) {
        const dayObj = cls.days[d] || {};
        const arr = [];
        for (let p = 1; p <= 8; p++) {
          const slot = dayObj[p] || { subject: 'Boş Ders', teacher: '—' };
          arr.push({ period: p, code: '', subject: slot.subject, teacher: slot.teacher });
        }
        normalizedDays[String(d)] = arr;
      }
      return { name: cls.className, grade: cls.grade, homeroomTeacher: '', days: normalizedDays };
    });
  }

  function normalizeMockDuties(mockDutiesByDay) {
    const days = {};
    Object.keys(mockDutiesByDay || {}).forEach((k) => {
      const item = mockDutiesByDay[k];
      days[String(k)] = {
        dayName: TURKISH_DAYS[Number(k)] || '',
        vicePrincipal: item.vicePrincipal || '—',
        locations: (item.locations || []).map((loc) => ({
          area: loc.area,
          teachers: Array.isArray(loc.teachers) ? loc.teachers : [loc.teacher].filter(Boolean)
        }))
      };
    });
    return days;
  }

  function normalizeMockAnnouncements(mockAnnouncements) {
    const mapCat = { important: 'ONEMLI', event: 'ETKINLIK', success: 'BASARI' };
    return {
      defaultDurationSec: CONFIG.DEFAULT_SLIDE_SEC,
      items: (mockAnnouncements || []).map((a) => ({
        id: a.id,
        active: true,
        layout: 'text',
        category: mapCat[a.badgeType] || 'DUYURU',
        categoryLabel: a.badgeText || 'DUYURU',
        title: a.title,
        body: a.summary || '',
        image: '',
        dateLabel: a.date || '',
        metaTags: a.highlights || [],
        footerLeft: a.source || '',
        footerRight: a.location || '',
        startDate: '',
        endDate: '',
        durationSec: CONFIG.DEFAULT_SLIDE_SEC
      }))
    };
  }

  function normalizeMockCountdowns(mock) {
    return {
      academicYear: mock.school.academicYear || '2026 – 2027 Eğitim Yılı',
      items: (mock.countdowns || []).map((c) => ({
        id: c.id,
        active: true,
        title: c.title,
        targetDate: c.targetDate,
        accent: c.accent || 'cyan',
        subtitle: ''
      }))
    };
  }

  function normalizeMockTicker(mockMessages) {
    return {
      speedSec: 38,
      items: (mockMessages || []).map((text, idx) => ({
        id: `mock-tk-${idx}`,
        active: true,
        text,
        highlight: false
      }))
    };
  }

  function normalizeSettings(settingsJson, mockSchool) {
    const s = settingsJson || {};
    const validQuoteModes = ['alternate', 'fallback', 'always'];
    const validSpecialDaysModes = ['alternate', 'activeOnly', 'off'];
    const validBookModes = ['alternate', 'weekendOnly', 'off'];
    return {
      schoolName: s.schoolName || mockSchool.name,
      schoolSubtitle: s.schoolSubtitle || mockSchool.subtitle,
      city: s.city || mockSchool.city || 'Ankara',
      lat: typeof s.lat === 'number' ? s.lat : mockSchool.coords.lat,
      lon: typeof s.lon === 'number' ? s.lon : mockSchool.coords.lon,
      theme: s.theme || 'dark',
      lessonPageDurationSec: Number(s.lessonPageDurationSec) > 0 ? Number(s.lessonPageDurationSec) : 8,
      autoRefreshSec: Number(s.autoRefreshSec) >= 10 ? Number(s.autoRefreshSec) : 60,
      quoteDisplayMode: validQuoteModes.includes(s.quoteDisplayMode) ? s.quoteDisplayMode : 'alternate',
      quoteAlternateSec: Number(s.quoteAlternateSec) >= 4 ? Number(s.quoteAlternateSec) : 10,
      specialDaysDisplayMode: validSpecialDaysModes.includes(s.specialDaysDisplayMode) ? s.specialDaysDisplayMode : 'alternate',
      specialDaysAlternateSec: Number(s.specialDaysAlternateSec) >= 4 ? Number(s.specialDaysAlternateSec) : 10,
      bookDisplayMode: validBookModes.includes(s.bookDisplayMode) ? s.bookDisplayMode : 'alternate',
      bookAlternateSec: Number(s.bookAlternateSec) >= 4 ? Number(s.bookAlternateSec) : 10,
      okulLogoPath: s.okulLogoPath || 'assets/images/okul-logo.svg',
      mebLogoPath: s.mebLogoPath || 'assets/images/meb-logo.png',
      logoUpdatedAt: Number(s.logoUpdatedAt) || 0,
      mebNewsUrl: s.mebNewsUrl || '',
      mebAnnouncementsUrl: s.mebAnnouncementsUrl || ''
    };
  }

  function isValidHM(str) {
    return typeof str === 'string' && /^\d{1,2}:\d{2}$/.test(str.trim());
  }

  function buildBellSlotsFromPeriods(periods, lunchThresholdMin = CONFIG.LUNCH_THRESHOLD_MIN) {
    if (!Array.isArray(periods) || periods.length === 0) return null;

    // Eğer zaten slot (lesson/recess/lunch) formatındaysa yalnızca ders kayıtlarını alıp
    // teneffüs / öğle arası eşiklerini (>= 25 dk) dinamik hesapla
    const rawLessons = periods.some((item) => item && typeof item.type === 'string')
      ? periods.filter((item) => item && item.type === 'lesson')
      : periods;

    const cleanPeriods = rawLessons
      .filter((item) => item && isValidHM(item.start) && isValidHM(item.end))
      .map((item, idx) => ({
        period: Number(item.period) > 0 ? Number(item.period) : idx + 1,
        start: item.start.trim(),
        end: item.end.trim()
      }))
      .sort((a, b) => a.period - b.period);

    if (!cleanPeriods.length) return null;

    const threshold = Number(lunchThresholdMin) > 0 ? Number(lunchThresholdMin) : CONFIG.LUNCH_THRESHOLD_MIN;
    const slots = [];

    for (let i = 0; i < cleanPeriods.length; i++) {
      const cur = cleanPeriods[i];
      slots.push({
        type: 'lesson',
        period: cur.period,
        label: `${cur.period}. DERS`,
        start: cur.start,
        end: cur.end
      });

      if (i + 1 < cleanPeriods.length) {
        const nxt = cleanPeriods[i + 1];
        const gapMin = Math.round((parseHMToSeconds(nxt.start) - parseHMToSeconds(cur.end)) / 60);
        if (gapMin > 0) {
          const isLunch = gapMin >= threshold;
          slots.push({
            type: isLunch ? 'lunch' : 'recess',
            nextPeriod: nxt.period,
            label: isLunch ? 'ÖĞLE ARASI' : 'TENEFFÜS',
            start: cur.end,
            end: nxt.start
          });
        }
      }
    }

    return slots;
  }

  function normalizeBellSchedule(rawBellSchedule, fallbackBellSchedule) {
    const fb = fallbackBellSchedule || DEFAULT_FALLBACK_BOARD_DATA.bellSchedule;
    const fbWeekday = buildBellSlotsFromPeriods(fb.monThu || fb.weekday || []) || DEFAULT_FALLBACK_BOARD_DATA.bellSchedule.monThu;
    const fbFriday = buildBellSlotsFromPeriods(fb.friday || []) || DEFAULT_FALLBACK_BOARD_DATA.bellSchedule.friday;

    if (!rawBellSchedule || typeof rawBellSchedule !== 'object') {
      return {
        days: { '1': fbWeekday, '2': fbWeekday, '3': fbWeekday, '4': fbWeekday, '5': fbFriday },
        weekday: fbWeekday,
        friday: fbFriday
      };
    }

    const threshold =
      Number(rawBellSchedule.lunchThresholdMin) > 0
        ? Number(rawBellSchedule.lunchThresholdMin)
        : CONFIG.LUNCH_THRESHOLD_MIN;

    const weekdayFallback =
      buildBellSlotsFromPeriods(rawBellSchedule.weekday || rawBellSchedule.monThu, threshold) || fbWeekday;
    const fridayFallback =
      buildBellSlotsFromPeriods(rawBellSchedule.friday, threshold) || weekdayFallback || fbFriday;

    const days = {};
    for (let d = 1; d <= 5; d++) {
      const key = String(d);
      const dayPeriods = rawBellSchedule.days && rawBellSchedule.days[key];
      const daySlots = rawBellSchedule.slots && rawBellSchedule.slots[key];
      days[key] =
        buildBellSlotsFromPeriods(dayPeriods, threshold) ||
        buildBellSlotsFromPeriods(daySlots, threshold) ||
        (d === 5 ? fridayFallback : weekdayFallback);
    }

    return {
      days,
      weekday: days['1'] || weekdayFallback,
      friday: days['5'] || fridayFallback
    };
  }

  /* ==================== VERİ SAĞLAYICI ==================== */
  const DataProvider = {
    async loadAll() {
      const mock = getFallbackBoardData();
      const [
        settingsJson,
        announcementsJson,
        countdownsJson,
        specialDaysJson,
        tickerJson,
        quotesJson,
        booksJson,
        scheduleJson,
        dutiesJson,
        birthdaysJson
      ] = await Promise.all([
        fetchJsonSafe('data/settings.json', 'data/settings.json'),
        fetchJsonSafe('data/announcements.json', 'data/announcements.json'),
        fetchJsonSafe('data/countdowns.json', 'data/countdowns.json'),
        fetchJsonSafe('data/special-days.json', 'data/special-days.json'),
        fetchJsonSafe('data/ticker.json', 'data/ticker.json'),
        fetchJsonSafe('data/quotes.json', 'data/quotes.json'),
        fetchJsonSafe('data/books.json', 'data/books.json'),
        fetchJsonSafe('data/schedule.json', 'data/schedule.json'),
        fetchJsonSafe('data/duties.json', 'data/duties.json'),
        fetchJsonSafe('data/birthdays.json', 'data/birthdays.json')
      ]);

      const settings = normalizeSettings(settingsJson, mock.school);

      const announcementsConfig =
        announcementsJson && Array.isArray(announcementsJson.items)
          ? announcementsJson
          : normalizeMockAnnouncements(mock.announcements);

      const countdownsConfig =
        countdownsJson && Array.isArray(countdownsJson.items)
          ? countdownsJson
          : normalizeMockCountdowns(mock);

      const specialDaysConfig =
        specialDaysJson && Array.isArray(specialDaysJson.items)
          ? specialDaysJson
          : { items: [] };

      const tickerConfig =
        tickerJson && Array.isArray(tickerJson.items)
          ? tickerJson
          : normalizeMockTicker(mock.tickerMessages);

      const quotes =
        quotesJson && Array.isArray(quotesJson.items) && quotesJson.items.length > 0
          ? quotesJson.items
          : FALLBACK_QUOTES;

      const booksItems = extractBooksList(booksJson);
      const booksConfig = {
        totalBooks: booksItems.length,
        items: booksItems
      };

      const classes =
        scheduleJson && Array.isArray(scheduleJson.classes) && scheduleJson.classes.length > 0
          ? scheduleJson.classes
          : normalizeMockSchedule(mock.classes);

      const rawBellSchedule =
        scheduleJson && scheduleJson.bellSchedule && typeof scheduleJson.bellSchedule === 'object'
          ? scheduleJson.bellSchedule
          : null;
      const bellSchedule = normalizeBellSchedule(rawBellSchedule, mock.bellSchedule);

      const dutiesDays =
        dutiesJson && dutiesJson.days && Object.keys(dutiesJson.days).length > 0
          ? dutiesJson.days
          : normalizeMockDuties(mock.dutiesByDay);

      const hasRealBirthdays = Boolean(birthdaysJson && Array.isArray(birthdaysJson.students));
      const birthdayStudents = hasRealBirthdays
        ? birthdaysJson.students
        : (mock.birthdays || []).map((b) => ({
            name: b.name,
            class: b.className,
            day: null,
            month: null
          }));

      return {
        settings,
        bellSchedule,
        rawBellSchedule,
        announcementsConfig,
        countdownsConfig,
        specialDaysConfig,
        tickerConfig,
        quotes,
        booksConfig,
        classes,
        dutiesDays,
        birthdayStudents,
        hasRealBirthdays
      };
    }
  };

  /* ==================== UYGULAMA DURUMU ==================== */
  const state = {
    data: null,
    appliedSettings: null,
    signatures: {},
    simOffsetMs: 0,
    isSimulating: false,
    lessonPage: 0,
    totalLessonPages: 1,
    activeLessonKey: '',
    lessonTimerId: null,
    lessonTransitionTimeoutId: null,
    birthdayPage: 0,
    birthdayTimerId: null,
    birthdayTransitionTimeoutId: null,
    quoteAlternateTimerId: null,
    bottomCardView: 'birthday', // 'birthday' | 'quote'
    todayBirthdays: [],
    countdownCardView: 'countdown', // 'countdown' | 'specialDays'
    specialDaysAlternateTimerId: null,
    countdownTransitionTimeoutId: null,
    activeSpecialDays: [],
    hasActiveSpecialDay: false,
    dutyCardView: 'duties', // 'duties' | 'book'
    bookAlternateTimerId: null,
    dutyTransitionTimeoutId: null,
    activeSlides: [],
    slideIndex: 0,
    slideTimeoutId: null,
    lastRenderedDateKey: '',
    lastRealDayKey: '',
    lastDutyDayKey: null,
    lastMebLogoUrl: '',
    lastOkulLogoUrl: '',
    contentPollTimerId: null,
    corePollTimerId: null,
    pixelShiftTimerId: null,
    pixelShiftStep: 0,
    cursorHideTimeoutId: null,
    wakeLockSentinel: null
  };

  /* ==================== DOM ÖNBELLEĞİ ==================== */
  const dom = {
    dashboardShell: document.querySelector('.dashboard-shell'),
    schoolName: document.getElementById('schoolName'),
    schoolSubtitle: document.getElementById('schoolSubtitle'),
    mebLogoImg: document.getElementById('mebLogoImg'),
    okulLogoImg: document.getElementById('okulLogoImg'),
    okulLogoWrap: document.getElementById('okulLogoWrap'),
    academicYearTag: document.getElementById('academicYearTag'),

    // Üst bar: Zil motoru
    bellStatusCard: document.getElementById('bellStatusCard'),
    bellStateBadge: document.getElementById('bellStateBadge'),
    bellTimeRange: document.getElementById('bellTimeRange'),
    bellCountdownLabel: document.getElementById('bellCountdownLabel'),
    bellCountdownValue: document.getElementById('bellCountdownValue'),
    bellProgressFill: document.getElementById('bellProgressFill'),
    bellSubtext: document.getElementById('bellSubtext'),

    // Üst bar: Saat, Tarih, Hava Durumu
    liveClock: document.getElementById('liveClock'),
    liveDate: document.getElementById('liveDate'),
    simActivePill: document.getElementById('simActivePill'),
    weatherWidget: document.getElementById('weatherWidget'),
    weatherIcon: document.getElementById('weatherIcon'),
    weatherTemp: document.getElementById('weatherTemp'),
    weatherCity: document.getElementById('weatherCity'),

    // Sol sütun: Şu An Dersler
    lessonsPanelTitle: document.getElementById('lessonsPanelTitle'),
    lessonsPeriodBadge: document.getElementById('lessonsPeriodBadge'),
    lessonsPageIndicator: document.getElementById('lessonsPageIndicator'),
    lessonsGrid: document.getElementById('lessonsGrid'),
    lessonsPageDots: document.getElementById('lessonsPageDots'),
    lessonsCycleFill: document.getElementById('lessonsCycleFill'),

    // Orta sütun: Duyurular & Geri Sayım / Belirli Gün ve Haftalar
    slideCounter: document.getElementById('slideCounter'),
    announcementStage: document.getElementById('announcementStage'),
    slideDots: document.getElementById('slideDots'),
    slideProgressFill: document.getElementById('slideProgressFill'),
    countdownCard: document.getElementById('countdownCard'),
    countdownPanelIcon: document.getElementById('countdownPanelIcon'),
    countdownPanelTitle: document.getElementById('countdownPanelTitle'),
    countdownModeSwitch: document.getElementById('countdownModeSwitch'),
    countdownGrid: document.getElementById('countdownGrid'),

    // Sağ sütun: Nöbetçiler / Kitap Tavsiyesi & Doğum Günleri / Günün Sözü
    dutyCard: document.getElementById('dutyCard'),
    dutyPanelIcon: document.getElementById('dutyPanelIcon'),
    dutyPanelTitle: document.getElementById('dutyPanelTitle'),
    dutyDayBadge: document.getElementById('dutyDayBadge'),
    dutyModeSwitch: document.getElementById('dutyModeSwitch'),
    dutyContentWrap: document.getElementById('dutyContentWrap'),
    bookContentWrap: document.getElementById('bookContentWrap'),
    dutyVpName: document.getElementById('dutyVpName'),
    dutyVpBadge: document.querySelector('.duty-vp-badge'),
    dutyList: document.getElementById('dutyList'),
    birthdayCard: document.getElementById('birthdayCard'),
    birthdayPanelIcon: document.getElementById('birthdayPanelIcon'),
    birthdayPanelTitle: document.getElementById('birthdayPanelTitle'),
    birthdayCountBadge: document.getElementById('birthdayCountBadge'),
    birthdayModeSwitch: document.getElementById('birthdayModeSwitch'),
    birthdayList: document.getElementById('birthdayList'),
    birthdayWish: document.getElementById('birthdayWish'),

    // Alt bar
    tickerTrack: document.getElementById('tickerTrack'),
    fullscreenBtn: document.getElementById('fullscreenBtn'),
    adminBtn: document.getElementById('adminBtn'),
    fsEnterIcon: document.getElementById('fsEnterIcon'),
    fsExitIcon: document.getElementById('fsExitIcon'),

    // Test Saati Simülatörü
    testTimeToggleBtn: document.getElementById('testTimeToggleBtn'),
    testTimePopover: document.getElementById('testTimePopover'),
    testTimeCloseBtn: document.getElementById('testTimeCloseBtn'),
    testTimeForm: document.getElementById('testTimeForm'),
    testDateInput: document.getElementById('testDateInput'),
    testTimeInput: document.getElementById('testTimeInput'),
    testTimeResetBtn: document.getElementById('testTimeResetBtn')
  };

  /* ==================== YARDIMCI ZAMAN & METİN FONKSİYONLARI ==================== */
  function pad2(n) {
    return String(Math.floor(Math.max(0, n))).padStart(2, '0');
  }

  function parseHMToSeconds(hm) {
    const [h, m] = hm.split(':').map(Number);
    return h * 3600 + m * 60;
  }

  function getNow() {
    return new Date(Date.now() + state.simOffsetMs);
  }

  function toIsoDateValue(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function formatTurkishDate(date) {
    return `${date.getDate()} ${TURKISH_MONTHS[date.getMonth()]} ${date.getFullYear()}, ${TURKISH_DAYS[date.getDay()]}`;
  }

  function formatTurkishShortDate(isoDateStr) {
    if (typeof isoDateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(isoDateStr)) {
      return String(isoDateStr || '—');
    }
    const [y, m, d] = isoDateStr.split('-').map(Number);
    const monthName = TURKISH_MONTHS[m - 1];
    if (!monthName || !Number.isFinite(d) || d < 1 || d > 31 || !Number.isFinite(y)) {
      return isoDateStr;
    }
    return `${d} ${monthName} ${y}`;
  }

  function setTextIfChanged(el, value) {
    const str = String(value ?? '');
    if (el && el.textContent !== str) {
      el.textContent = str;
    }
  }

  function formatDuration(totalSeconds) {
    const sec = Math.max(0, Math.floor(totalSeconds));
    const days = Math.floor(sec / 86400);
    const hours = Math.floor((sec % 86400) / 3600);
    const minutes = Math.floor((sec % 3600) / 60);
    const seconds = sec % 60;

    if (days > 0) return `${days}g ${pad2(hours)}:${pad2(minutes)}`;
    if (hours > 0) return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
    return `${pad2(minutes)}:${pad2(seconds)}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cleanDisplayText(str) {
    return String(str ?? '')
      .replace(/[\u200b\ufeff\xa0]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function safeCssUrl(path) {
    return encodeURI(String(path || '')).replace(
      /[()'"\\]/g,
      (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
    );
  }

  /* ==================== GENEL AYARLARI UYGULA (TEMA, LOGOLAR, MODLAR) ==================== */
  function applySettings(settings, isUpdate = false) {
    const prev = state.appliedSettings;
    state.appliedSettings = { ...settings };

    dom.schoolName.textContent = settings.schoolName;
    dom.schoolSubtitle.innerHTML = escapeHtml(settings.schoolSubtitle).replaceAll(
      '•',
      '<span class="sep">•</span>'
    );
    document.title = `${settings.schoolName} — Dijital Pano`;

    // Kurumsal logolar (?v=logoUpdatedAt önbellek kırıcı ile)
    const verSuffix = settings.logoUpdatedAt ? `?v=${settings.logoUpdatedAt}` : '';
    const mebUrl = `${settings.mebLogoPath}${verSuffix}`;
    const okulUrl = `${settings.okulLogoPath}${verSuffix}`;

    if (dom.mebLogoImg && state.lastMebLogoUrl !== mebUrl) {
      state.lastMebLogoUrl = mebUrl;
      dom.mebLogoImg.src = mebUrl;
    }
    if (dom.okulLogoImg && state.lastOkulLogoUrl !== okulUrl) {
      state.lastOkulLogoUrl = okulUrl;
      dom.okulLogoImg.src = okulUrl;
    }
    if (dom.okulLogoImg) dom.okulLogoImg.alt = `${settings.schoolName} Logosu`;
    if (dom.okulLogoWrap) dom.okulLogoWrap.title = settings.schoolName;

    // Koyu / Açık tema seçimi (sayfa yenilenmeden anında uygulanır)
    document.body.dataset.theme = settings.theme === 'light' ? 'light' : 'dark';

    const newLessonMs = settings.lessonPageDurationSec * 1000;
    const lessonDurationChanged = CONFIG.LESSON_PAGE_INTERVAL_MS !== newLessonMs;
    CONFIG.LESSON_PAGE_INTERVAL_MS = newLessonMs;

    if (lessonDurationChanged && state.lessonTimerId) {
      resetLessonPageTimer();
    }

    const newQuoteSec = settings.quoteAlternateSec;
    CONFIG.QUOTE_ALTERNATE_SEC = newQuoteSec;

    const newSpecialDaysSec = settings.specialDaysAlternateSec;
    CONFIG.SPECIAL_DAYS_ALTERNATE_SEC = newSpecialDaysSec;

    const newBookSec = settings.bookAlternateSec;
    CONFIG.BOOK_ALTERNATE_SEC = newBookSec;

    if (isUpdate && state.data) {
      // Yalnızca ilgili ayar gerçekten değiştiyse ilgili widget'ı yeniden çiz (tema/okul adı değişiminde akışı bozma)
      const quoteChanged =
        !prev ||
        prev.quoteDisplayMode !== settings.quoteDisplayMode ||
        prev.quoteAlternateSec !== settings.quoteAlternateSec;
      if (quoteChanged) {
        updateBirthdaysForDate(getNow());
      }

      const specialDaysSettingsChanged =
        !prev ||
        prev.specialDaysDisplayMode !== settings.specialDaysDisplayMode ||
        prev.specialDaysAlternateSec !== settings.specialDaysAlternateSec;
      if (specialDaysSettingsChanged) {
        updateCountdownOrSpecialDaysForDate(getNow());
      }

      const bookSettingsChanged =
        !prev ||
        prev.bookDisplayMode !== settings.bookDisplayMode ||
        prev.bookAlternateSec !== settings.bookAlternateSec;
      if (bookSettingsChanged) {
        updateDutyOrBookForDate(getNow());
      }

      const annSettingsChanged =
        !prev ||
        (prev.schoolName !== settings.schoolName && state.activeSlides.length === 0);
      if (annSettingsChanged) {
        renderAnnouncementsShowcase(getNow());
      }

      const weatherLocationChanged =
        !prev ||
        prev.city !== settings.city ||
        prev.lat !== settings.lat ||
        prev.lon !== settings.lon;
      if (weatherLocationChanged) {
        try {
          localStorage.removeItem(WEATHER_CACHE_KEY);
        } catch (_err) {}
        setTextIfChanged(dom.weatherCity, settings.city);
        fetchCityWeather();
      }
    }

    const newPollSec = settings.autoRefreshSec;
    if (CONFIG.CONTENT_POLL_SEC !== newPollSec) {
      CONFIG.CONTENT_POLL_SEC = newPollSec;
      CONFIG.CORE_DATA_POLL_MS = Math.max(30, newPollSec) * 1000;
      startContentAutoPolling();
      startCoreAutoPolling();
    }
  }

  /* ==================== TEST SAATİ & TARİH SİMÜLATÖRÜ ==================== */
  function applySimulatedDateTime({ dateStr, timeStr, dayParam }) {
    const realNow = new Date();
    const target = new Date(realNow.getTime());

    if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
      const [y, m, d] = dateStr.trim().split('-').map(Number);
      target.setFullYear(y, m - 1, d);
    } else if (dayParam !== null && dayParam !== undefined && dayParam !== '') {
      let targetDay = parseInt(dayParam, 10);
      if (targetDay === 7) targetDay = 0;

      if (!Number.isNaN(targetDay) && targetDay >= 0 && targetDay <= 6) {
        const realIsoDay = realNow.getDay() === 0 ? 7 : realNow.getDay();
        const targetIsoDay = targetDay === 0 ? 7 : targetDay;
        target.setDate(target.getDate() + (targetIsoDay - realIsoDay));
      }
    }

    if (timeStr && /^\d{1,2}:\d{2}(:\d{2})?$/.test(timeStr.trim())) {
      const parts = timeStr.trim().split(':').map(Number);
      const hh = Math.min(23, Math.max(0, parts[0]));
      const mm = Math.min(59, Math.max(0, parts[1]));
      const ss = parts[2] !== undefined ? Math.min(59, Math.max(0, parts[2])) : 0;
      target.setHours(hh, mm, ss, 0);
    }

    state.simOffsetMs = target.getTime() - Date.now();
    state.isSimulating = true;
    dom.simActivePill.classList.remove('hidden');
    dom.testTimeToggleBtn.classList.add('active');

    syncTestFormInputs(target);
    tickClockAndBell(true);
  }

  function syncTestFormInputs(date) {
    if (dom.testDateInput) dom.testDateInput.value = toIsoDateValue(date);
    if (dom.testTimeInput) dom.testTimeInput.value = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  }

  function resetToRealTime() {
    state.simOffsetMs = 0;
    state.isSimulating = false;
    dom.simActivePill.classList.add('hidden');
    dom.testTimeToggleBtn.classList.remove('active');
    syncTestFormInputs(new Date());
    tickClockAndBell(true);
  }

  function checkUrlSimulationParams() {
    const params = new URLSearchParams(window.location.search);
    const testDate = params.get('testDate');
    const testTime = params.get('testTime');
    const testDay = params.get('testDay');

    if (testDate || testTime || testDay !== null) {
      applySimulatedDateTime({ dateStr: testDate, timeStr: testTime, dayParam: testDay });
    }
  }

  function setupTestPopoverControls() {
    const togglePopover = (e) => {
      e.stopPropagation();
      const willOpen = dom.testTimePopover.classList.contains('hidden');
      dom.testTimePopover.classList.toggle('hidden');
      if (willOpen) syncTestFormInputs(getNow());
    };

    dom.testTimeToggleBtn.addEventListener('click', togglePopover);
    dom.testTimePopover.addEventListener('click', (e) => e.stopPropagation());
    dom.testTimeCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dom.testTimePopover.classList.add('hidden');
    });

    dom.testTimePopover.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        applySimulatedDateTime({
          dateStr: btn.dataset.date || null,
          timeStr: btn.dataset.time || null,
          dayParam: btn.dataset.day !== undefined ? btn.dataset.day : null
        });
      });
    });

    dom.testTimeForm.addEventListener('submit', (e) => {
      e.preventDefault();
      e.stopPropagation();
      applySimulatedDateTime({
        dateStr: dom.testDateInput.value,
        timeStr: dom.testTimeInput.value,
        dayParam: null
      });
    });

    dom.testTimeResetBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      resetToRealTime();
    });

    document.addEventListener('click', (e) => {
      if (
        !dom.testTimePopover.classList.contains('hidden') &&
        !dom.testTimePopover.contains(e.target) &&
        !dom.testTimeToggleBtn.contains(e.target)
      ) {
        dom.testTimePopover.classList.add('hidden');
      }
    });
  }

  /* ==================== AKILLI ZİL & DERS MOTORU ==================== */
  function getScheduleForDay(dayOfWeek) {
    if (dayOfWeek < 1 || dayOfWeek > 5) return null;
    const bs = state.data?.bellSchedule;
    if (!bs) return null;
    const key = String(dayOfWeek);
    if (bs.days && Array.isArray(bs.days[key]) && bs.days[key].length > 0) {
      return bs.days[key];
    }
    if (dayOfWeek === 5) return bs.friday || bs.weekday || null;
    return bs.weekday || bs.monThu || null;
  }

  function getFirstStartHMForDay(dayOfWeek) {
    const sched = getScheduleForDay(dayOfWeek);
    if (Array.isArray(sched) && sched.length > 0) {
      const firstLesson = sched.find((s) => s.type === 'lesson') || sched[0];
      if (firstLesson && isValidHM(firstLesson.start)) {
        return firstLesson.start;
      }
    }
    return '08:30';
  }

  function getNextSchoolStart(now) {
    const day = now.getDay();
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    const next = new Date(now.getTime());

    if (day >= 1 && day <= 5) {
      const todayFirstHM = getFirstStartHMForDay(day);
      if (nowSec < parseHMToSeconds(todayFirstHM)) {
        const [h, m] = todayFirstHM.split(':').map(Number);
        next.setHours(h, m, 0, 0);
        return next;
      }
    }

    let daysToAdd = 1;
    if (day === 5) daysToAdd = 3;
    else if (day === 6) daysToAdd = 2;
    else if (day === 0) daysToAdd = 1;

    next.setDate(next.getDate() + daysToAdd);
    const nextFirstHM = getFirstStartHMForDay(next.getDay());
    const [nh, nm] = nextFirstHM.split(':').map(Number);
    next.setHours(nh, nm, 0, 0);
    return next;
  }

  function evaluateBellStatus(now) {
    const day = now.getDay();
    const schedule = getScheduleForDay(day);
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

    if (!schedule || schedule.length === 0) {
      const nextStart = getNextSchoolStart(now);
      const nextHM = `${pad2(nextStart.getHours())}:${pad2(nextStart.getMinutes())}`;
      const remainingSec = Math.max(0, Math.floor((nextStart.getTime() - now.getTime()) / 1000));
      return {
        visualState: 'weekend',
        badge: 'İYİ TATİLLER',
        timeRange: 'Hafta Sonu',
        countdownLabel: 'İlk Derse',
        remainingSec,
        progressPct: 0,
        subtext: `Sonraki Eğitim: ${TURKISH_DAYS[nextStart.getDay()]} ${nextHM}`,
        displayDay: nextStart.getDay(),
        displayPeriod: 1,
        isLiveLesson: false,
        panelTitle: 'İlk Ders Programı',
        panelBadge: `İyi Tatiller • ${TURKISH_DAYS[nextStart.getDay()]} 1. Ders`,
        panelBadgeClass: 'is-off'
      };
    }

    for (let i = 0; i < schedule.length; i++) {
      const slot = schedule[i];
      const startSec = parseHMToSeconds(slot.start);
      const endSec = parseHMToSeconds(slot.end);

      if (nowSec >= startSec && nowSec < endSec) {
        const totalSec = endSec - startSec;
        const elapsedSec = nowSec - startSec;
        const remainingSec = endSec - nowSec;
        const progressPct = Math.min(100, Math.max(0, (elapsedSec / totalSec) * 100));
        const nextSlot = schedule[i + 1] || null;

        if (slot.type === 'lesson') {
          const nextText = nextSlot
            ? `Sonraki: ${nextSlot.type === 'lunch' ? 'Öğle Arası' : 'Teneffüs'} (${slot.end})`
            : `Dersler ${slot.end}'de Sona Eriyor`;

          return {
            visualState: 'lesson',
            badge: slot.label,
            timeRange: `${slot.start} – ${slot.end}`,
            countdownLabel: 'Kalan Süre',
            remainingSec,
            progressPct,
            subtext: nextText,
            displayDay: day,
            displayPeriod: slot.period,
            isLiveLesson: true,
            panelTitle: 'Şu An Dersler',
            panelBadge: `${slot.period}. Ders • ${slot.start} - ${slot.end}`,
            panelBadgeClass: ''
          };
        }

        if (slot.type === 'recess') {
          return {
            visualState: 'recess',
            badge: 'TENEFFÜS',
            timeRange: `${slot.start} – ${slot.end}`,
            countdownLabel: 'Zile Kalan',
            remainingSec,
            progressPct,
            subtext: `Sonraki: ${slot.nextPeriod}. Ders (${slot.end})`,
            displayDay: day,
            displayPeriod: slot.nextPeriod,
            isLiveLesson: false,
            panelTitle: 'Sıradaki Dersler',
            panelBadge: `Teneffüs • ${slot.nextPeriod}. Ders (${slot.end})`,
            panelBadgeClass: 'is-recess'
          };
        }

        return {
          visualState: 'lunch',
          badge: 'ÖĞLE ARASI',
          timeRange: `${slot.start} – ${slot.end}`,
          countdownLabel: 'Ders Başlangıcı',
          remainingSec,
          progressPct,
          subtext: `Sonraki: ${slot.nextPeriod}. Ders (${slot.end})`,
          displayDay: day,
          displayPeriod: slot.nextPeriod,
          isLiveLesson: false,
          panelTitle: 'Öğleden Sonra Dersler',
          panelBadge: `Öğle Arası • ${slot.nextPeriod}. Ders (${slot.end})`,
          panelBadgeClass: 'is-lunch'
        };
      }
    }

    const nextStart = getNextSchoolStart(now);
    const nextHM = `${pad2(nextStart.getHours())}:${pad2(nextStart.getMinutes())}`;
    const remainingSec = Math.max(0, Math.floor((nextStart.getTime() - now.getTime()) / 1000));
    const isBeforeSchool = nowSec < parseHMToSeconds(schedule[0].start);

    return {
      visualState: 'off',
      badge: 'EĞİTİM SAATİ DIŞI',
      timeRange: isBeforeSchool ? 'Ders Öncesi' : 'Dersler Sona Erdi',
      countdownLabel: 'İlk Derse',
      remainingSec,
      progressPct: 0,
      subtext: `Sonraki Eğitim: ${TURKISH_DAYS[nextStart.getDay()]} ${nextHM}`,
      displayDay: nextStart.getDay(),
      displayPeriod: 1,
      isLiveLesson: false,
      panelTitle: isBeforeSchool ? 'Bugün 1. Dersler' : 'Sonraki İlk Dersler',
      panelBadge: `Eğitim Saati Dışı • ${TURKISH_DAYS[nextStart.getDay()]} 1. Ders`,
      panelBadgeClass: 'is-off'
    };
  }

  function renderBellStatus(status) {
    if (dom.bellStatusCard.dataset.state !== status.visualState) {
      dom.bellStatusCard.dataset.state = status.visualState;
    }
    setTextIfChanged(dom.bellStateBadge, status.badge);
    setTextIfChanged(dom.bellTimeRange, status.timeRange);
    setTextIfChanged(dom.bellCountdownLabel, status.countdownLabel);
    setTextIfChanged(dom.bellCountdownValue, formatDuration(status.remainingSec));
    const widthVal = `${status.progressPct.toFixed(2)}%`;
    if (dom.bellProgressFill.style.width !== widthVal) {
      dom.bellProgressFill.style.width = widthVal;
    }
    setTextIfChanged(dom.bellSubtext, status.subtext);
  }

  /* ==================== SOL SÜTUN: SINIF DERS PROGRAMI ==================== */
  function getNextLessonLabel(dayLessons, currentPeriod) {
    const maxPeriod = Math.max(1, (dayLessons || []).length || 8);
    if (currentPeriod >= maxPeriod) {
      return { prefix: 'Sonraki:', value: 'Gün Sonu' };
    }

    const currentSlot = dayLessons[currentPeriod - 1];
    const nextSlot = dayLessons[currentPeriod];
    if (!nextSlot || !nextSlot.subject) {
      return { prefix: 'Sonraki:', value: 'Gün Sonu' };
    }

    const nextPeriodNum = currentPeriod + 1;
    if (currentSlot && nextSlot.subject === currentSlot.subject) {
      const afterBlock = dayLessons.slice(currentPeriod).find((s) => s && s.subject !== currentSlot.subject);
      if (afterBlock) {
        return { prefix: `Sonraki (${afterBlock.period}. Ders):`, value: afterBlock.subject };
      }
      return { prefix: `${nextPeriodNum}. Ders:`, value: `${nextSlot.subject} (Blok)` };
    }

    return { prefix: `Sonraki (${nextPeriodNum}. Ders):`, value: nextSlot.subject };
  }

  function renderLessonsPage(status, animate = false) {
    const classes = state.data.classes || [];
    const perPage = CONFIG.LESSONS_PER_PAGE;
    state.totalLessonPages = Math.max(1, Math.ceil(classes.length / perPage));
    if (state.lessonPage >= state.totalLessonPages) state.lessonPage = 0;

    dom.lessonsPanelTitle.textContent = status.panelTitle;
    dom.lessonsPeriodBadge.textContent = status.panelBadge;
    dom.lessonsPeriodBadge.className = `period-pill tabular-nums ${status.panelBadgeClass}`.trim();
    dom.lessonsPageIndicator.textContent = `Sayfa ${state.lessonPage + 1}/${state.totalLessonPages}`;

    renderLessonPageDots();

    const startIdx = state.lessonPage * perPage;
    const visibleClasses = classes.slice(startIdx, startIdx + perPage);
    const dayKey = String(status.displayDay >= 1 && status.displayDay <= 5 ? status.displayDay : 1);
    const period = status.displayPeriod;

    const buildCardsHtml = () =>
      visibleClasses
        .map((cls) => {
          const dayLessons = (cls.days && (cls.days[dayKey] || cls.days['1'])) || [];
          const currentSlot = dayLessons[period - 1] || { subject: 'Program Yok', teacher: '—' };
          const nextInfo = getNextLessonLabel(dayLessons, period);
          const statusLabel = status.isLiveLesson ? `${period}. Ders` : `${period}. Ders (Sıradaki)`;

          return `
            <article class="class-card" data-grade="${escapeHtml(cls.grade)}">
              <div class="class-card-top">
                <span class="class-badge">${escapeHtml(cls.name)}</span>
                <span class="class-status-tag">${escapeHtml(statusLabel)}</span>
              </div>
              <div class="class-card-body">
                <div class="class-subject" title="${escapeHtml(currentSlot.subject)}">${escapeHtml(currentSlot.subject)}</div>
                <div class="class-teacher" title="${escapeHtml(currentSlot.teacher)}">${escapeHtml(currentSlot.teacher)}</div>
              </div>
              <div class="class-next" title="${escapeHtml(nextInfo.prefix)} ${escapeHtml(nextInfo.value)}">
                ${escapeHtml(nextInfo.prefix)} <strong>${escapeHtml(nextInfo.value)}</strong>
              </div>
            </article>
          `;
        })
        .join('');

    if (state.lessonTransitionTimeoutId) {
      window.clearTimeout(state.lessonTransitionTimeoutId);
      state.lessonTransitionTimeoutId = null;
    }

    if (animate) {
      dom.lessonsGrid.classList.add('is-transitioning');
      state.lessonTransitionTimeoutId = window.setTimeout(() => {
        state.lessonTransitionTimeoutId = null;
        dom.lessonsGrid.innerHTML = buildCardsHtml();
        dom.lessonsGrid.classList.remove('is-transitioning');
      }, 220);
    } else {
      dom.lessonsGrid.classList.remove('is-transitioning');
      dom.lessonsGrid.innerHTML = buildCardsHtml();
    }

    restartCycleProgress(dom.lessonsCycleFill, CONFIG.LESSON_PAGE_INTERVAL_MS);
  }

  function renderLessonPageDots() {
    if (dom.lessonsPageDots.childElementCount !== state.totalLessonPages) {
      dom.lessonsPageDots.innerHTML = '';
      for (let i = 0; i < state.totalLessonPages; i++) {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'page-dot';
        dot.setAttribute('aria-label', `Sayfa ${i + 1}`);
        dot.addEventListener('click', () => {
          state.lessonPage = i;
          renderLessonsPage(evaluateBellStatus(getNow()), true);
          resetLessonPageTimer();
        });
        dom.lessonsPageDots.appendChild(dot);
      }
    }

    Array.from(dom.lessonsPageDots.children).forEach((dot, idx) => {
      dot.classList.toggle('active', idx === state.lessonPage);
    });
  }

  function resetLessonPageTimer() {
    if (state.lessonTimerId) window.clearInterval(state.lessonTimerId);
    state.lessonTimerId = window.setInterval(() => {
      state.lessonPage = (state.lessonPage + 1) % state.totalLessonPages;
      renderLessonsPage(evaluateBellStatus(getNow()), true);
    }, CONFIG.LESSON_PAGE_INTERVAL_MS);
  }

  /* ==================== ORTA ÜST: DUYURU & AFİŞ SLAYT MOTORU ==================== */
  function getCategoryWatermarkSvg(category) {
    if (category === 'ONEMLI') {
      return `
        <svg class="slide-watermark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4">
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
          <line x1="12" y1="9" x2="12" y2="13"></line>
          <line x1="12" y1="17" x2="12.01" y2="17"></line>
        </svg>`;
    }
    if (category === 'BASARI') {
      return `
        <svg class="slide-watermark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4">
          <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path>
          <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path>
          <path d="M4 22h16"></path>
          <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path>
          <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"></path>
          <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path>
        </svg>`;
    }
    if (category === 'HABER') {
      return `
        <svg class="slide-watermark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4">
          <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"></path>
          <path d="M18 14h-8M15 18h-5M10 6h8v4h-8V6Z"></path>
        </svg>`;
    }
    if (category === 'DUYURU') {
      return `
        <svg class="slide-watermark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4">
          <path d="m3 11 18-5v12L3 14v-3z"></path>
          <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"></path>
        </svg>`;
    }
    return `
      <svg class="slide-watermark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4">
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
      </svg>`;
  }

  function buildTextSlideInnerHtml(item) {
    const category = item.category || 'DUYURU';
    const titleText = cleanDisplayText(item.title);
    const bodyText = cleanDisplayText(item.body);
    const dateText = cleanDisplayText(item.dateLabel);
    const footerLeft = cleanDisplayText(item.footerLeft);
    const footerRight = cleanDisplayText(item.footerRight);
    const tagsHtml = (item.metaTags || [])
      .map((tag) => cleanDisplayText(tag))
      .filter(Boolean)
      .map((tag) => `<span class="slide-highlight-chip">${escapeHtml(tag)}</span>`)
      .join('');
    const dateHtml = dateText
      ? `<span class="slide-date">${escapeHtml(dateText)}</span>`
      : '';

    return `
      ${getCategoryWatermarkSvg(category)}
      <div class="slide-top-meta">
        <span class="slide-badge">${escapeHtml(cleanDisplayText(item.categoryLabel) || category)}</span>
        ${dateHtml}
      </div>

      <div class="slide-content">
        <h3 class="slide-title">${escapeHtml(titleText)}</h3>
        <p class="slide-summary">${escapeHtml(bodyText)}</p>
        ${tagsHtml ? `<div class="slide-highlights">${tagsHtml}</div>` : ''}
      </div>

      <div class="slide-footer">
        <span class="slide-source">${escapeHtml(footerLeft)}</span>
        <span class="slide-location">${escapeHtml(footerRight)}</span>
      </div>
    `;
  }

  function buildStackedSlideInnerHtml(item) {
    const category = item.category || 'DUYURU';
    const titleText = cleanDisplayText(item.title);
    const bodyText = cleanDisplayText(item.body);
    const dateText = cleanDisplayText(item.dateLabel);
    const footerLeft = cleanDisplayText(item.footerLeft);
    const footerRight = cleanDisplayText(item.footerRight);
    const cleanTags = (item.metaTags || [])
      .map((tag) => cleanDisplayText(tag))
      .filter(Boolean);
    const dateHtml = dateText
      ? `<span class="slide-date">${escapeHtml(dateText)}</span>`
      : '';
    const cssUrl = safeCssUrl(item.image);

    const leftMeta = footerLeft || cleanTags[0] || '';
    const rightMeta =
      footerRight ||
      (footerLeft ? cleanTags.join(' • ') : cleanTags.slice(1).join(' • '));

    return `
      <div class="slide-stacked-wrap">
        <div class="slide-stacked-media">
          <div class="slide-stacked-backdrop" style="background-image: url('${cssUrl}');"></div>
          <img
            src="${escapeHtml(item.image)}"
            alt="${escapeHtml(titleText)}"
            class="slide-stacked-img"
            data-fallback-slide-id="${escapeHtml(item.id)}"
            data-stacked-img="true"
          />
          <div class="stacked-top-overlay">
            <span class="slide-badge">${escapeHtml(cleanDisplayText(item.categoryLabel) || category)}</span>
            ${dateHtml}
          </div>
        </div>

        <div class="slide-stacked-info">
          <div class="slide-stacked-text">
            <h3 class="slide-title">${escapeHtml(titleText)}</h3>
            ${bodyText ? `<p class="slide-summary">${escapeHtml(bodyText)}</p>` : ''}
          </div>

          ${
            leftMeta || rightMeta
              ? `<div class="slide-footer">
                  <span class="slide-source">${escapeHtml(leftMeta)}</span>
                  <span class="slide-location">${escapeHtml(rightMeta)}</span>
                </div>`
              : ''
          }
        </div>
      </div>
    `;
  }

  function buildSplitSlideInnerHtml(item) {
    const category = item.category || 'DUYURU';
    const titleText = cleanDisplayText(item.title);
    const bodyText = cleanDisplayText(item.body);
    const dateText = cleanDisplayText(item.dateLabel);
    const footerLeft = cleanDisplayText(item.footerLeft);
    const footerRight = cleanDisplayText(item.footerRight);
    const tagsHtml = (item.metaTags || [])
      .map((tag) => cleanDisplayText(tag))
      .filter(Boolean)
      .map((tag) => `<span class="slide-highlight-chip">${escapeHtml(tag)}</span>`)
      .join('');
    const dateHtml = dateText
      ? `<span class="slide-date">${escapeHtml(dateText)}</span>`
      : '';
    const cssUrl = safeCssUrl(item.image);

    return `
      <div class="slide-split-grid">
        <div class="slide-split-media">
          <div class="slide-split-backdrop" style="background-image: url('${cssUrl}');"></div>
          <img
            src="${escapeHtml(item.image)}"
            alt="${escapeHtml(titleText)}"
            class="slide-split-img"
            data-fallback-slide-id="${escapeHtml(item.id)}"
          />
        </div>

        <div class="slide-split-info">
          <div class="slide-top-meta">
            <span class="slide-badge">${escapeHtml(cleanDisplayText(item.categoryLabel) || category)}</span>
            ${dateHtml}
          </div>

          <div class="slide-content">
            <h3 class="slide-title">${escapeHtml(titleText)}</h3>
            <p class="slide-summary">${escapeHtml(bodyText)}</p>
            ${tagsHtml ? `<div class="slide-highlights">${tagsHtml}</div>` : ''}
          </div>

          <div class="slide-footer">
            <span class="slide-source">${escapeHtml(footerLeft)}</span>
            <span class="slide-location">${escapeHtml(footerRight)}</span>
          </div>
        </div>
      </div>
    `;
  }

  function buildPosterSlideInnerHtml(item) {
    const category = item.category || 'DUYURU';
    const titleText = cleanDisplayText(item.title);
    const bodyText = cleanDisplayText(item.body);
    const dateText = cleanDisplayText(item.dateLabel);
    const cssUrl = safeCssUrl(item.image);
    const dateHtml = dateText
      ? `<span class="slide-date">${escapeHtml(dateText)}</span>`
      : '';
    const metaRight = cleanDisplayText(item.footerRight) || cleanDisplayText(item.footerLeft);

    return `
      <div class="poster-backdrop" style="background-image: url('${cssUrl}');"></div>

      <div class="poster-top-overlay">
        <span class="slide-badge">${escapeHtml(cleanDisplayText(item.categoryLabel) || category)}</span>
        ${dateHtml}
      </div>

      <div class="poster-media-wrap">
        <img
          src="${escapeHtml(item.image)}"
          alt="${escapeHtml(titleText)}"
          class="poster-img"
          data-fallback-slide-id="${escapeHtml(item.id)}"
        />
      </div>

      <div class="poster-caption-bar">
        <div class="poster-caption-text">
          <div class="poster-caption-row">
            <h3 class="poster-caption-title">${escapeHtml(titleText)}</h3>
            ${metaRight ? `<span class="poster-caption-meta">${escapeHtml(metaRight)}</span>` : ''}
          </div>
          ${bodyText ? `<p class="poster-caption-body">${escapeHtml(bodyText)}</p>` : ''}
        </div>
      </div>
    `;
  }

  function filterActiveAnnouncements(now) {
    const cfg = state.data.announcementsConfig || { items: [] };
    const todayIso = toIsoDateValue(now);

    return (cfg.items || []).filter((item) => {
      if (item.active === false) return false;
      if (item.startDate && /^\d{4}-\d{2}-\d{2}$/.test(item.startDate) && todayIso < item.startDate) {
        return false;
      }
      if (item.endDate && /^\d{4}-\d{2}-\d{2}$/.test(item.endDate) && todayIso > item.endDate) {
        return false;
      }
      return true;
    });
  }

  function renderAnnouncementsShowcase(now) {
    if (state.slideTimeoutId) {
      window.clearTimeout(state.slideTimeoutId);
      state.slideTimeoutId = null;
    }

    const slides = filterActiveAnnouncements(now);
    state.activeSlides = slides;

    // Hiç aktif duyuru yoksa kurumsal karşılama kartı göster
    if (!slides.length) {
      dom.slideCounter.textContent = '0 / 0';
      dom.slideDots.innerHTML = '';
      if (dom.slideProgressFill) {
        dom.slideProgressFill.style.transition = 'none';
        dom.slideProgressFill.style.width = '0%';
      }
      dom.announcementStage.innerHTML = `
        <div class="announcement-empty-slide">
          <span class="announcement-empty-badge">KURUMSAL DUYURU PANOSU</span>
          <h3 class="announcement-empty-title">${escapeHtml(state.data.settings.schoolName)}</h3>
          <p class="announcement-empty-sub">Güncel duyuru bulunmamaktadır. İyi dersler ve başarılar dileriz.</p>
        </div>
      `;
      return;
    }

    dom.announcementStage.innerHTML = slides
      .map((item, idx) => {
        const category = item.category || 'DUYURU';
        const hasImage = Boolean(item.image && String(item.image).trim());
        let effectiveLayout = item.layout || 'text';
        if ((effectiveLayout === 'stacked' || effectiveLayout === 'split' || effectiveLayout === 'poster') && !hasImage) {
          effectiveLayout = 'text';
        }

        let innerHtml = '';
        if (effectiveLayout === 'stacked') innerHtml = buildStackedSlideInnerHtml(item);
        else if (effectiveLayout === 'split') innerHtml = buildSplitSlideInnerHtml(item);
        else if (effectiveLayout === 'poster') innerHtml = buildPosterSlideInnerHtml(item);
        else innerHtml = buildTextSlideInnerHtml(item);

        return `
          <article
            class="announcement-slide ${idx === 0 ? 'active' : ''}"
            data-slide-id="${escapeHtml(item.id)}"
            data-category="${escapeHtml(category)}"
            data-layout="${escapeHtml(effectiveLayout)}"
          >
            ${innerHtml}
          </article>
        `;
      })
      .join('');

    // Görsel yüklenemezse bozuk ikon göstermeden otomatik `text` düzenine düş
    dom.announcementStage.querySelectorAll('img[data-fallback-slide-id]').forEach((imgEl) => {
      imgEl.addEventListener('error', () => {
        const slideId = imgEl.dataset.fallbackSlideId;
        const slideObj = state.activeSlides.find((s) => s.id === slideId);
        const articleEl = imgEl.closest('.announcement-slide');
        if (slideObj && articleEl) {
          articleEl.dataset.layout = 'text';
          articleEl.innerHTML = buildTextSlideInnerHtml(slideObj);
        }
      });
    });

    // `stacked` düzeninde dikey (portrait) fotoğraf gelirse otomatik contain + bulanık dolguya geç
    dom.announcementStage.querySelectorAll('img[data-stacked-img]').forEach((imgEl) => {
      const applyOrientation = () => {
        if (imgEl.naturalWidth > 0 && imgEl.naturalHeight > imgEl.naturalWidth) {
          const mediaBox = imgEl.closest('.slide-stacked-media');
          if (mediaBox) mediaBox.classList.add('is-portrait');
        }
      };
      imgEl.addEventListener('load', applyOrientation);
      if (imgEl.complete && imgEl.naturalWidth > 0) {
        applyOrientation();
      }
    });

    // Alt kontrol noktaları
    dom.slideDots.innerHTML = '';
    slides.forEach((_, idx) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `slide-dot ${idx === 0 ? 'active' : ''}`;
      dot.setAttribute('aria-label', `Duyuru ${idx + 1}`);
      dot.addEventListener('click', () => {
        showAnnouncementSlide(idx);
      });
      dom.slideDots.appendChild(dot);
    });

    const startIndex = state.slideIndex < slides.length ? state.slideIndex : 0;
    showAnnouncementSlide(startIndex);
  }

  function showAnnouncementSlide(index) {
    const slides = dom.announcementStage.querySelectorAll('.announcement-slide');
    const dots = dom.slideDots.querySelectorAll('.slide-dot');
    if (!slides.length) return;

    if (state.slideTimeoutId) {
      window.clearTimeout(state.slideTimeoutId);
      state.slideTimeoutId = null;
    }

    state.slideIndex = ((index % slides.length) + slides.length) % slides.length;

    slides.forEach((slide, idx) => slide.classList.toggle('active', idx === state.slideIndex));
    dots.forEach((dot, idx) => dot.classList.toggle('active', idx === state.slideIndex));

    dom.slideCounter.textContent = `${state.slideIndex + 1} / ${slides.length}`;

    // Slayta özel gösterim süresi (yoksa announcements.json defaultDurationSec)
    const cfgDefaultSec = Number(state.data.announcementsConfig?.defaultDurationSec) || CONFIG.DEFAULT_SLIDE_SEC;
    const activeItem = state.activeSlides[state.slideIndex];
    const durationSec = Number(activeItem?.durationSec) > 0 ? Number(activeItem.durationSec) : cfgDefaultSec;
    const durationMs = durationSec * 1000;

    restartCycleProgress(dom.slideProgressFill, durationMs);

    if (slides.length > 1) {
      state.slideTimeoutId = window.setTimeout(() => {
        showAnnouncementSlide(state.slideIndex + 1);
      }, durationMs);
    }
  }

  function restartCycleProgress(barEl, durationMs) {
    if (!barEl) return;
    barEl.style.transition = 'none';
    barEl.style.width = '0%';
    void barEl.offsetWidth;
    barEl.style.transition = `width ${durationMs}ms linear`;
    barEl.style.width = '100%';
  }

  /* ==================== ORTA ALT: GERİ SAYIM ↔ BELİRLİ GÜN VE HAFTALAR ==================== */
  function clearCountdownCardTimers() {
    if (state.specialDaysAlternateTimerId) {
      window.clearInterval(state.specialDaysAlternateTimerId);
      state.specialDaysAlternateTimerId = null;
    }
    if (state.countdownTransitionTimeoutId) {
      window.clearTimeout(state.countdownTransitionTimeoutId);
      state.countdownTransitionTimeoutId = null;
    }
  }

  function formatSpecialDayDateRange(item) {
    const sm = Number(item.startMonth);
    const sd = Number(item.startDay);
    const em = Number(item.endMonth || sm);
    const ed = Number(item.endDay || sd);
    const startMonthName = TURKISH_MONTHS[sm - 1] || '';
    const endMonthName = TURKISH_MONTHS[em - 1] || startMonthName;

    if (sm === em && sd === ed) {
      return { text: `${sd} ${startMonthName}`, isLongRange: false };
    }
    if (sm === em) {
      return { text: `${sd} – ${ed} ${startMonthName}`, isLongRange: false };
    }
    return { text: `${sd} ${startMonthName} – ${ed} ${endMonthName}`, isLongRange: true };
  }

  function buildSpecialDayWindow(item, baseYear) {
    const sm = Number(item.startMonth);
    const sd = Number(item.startDay);
    const em = Number(item.endMonth || sm);
    const ed = Number(item.endDay || sd);
    const crossesYear = em < sm || (em === sm && ed < sd);
    const startDate = new Date(baseYear, sm - 1, sd);
    const endDate = new Date(crossesYear ? baseYear + 1 : baseYear, em - 1, ed);
    return { startDate, endDate };
  }

  function evaluateSpecialDaysForDate(now) {
    const cfg = state.data.specialDaysConfig || { items: [] };
    const year = now.getFullYear();
    const todayMid = new Date(year, now.getMonth(), now.getDate());
    const todayMs = todayMid.getTime();

    const activeNow = [];
    const upcoming = [];

    (cfg.items || []).forEach((item, originalIdx) => {
      if (!item || item.active === false) return;
      const sm = Number(item.startMonth);
      const sd = Number(item.startDay);
      const em = Number(item.endMonth || sm);
      const ed = Number(item.endDay || sd);
      if (
        !Number.isInteger(sm) || sm < 1 || sm > 12 ||
        !Number.isInteger(sd) || sd < 1 || sd > 31 ||
        !Number.isInteger(em) || em < 1 || em > 12 ||
        !Number.isInteger(ed) || ed < 1 || ed > 31
      ) {
        return;
      }

      // Önce aktif (bugün veya bu hafta içinde) olup olmadığını kontrol et (yıl/ay geçişi dahil)
      let matchedActive = null;
      for (const yCandidate of [year - 1, year]) {
        const win = buildSpecialDayWindow(item, yCandidate);
        if (todayMs >= win.startDate.getTime() && todayMs <= win.endDate.getTime()) {
          matchedActive = win;
          break;
        }
      }

      const dateDisplay = formatSpecialDayDateRange(item);

      if (matchedActive) {
        const isSingleDay = matchedActive.startDate.getTime() === matchedActive.endDate.getTime();
        activeNow.push({
          ...item,
          status: isSingleDay ? 'today' : 'week',
          diffDays: 0,
          dateText: dateDisplay.text,
          isLongRange: dateDisplay.isLongRange,
          sortStartMs: matchedActive.startDate.getTime(),
          originalIdx
        });
        return;
      }

      // Aktif değilse bir sonraki gerçekleşme tarihine kaç gün kaldığını (yıl atlama dahil) hesapla
      let nextWin = buildSpecialDayWindow(item, year);
      if (nextWin.startDate.getTime() <= todayMs) {
        nextWin = buildSpecialDayWindow(item, year + 1);
      }
      const diffDays = Math.round((nextWin.startDate.getTime() - todayMs) / 86400000);
      if (diffDays > 0) {
        upcoming.push({
          ...item,
          status: 'upcoming',
          diffDays,
          dateText: dateDisplay.text,
          isLongRange: dateDisplay.isLongRange,
          sortStartMs: nextWin.startDate.getTime(),
          originalIdx
        });
      }
    });

    // Önce "today" (BUGÜN!), sonra "week" (BU HAFTA), kendi içinde başlangıç tarihine göre sırala
    activeNow.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'today' ? -1 : 1;
      if (a.sortStartMs !== b.sortStartMs) return a.sortStartMs - b.sortStartMs;
      return a.originalIdx - b.originalIdx;
    });

    upcoming.sort((a, b) => {
      if (a.diffDays !== b.diffDays) return a.diffDays - b.diffDays;
      return a.originalIdx - b.originalIdx;
    });

    const selectedActive = activeNow.slice(0, 3);
    const remaining = Math.max(0, 3 - selectedActive.length);
    const selectedUpcoming = upcoming.slice(0, remaining);

    return {
      items: [...selectedActive, ...selectedUpcoming],
      hasActive: activeNow.length > 0
    };
  }

  function buildCountdownsHtml(now) {
    const cfg = state.data.countdownsConfig || { items: [] };
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    // Aktif, tarihi geçmemiş (>= 0 gün) etkinlikleri hesapla
    const allUpcoming = (cfg.items || [])
      .filter((item) => item.active !== false && item.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(item.targetDate))
      .map((item) => {
        const [y, m, d] = item.targetDate.split('-').map(Number);
        const targetMidnight = new Date(y, m - 1, d);
        const diffDays = Math.round((targetMidnight.getTime() - todayMidnight.getTime()) / 86400000);
        return { ...item, diffDays };
      })
      .filter((item) => item.diffDays >= 0)
      .sort((a, b) => a.diffDays - b.diffDays);

    // Önce sabitlenmiş (pinned: true) hedefleri mutlaka al, kalan boşlukları en yakınlarla doldur (toplam 3)
    const pinnedItems = allUpcoming.filter((item) => item.pinned === true).slice(0, 3);
    const remainingSlots = Math.max(0, 3 - pinnedItems.length);
    const otherItems = allUpcoming.filter((item) => item.pinned !== true).slice(0, remainingSlots);
    const upcoming = [...pinnedItems, ...otherItems].sort((a, b) => a.diffDays - b.diffDays);

    if (!upcoming.length) {
      return `<div class="countdown-empty">Yaklaşan önemli tarih bulunmamaktadır.</div>`;
    }

    return upcoming
      .map((item) => {
        const isToday = item.diffDays === 0;
        const isUrgent = item.diffDays >= 1 && item.diffDays <= 7;
        const extraClass = [
          isToday ? 'is-today' : isUrgent ? 'is-urgent' : '',
          item.pinned ? 'is-pinned' : ''
        ]
          .filter(Boolean)
          .join(' ');

        const numberBlock = isToday
          ? `<span class="countdown-today-badge">BUGÜN!</span>`
          : `
              <span class="countdown-days tabular-nums">${escapeHtml(item.diffDays)}</span>
              <span class="countdown-unit">GÜN KALDI</span>
            `;

        return `
          <article
            class="countdown-card ${extraClass}"
            data-accent="${escapeHtml(item.accent || 'cyan')}"
            title="${escapeHtml(item.subtitle || item.title)}"
          >
            <div class="countdown-title">${escapeHtml(item.title)}</div>
            <div class="countdown-number-wrap">
              ${numberBlock}
            </div>
            <div class="countdown-date-row">
              <span class="countdown-date">${escapeHtml(formatTurkishShortDate(item.targetDate))}</span>
              ${item.pinned ? '<span class="countdown-pin-tag" title="Sabitlenmiş Hedef">SABİT</span>' : ''}
            </div>
          </article>
        `;
      })
      .join('');
  }

  function buildSpecialDaysHtml() {
    const items = state.activeSpecialDays || [];
    if (!items.length) {
      return `<div class="countdown-empty">Kayıtlı belirli gün veya hafta bulunmamaktadır.</div>`;
    }

    return items
      .map((item) => {
        const isToday = item.status === 'today';
        const isWeek = item.status === 'week';
        const stateCls = isToday ? 'is-today' : isWeek ? 'is-week' : '';

        let statusHtml = '';
        if (isToday) {
          statusHtml = `<span class="special-day-badge is-today-badge">BUGÜN!</span>`;
        } else if (isWeek) {
          statusHtml = `<span class="special-day-badge is-week-badge">BU HAFTA</span>`;
        } else {
          statusHtml = `<span class="special-day-remaining tabular-nums">${escapeHtml(item.diffDays)} GÜN KALDI</span>`;
        }

        return `
          <article
            class="countdown-card special-day-card ${stateCls}"
            data-accent="${escapeHtml(item.accent || 'cyan')}"
            title="${escapeHtml(item.title)} (${escapeHtml(item.dateText)})"
          >
            <div class="special-day-title">${escapeHtml(item.title)}</div>
            <div class="special-day-date ${item.isLongRange ? 'is-long-range' : ''}">${escapeHtml(item.dateText)}</div>
            <div class="special-day-footer">${statusHtml}</div>
          </article>
        `;
      })
      .join('');
  }

  function updateCountdownModeSwitchUi(showToggle, activeView) {
    if (!dom.countdownModeSwitch) return;
    dom.countdownModeSwitch.classList.toggle('hidden', !showToggle);
    if (!showToggle) return;

    dom.countdownModeSwitch.querySelectorAll('.mode-dot').forEach((dot) => {
      dot.classList.toggle('active', dot.dataset.mode === activeView);
    });
    dom.countdownModeSwitch.title =
      activeView === 'countdown'
        ? 'Şu an: Önemli Günler & Geri Sayım • Belirli Gün ve Haftalara geçmek için tıklayın'
        : 'Şu an: Belirli Gün ve Haftalar • Geri Sayıma geçmek için tıklayın';
  }

  function canAlternateSpecialDays() {
    const mode = state.data.settings?.specialDaysDisplayMode || 'alternate';
    const hasItems = (state.activeSpecialDays || []).length > 0;
    if (!hasItems || mode === 'off') return false;
    if (mode === 'activeOnly') return state.hasActiveSpecialDay;
    return true;
  }

  function armCountdownAlternateTimer() {
    if (state.specialDaysAlternateTimerId) {
      window.clearInterval(state.specialDaysAlternateTimerId);
      state.specialDaysAlternateTimerId = null;
    }
    if (!canAlternateSpecialDays()) return;

    const alternateMs = Math.max(4, CONFIG.SPECIAL_DAYS_ALTERNATE_SEC) * 1000;
    state.specialDaysAlternateTimerId = window.setInterval(() => {
      state.countdownCardView = state.countdownCardView === 'countdown' ? 'specialDays' : 'countdown';
      renderCountdownOrSpecialDaysCard(getNow(), true);
    }, alternateMs);
  }

  function renderCountdownOrSpecialDaysCard(now, animate = false) {
    const canToggle = canAlternateSpecialDays();
    const showingSpecial = canToggle && state.countdownCardView === 'specialDays';

    const applyVisuals = () => {
      updateCountdownModeSwitchUi(canToggle, showingSpecial ? 'specialDays' : 'countdown');

      if (dom.countdownCard) {
        dom.countdownCard.classList.toggle('special-days-mode', showingSpecial);
      }

      if (showingSpecial) {
        if (dom.countdownPanelTitle) dom.countdownPanelTitle.textContent = 'Belirli Gün ve Haftalar';
        if (dom.countdownPanelIcon) {
          dom.countdownPanelIcon.className = 'card-icon icon-cyan';
          dom.countdownPanelIcon.innerHTML = ICONS.specialDays;
        }
        if (dom.academicYearTag) {
          dom.academicYearTag.textContent = state.hasActiveSpecialDay ? 'Bugün / Yaklaşan' : 'MEB Çizelgesi';
        }
        dom.countdownGrid.innerHTML = buildSpecialDaysHtml();
        return;
      }

      const cfg = state.data.countdownsConfig || { items: [] };
      if (dom.countdownPanelTitle) dom.countdownPanelTitle.textContent = 'Önemli Günler & Geri Sayım';
      if (dom.countdownPanelIcon) {
        dom.countdownPanelIcon.className = 'card-icon icon-indigo';
        dom.countdownPanelIcon.innerHTML = ICONS.calendar;
      }
      if (dom.academicYearTag) {
        dom.academicYearTag.textContent = cfg.academicYear || '2026 – 2027 Eğitim Yılı';
      }
      dom.countdownGrid.innerHTML = buildCountdownsHtml(now);
    };

    if (state.countdownTransitionTimeoutId) {
      window.clearTimeout(state.countdownTransitionTimeoutId);
      state.countdownTransitionTimeoutId = null;
    }

    if (animate) {
      dom.countdownGrid.classList.add('is-transitioning');
      state.countdownTransitionTimeoutId = window.setTimeout(() => {
        state.countdownTransitionTimeoutId = null;
        applyVisuals();
        dom.countdownGrid.classList.remove('is-transitioning');
      }, 240);
    } else {
      dom.countdownGrid.classList.remove('is-transitioning');
      applyVisuals();
    }
  }

  function updateCountdownOrSpecialDaysForDate(now) {
    const evaluated = evaluateSpecialDaysForDate(now);
    state.activeSpecialDays = evaluated.items;
    state.hasActiveSpecialDay = evaluated.hasActive;

    clearCountdownCardTimers();

    if (!canAlternateSpecialDays()) {
      state.countdownCardView = 'countdown';
      renderCountdownOrSpecialDaysCard(now, false);
      return;
    }

    // Aktif gün/hafta varsa veya mevcut görünüm geçerliyse koru; yoksa Geri Sayım ile başla
    if (state.countdownCardView !== 'specialDays') {
      state.countdownCardView = 'countdown';
    }
    renderCountdownOrSpecialDaysCard(now, false);
    armCountdownAlternateTimer();
  }

  /* ==================== SAĞ ÜST: BUGÜNÜN NÖBETÇİLERİ ↔ BUGÜNÜN KİTAP TAVSİYESİ ==================== */
  function getDayOfYear(date) {
    const startUtc = Date.UTC(date.getFullYear(), 0, 1);
    const curUtc = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    return Math.floor((curUtc - startUtc) / 86400000) + 1;
  }

  function getActiveBooks() {
    const items = extractBooksList(state.data?.booksConfig);
    return items.filter((item) => item && item.active !== false && cleanDisplayText(item.title));
  }

  function getDailyBookForDate(now) {
    const activeBooks = getActiveBooks();
    if (!activeBooks.length) return null;
    const dayOfYear = getDayOfYear(now);
    const idx = ((dayOfYear - 1) % activeBooks.length + activeBooks.length) % activeBooks.length;
    return {
      book: activeBooks[idx],
      index: idx + 1,
      total: activeBooks.length
    };
  }

  function clearDutyCardTimers() {
    if (state.bookAlternateTimerId) {
      window.clearInterval(state.bookAlternateTimerId);
      state.bookAlternateTimerId = null;
    }
    if (state.dutyTransitionTimeoutId) {
      window.clearTimeout(state.dutyTransitionTimeoutId);
      state.dutyTransitionTimeoutId = null;
    }
  }

  function canAlternateDutyBook() {
    const mode = state.data.settings?.bookDisplayMode || 'alternate';
    return mode === 'alternate' && getActiveBooks().length > 0;
  }

  function updateDutyModeSwitchUi(showToggle, activeView) {
    if (!dom.dutyModeSwitch) return;
    if (showToggle) {
      dom.dutyModeSwitch.classList.remove('hidden');
    } else {
      dom.dutyModeSwitch.classList.add('hidden');
      return;
    }

    dom.dutyModeSwitch.querySelectorAll('.mode-dot').forEach((dot) => {
      dot.classList.toggle('active', dot.dataset.mode === activeView);
    });
    dom.dutyModeSwitch.title =
      activeView === 'duties'
        ? 'Şu an: Bugünün Nöbetçileri • Bugünün Kitap Tavsiyesine geçmek için tıklayın'
        : 'Şu an: Bugünün Kitap Tavsiyesi • Bugünün Nöbetçilerine geçmek için tıklayın';
  }

  function startDutyBookCycle() {
    if (state.bookAlternateTimerId) {
      window.clearInterval(state.bookAlternateTimerId);
      state.bookAlternateTimerId = null;
    }
    if (!canAlternateDutyBook()) return;

    const alternateMs = Math.max(4, CONFIG.BOOK_ALTERNATE_SEC) * 1000;
    state.bookAlternateTimerId = window.setInterval(() => {
      state.dutyCardView = state.dutyCardView === 'duties' ? 'book' : 'duties';
      renderDutyOrBookCard(getNow(), true);
    }, alternateMs);
  }

  function renderDuties(now) {
    const dayOfWeek = now.getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const effectiveKey = String(isWeekend ? 1 : dayOfWeek);
    const dutyData = state.data.dutiesDays[effectiveKey] || state.data.dutiesDays['1'];

    if (!dutyData) return;

    dom.dutyDayBadge.textContent = isWeekend ? 'Hafta Sonu' : (dutyData.dayName || TURKISH_DAYS[dayOfWeek]);

    if (dom.dutyVpBadge) {
      dom.dutyVpBadge.textContent = isWeekend
        ? 'HAFTA SONU — NÖBET YOK (PAZARTESİ PROGRAMI)'
        : 'NÖBETÇİ MÜDÜR YARDIMCISI';
    }

    dom.dutyVpName.textContent = dutyData.vicePrincipal || '—';

    const locations = dutyData.locations || [];
    dom.dutyList.style.gridTemplateRows = `repeat(${Math.max(1, locations.length)}, minmax(0, 1fr))`;

    dom.dutyList.innerHTML = locations
      .map((loc) => {
        const teachers = Array.isArray(loc.teachers) && loc.teachers.length > 0 ? loc.teachers : ['—'];
        const teachersHtml = teachers
          .map((t) => `<span class="duty-teacher-name">${escapeHtml(t)}</span>`)
          .join('<span class="duty-teacher-sep" aria-hidden="true">•</span>');

        return `
          <div class="duty-row">
            <span class="duty-area">${escapeHtml(loc.area)}</span>
            <div class="duty-teachers" title="${escapeHtml(teachers.join(' • '))}">${teachersHtml}</div>
          </div>
        `;
      })
      .join('');
  }

  function buildBookShowcaseHtml(bookInfo) {
    const { book, index, total } = bookInfo;
    const titleText = cleanDisplayText(book.title) || '—';
    const authorText = cleanDisplayText(book.author);
    const publisherText = cleanDisplayText(book.publisher);

    return `
      <div class="book-showcase-card">
        <div class="book-emblem-badge" aria-hidden="true">${ICONS.bookOpen}</div>
        <span class="book-kicker">GÜNÜN OKUMA ÖNERİSİ</span>
        <h3 class="book-title" title="${escapeHtml(titleText)}">${escapeHtml(titleText)}</h3>
        ${authorText ? `<div class="book-author-pill" title="${escapeHtml(authorText)}">${escapeHtml(authorText)}</div>` : ''}
        ${publisherText ? `<div class="book-publisher" title="${escapeHtml(publisherText)}">${escapeHtml(publisherText)}</div>` : ''}
      </div>
      <div class="book-footnote">
        AAL Okuma Listesi • Kitap #${escapeHtml(index)} / ${escapeHtml(total)}
      </div>
    `;
  }

  function renderDutyOrBookCard(now, animate = false) {
    const mode = state.data.settings?.bookDisplayMode || 'alternate';
    const bookInfo = getDailyBookForDate(now);
    const hasBooks = Boolean(bookInfo);
    const isWeekend = now.getDay() === 0 || now.getDay() === 6;
    const canToggle = mode === 'alternate' && hasBooks;
    const showingBook =
      hasBooks &&
      ((mode === 'weekendOnly' && isWeekend) || (canToggle && state.dutyCardView === 'book'));

    const applyVisuals = () => {
      updateDutyModeSwitchUi(canToggle, showingBook ? 'book' : 'duties');

      if (dom.dutyCard) {
        dom.dutyCard.classList.toggle('book-mode', showingBook);
      }

      if (showingBook) {
        if (dom.dutyPanelTitle) dom.dutyPanelTitle.textContent = 'Bugünün Kitap Tavsiyesi';
        if (dom.dutyPanelIcon) {
          dom.dutyPanelIcon.className = 'card-icon icon-indigo';
          dom.dutyPanelIcon.innerHTML = ICONS.bookOpen;
        }
        if (dom.dutyDayBadge) {
          dom.dutyDayBadge.textContent = `${now.getDate()} ${TURKISH_MONTHS[now.getMonth()]}`;
        }
        if (dom.bookContentWrap) {
          dom.bookContentWrap.innerHTML = buildBookShowcaseHtml(bookInfo);
          dom.bookContentWrap.classList.remove('hidden');
        }
        if (dom.dutyContentWrap) {
          dom.dutyContentWrap.classList.add('hidden');
        }
        return;
      }

      if (dom.dutyPanelTitle) dom.dutyPanelTitle.textContent = 'Bugünün Nöbetçileri';
      if (dom.dutyPanelIcon) {
        dom.dutyPanelIcon.className = 'card-icon icon-sky';
        dom.dutyPanelIcon.innerHTML = ICONS.shield;
      }
      if (dom.bookContentWrap) {
        dom.bookContentWrap.classList.add('hidden');
      }
      if (dom.dutyContentWrap) {
        dom.dutyContentWrap.classList.remove('hidden');
      }
      renderDuties(now);
    };

    if (state.dutyTransitionTimeoutId) {
      window.clearTimeout(state.dutyTransitionTimeoutId);
      state.dutyTransitionTimeoutId = null;
    }

    if (animate && dom.dutyContentWrap && dom.bookContentWrap) {
      dom.dutyContentWrap.classList.add('is-transitioning');
      dom.bookContentWrap.classList.add('is-transitioning');
      state.dutyTransitionTimeoutId = window.setTimeout(() => {
        state.dutyTransitionTimeoutId = null;
        applyVisuals();
        const visibleWrap = showingBook ? dom.bookContentWrap : dom.dutyContentWrap;
        void visibleWrap.offsetWidth;
        dom.dutyContentWrap.classList.remove('is-transitioning');
        dom.bookContentWrap.classList.remove('is-transitioning');
      }, 240);
    } else {
      if (dom.dutyContentWrap) dom.dutyContentWrap.classList.remove('is-transitioning');
      if (dom.bookContentWrap) dom.bookContentWrap.classList.remove('is-transitioning');
      applyVisuals();
    }
  }

  function updateDutyOrBookForDate(now) {
    clearDutyCardTimers();
    const mode = state.data.settings?.bookDisplayMode || 'alternate';
    const hasBooks = getActiveBooks().length > 0;
    const isWeekend = now.getDay() === 0 || now.getDay() === 6;

    if (mode === 'off' || !hasBooks) {
      state.dutyCardView = 'duties';
      renderDutyOrBookCard(now, false);
      return;
    }

    if (mode === 'weekendOnly') {
      state.dutyCardView = isWeekend ? 'book' : 'duties';
      renderDutyOrBookCard(now, false);
      return;
    }

    if (state.dutyCardView !== 'book') {
      state.dutyCardView = 'duties';
    }
    renderDutyOrBookCard(now, false);
    startDutyBookCycle();
  }

  /* ==================== SAĞ ALT: DOĞUM GÜNÜ KÖŞESİ & "GÜNÜN SÖZÜ" ==================== */
  function getInitials(fullName) {
    const parts = fullName.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase('tr-TR');
    return (parts[0][0] + parts[parts.length - 1][0]).toLocaleUpperCase('tr-TR');
  }

  function clearBottomCardTimers() {
    if (state.birthdayTimerId) {
      window.clearInterval(state.birthdayTimerId);
      state.birthdayTimerId = null;
    }
    if (state.quoteAlternateTimerId) {
      window.clearInterval(state.quoteAlternateTimerId);
      state.quoteAlternateTimerId = null;
    }
  }

  function updateModeSwitchUi(showToggle, activeView) {
    if (!dom.birthdayModeSwitch) return;
    dom.birthdayModeSwitch.classList.toggle('hidden', !showToggle);
    if (!showToggle) return;

    dom.birthdayModeSwitch.querySelectorAll('.mode-dot').forEach((dot) => {
      dot.classList.toggle('active', dot.dataset.mode === activeView);
    });
    dom.birthdayModeSwitch.title =
      activeView === 'birthday'
        ? 'Şu an: Doğum Günü • Günün Sözüne geçmek için tıklayın'
        : 'Şu an: Günün Sözü • Doğum Gününe geçmek için tıklayın';
  }

  function armAlternateTimer() {
    clearBottomCardTimers();
    const alternateMs = Math.max(4, CONFIG.QUOTE_ALTERNATE_SEC) * 1000;
    const totalBirthdayPages = Math.max(1, Math.ceil(state.todayBirthdays.length / CONFIG.BIRTHDAYS_PER_PAGE));

    state.quoteAlternateTimerId = window.setInterval(() => {
      if (state.bottomCardView === 'birthday') {
        state.bottomCardView = 'quote';
      } else {
        state.bottomCardView = 'birthday';
        if (totalBirthdayPages > 1) {
          state.birthdayPage = (state.birthdayPage + 1) % totalBirthdayPages;
        }
      }
      renderBirthdayOrQuoteCard(getNow(), true);
    }, alternateMs);
  }

  function updateBirthdaysForDate(now) {
    const day = now.getDate();
    const month = now.getMonth() + 1;

    if (state.data.hasRealBirthdays) {
      state.todayBirthdays = state.data.birthdayStudents.filter(
        (s) => s.day === day && s.month === month
      );
    } else {
      state.todayBirthdays = state.data.birthdayStudents.slice();
    }

    state.birthdayPage = 0;
    clearBottomCardTimers();

    const mode = state.data.settings?.quoteDisplayMode || 'alternate';
    const hasBirthdays = state.todayBirthdays.length > 0;

    if (mode === 'always' || !hasBirthdays) {
      state.bottomCardView = 'quote';
      renderBirthdayOrQuoteCard(now, false);
      return;
    }

    if (mode === 'fallback') {
      state.bottomCardView = 'birthday';
      renderBirthdayOrQuoteCard(now, false);
      if (state.todayBirthdays.length > CONFIG.BIRTHDAYS_PER_PAGE) {
        const totalPages = Math.ceil(state.todayBirthdays.length / CONFIG.BIRTHDAYS_PER_PAGE);
        state.birthdayTimerId = window.setInterval(() => {
          state.birthdayPage = (state.birthdayPage + 1) % totalPages;
          renderBirthdayOrQuoteCard(getNow(), true);
        }, CONFIG.BIRTHDAY_PAGE_INTERVAL_MS);
      }
      return;
    }

    // Varsayılan "alternate" modu: Doğum günü varsa dönüşümlü olarak hem Doğum Günü hem Günün Sözü göster
    state.bottomCardView = 'birthday';
    renderBirthdayOrQuoteCard(now, false);
    armAlternateTimer();
  }

  function buildQuoteCardHtml(now) {
    const quotes = state.data.quotes && state.data.quotes.length ? state.data.quotes : FALLBACK_QUOTES;
    const startOfYear = new Date(now.getFullYear(), 0, 0);
    const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / 86400000);
    const selected = quotes[Math.abs(dayOfYear) % quotes.length];

    return `
      <div class="quote-card">
        <span class="quote-mark" aria-hidden="true">“</span>
        <blockquote class="ataturk-quote">“${escapeHtml(selected.text)}”</blockquote>
        <div class="ataturk-author">— ${escapeHtml(selected.author)}</div>
      </div>
    `;
  }

  function buildBirthdaySliceHtml() {
    const perPage = CONFIG.BIRTHDAYS_PER_PAGE;
    const start = state.birthdayPage * perPage;
    const slice = state.todayBirthdays.slice(start, start + perPage);

    return slice
      .map(
        (student) => `
          <div class="birthday-item">
            <div class="birthday-person">
              <span class="birthday-avatar" aria-hidden="true">${escapeHtml(getInitials(student.name))}</span>
              <span class="birthday-name" title="${escapeHtml(student.name)}">${escapeHtml(student.name)}</span>
            </div>
            <span class="birthday-class">${escapeHtml(student.class || student.className || '')}</span>
          </div>
        `
      )
      .join('');
  }

  function renderBirthdayOrQuoteCard(now, animate = false) {
    const mode = state.data.settings?.quoteDisplayMode || 'alternate';
    const hasBirthdays = state.todayBirthdays.length > 0;
    const canAlternate = mode === 'alternate' && hasBirthdays;
    const showingQuote = state.bottomCardView === 'quote' || !hasBirthdays || mode === 'always';

    const applyVisuals = () => {
      updateModeSwitchUi(canAlternate, showingQuote ? 'quote' : 'birthday');

      if (showingQuote) {
        dom.birthdayCard.classList.add('quote-mode');
        dom.birthdayPanelTitle.textContent = 'Günün Sözü';
        dom.birthdayPanelIcon.className = 'card-icon icon-cyan';
        dom.birthdayPanelIcon.innerHTML = ICONS.quote;
        dom.birthdayCountBadge.textContent = `${now.getDate()} ${TURKISH_MONTHS[now.getMonth()]}`;
        dom.birthdayWish.classList.add('hidden');
        dom.birthdayList.innerHTML = buildQuoteCardHtml(now);
        return;
      }

      const total = state.todayBirthdays.length;
      const totalPages = Math.max(1, Math.ceil(total / CONFIG.BIRTHDAYS_PER_PAGE));
      if (state.birthdayPage >= totalPages) state.birthdayPage = 0;

      dom.birthdayCard.classList.remove('quote-mode');
      dom.birthdayPanelTitle.textContent = 'İyi Ki Doğdun!';
      dom.birthdayPanelIcon.className = 'card-icon icon-amber';
      dom.birthdayPanelIcon.innerHTML = ICONS.cake;
      dom.birthdayWish.classList.remove('hidden');
      dom.birthdayWish.textContent = 'Okulumuz adına sağlıklı, mutlu ve başarılı bir yaş dileriz!';
      dom.birthdayCountBadge.textContent =
        totalPages > 1
          ? `${total} Öğrenci • ${state.birthdayPage + 1}/${totalPages}`
          : `${total} Öğrenci`;
      dom.birthdayList.innerHTML = buildBirthdaySliceHtml();
    };

    if (state.birthdayTransitionTimeoutId) {
      window.clearTimeout(state.birthdayTransitionTimeoutId);
      state.birthdayTransitionTimeoutId = null;
    }

    if (animate) {
      dom.birthdayList.classList.add('is-transitioning');
      state.birthdayTransitionTimeoutId = window.setTimeout(() => {
        state.birthdayTransitionTimeoutId = null;
        applyVisuals();
        dom.birthdayList.classList.remove('is-transitioning');
      }, 240);
    } else {
      dom.birthdayList.classList.remove('is-transitioning');
      applyVisuals();
    }
  }

  /* ==================== ALT BAR: KESİNTİSİZ KAYAN YAZI BANDI ==================== */
  function renderTicker() {
    const cfg = state.data.tickerConfig || { speedSec: 38, items: [] };
    const activeItems = (cfg.items || []).filter((item) => item.active !== false && item.text);

    if (!activeItems.length) {
      dom.tickerTrack.innerHTML = '';
      return;
    }

    const speedSec = Number(cfg.speedSec) >= 12 ? Number(cfg.speedSec) : 38;
    dom.tickerTrack.style.setProperty('--ticker-duration', `${speedSec}s`);

    const buildGroup = () =>
      `<div class="ticker-group">${activeItems
        .map((item) => {
          const cls = item.highlight ? 'ticker-item is-highlight' : 'ticker-item';
          return `<span class="${cls}">${escapeHtml(item.text)}</span><span class="ticker-sep" aria-hidden="true">◆</span>`;
        })
        .join('')}</div>`;

    // Kesintisiz sonsuz döngü: aynı içeriği iki kez koyup -50% kaydır
    dom.tickerTrack.innerHTML = buildGroup() + buildGroup();
  }

  /* ==================== CANLI HAVA DURUMU (OPEN-METEO) ==================== */
  function getWeatherVisual(code, isDay) {
    if (code === 0) {
      return {
        label: isDay ? 'Açık' : 'Açık Gece',
        svg: isDay
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>'
      };
    }
    if (code <= 3) {
      return {
        label: code === 3 ? 'Kapalı' : 'Parçalı Bulutlu',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"></path></svg>'
      };
    }
    if (code === 45 || code === 48) {
      return {
        label: 'Sisli',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"></path><path d="M3 19h18M5 22h14"></path></svg>'
      };
    }
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
      return {
        label: 'Yağmurlu',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"></path><path d="M8 19v2M12 17v4M16 19v2"></path></svg>'
      };
    }
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
      return {
        label: 'Karlı',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"></path><path d="M8 19h.01M12 19h.01M16 19h.01M10 22h.01M14 22h.01"></path></svg>'
      };
    }
    return {
      label: 'Sağanak / Fırtına',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973"></path><path d="m13 12-3 5h4l-3 5"></path></svg>'
    };
  }

  function renderWeatherValues({ temp, code, isDay, city, fromCache = false }) {
    const visual = getWeatherVisual(code, isDay);
    dom.weatherTemp.textContent = `${temp}°C`;
    dom.weatherCity.textContent = `${city} • ${visual.label}`;
    dom.weatherIcon.innerHTML = visual.svg;
    dom.weatherWidget.title = `${city}: ${temp}°C, ${visual.label}${fromCache ? ' (Önbellek)' : ''}`;
  }

  function loadCachedWeather(city, lat, lon) {
    try {
      const raw = localStorage.getItem(WEATHER_CACHE_KEY);
      if (!raw) return null;
      const cached = JSON.parse(raw);
      if (
        cached &&
        typeof cached.temp === 'number' &&
        typeof cached.savedAt === 'number' &&
        Date.now() - cached.savedAt <= CONFIG.WEATHER_CACHE_MAX_MS
      ) {
        const cachedCity = String(cached.city || '').trim().toLocaleLowerCase('tr-TR');
        const targetCity = String(city || '').trim().toLocaleLowerCase('tr-TR');
        if (cachedCity !== targetCity) return null;
        if (
          typeof cached.lat === 'number' &&
          typeof cached.lon === 'number' &&
          (Math.abs(cached.lat - lat) > 0.01 || Math.abs(cached.lon - lon) > 0.01)
        ) {
          return null;
        }
        return { ...cached, city };
      }
    } catch (_err) {
      // localStorage kısıtlıysa sessiz geç
    }
    return null;
  }

  async function fetchCityWeather() {
    const { lat, lon, city } = state.data.settings;
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,weather_code,is_day&timezone=Europe%2FIstanbul`;

    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 7000);
      const response = await fetch(url, { signal: controller.signal });
      window.clearTimeout(timeoutId);

      if (!response.ok) throw new Error('Weather HTTP error');
      const json = await response.json();
      if (!json.current || typeof json.current.temperature_2m !== 'number') {
        throw new Error('Weather payload invalid');
      }

      const payload = {
        temp: Math.round(json.current.temperature_2m),
        code: json.current.weather_code,
        isDay: json.current.is_day === 1,
        city,
        lat,
        lon,
        savedAt: Date.now()
      };

      try {
        localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(payload));
      } catch (_err) {}

      renderWeatherValues(payload);
    } catch (_err) {
      // İnternet yoksa aynı şehir için son 6 saat içindeki önbellek hava durumunu göster, yoksa sadece şehir adı
      const cached = loadCachedWeather(city, lat, lon);
      if (cached) {
        renderWeatherValues({ ...cached, fromCache: true });
      } else {
        dom.weatherTemp.textContent = '';
        dom.weatherCity.textContent = city;
      }
    }
  }

  /* ==================== ARKA PLANDA OTOMATİK VERİ YENİLEME ==================== */
  function hasChanged(key, payload) {
    const sig = JSON.stringify(payload);
    if (state.signatures[key] === sig) return false;
    state.signatures[key] = sig;
    return true;
  }

  async function pollDynamicContent() {
    const now = getNow();
    const [settingsJson, announcementsJson, countdownsJson, specialDaysJson, tickerJson, quotesJson, booksJson] = await Promise.all([
      fetchJsonSafe('data/settings.json', 'data/settings.json'),
      fetchJsonSafe('data/announcements.json', 'data/announcements.json'),
      fetchJsonSafe('data/countdowns.json', 'data/countdowns.json'),
      fetchJsonSafe('data/special-days.json', 'data/special-days.json'),
      fetchJsonSafe('data/ticker.json', 'data/ticker.json'),
      fetchJsonSafe('data/quotes.json', 'data/quotes.json'),
      fetchJsonSafe('data/books.json', 'data/books.json')
    ]);

    if (settingsJson) {
      const normalized = normalizeSettings(settingsJson, getFallbackBoardData().school);
      if (hasChanged('settings', normalized)) {
        state.data.settings = normalized;
        applySettings(normalized, true);
      }
    }

    if (announcementsJson && Array.isArray(announcementsJson.items) && hasChanged('announcements', announcementsJson)) {
      state.data.announcementsConfig = announcementsJson;
      renderAnnouncementsShowcase(now);
    }

    if (countdownsJson && Array.isArray(countdownsJson.items) && hasChanged('countdowns', countdownsJson)) {
      state.data.countdownsConfig = countdownsJson;
      renderCountdownOrSpecialDaysCard(now, false);
    }

    if (specialDaysJson && Array.isArray(specialDaysJson.items) && hasChanged('specialDays', specialDaysJson)) {
      state.data.specialDaysConfig = specialDaysJson;
      updateCountdownOrSpecialDaysForDate(now);
    }

    if (tickerJson && Array.isArray(tickerJson.items) && hasChanged('ticker', tickerJson)) {
      state.data.tickerConfig = tickerJson;
      renderTicker();
    }

    if (quotesJson && Array.isArray(quotesJson.items) && quotesJson.items.length > 0 && hasChanged('quotes', quotesJson.items)) {
      state.data.quotes = quotesJson.items;
      if (state.bottomCardView === 'quote' || state.todayBirthdays.length === 0) {
        renderBirthdayOrQuoteCard(now, false);
      }
    }

    if (booksJson) {
      const nextBooksItems = extractBooksList(booksJson);
      if (hasChanged('books', nextBooksItems)) {
        state.data.booksConfig = { totalBooks: nextBooksItems.length, items: nextBooksItems };
        updateDutyOrBookForDate(now);
      }
    }
  }

  async function pollCoreSchoolData() {
    const now = getNow();
    const [scheduleJson, dutiesJson, birthdaysJson] = await Promise.all([
      fetchJsonSafe('data/schedule.json', 'data/schedule.json'),
      fetchJsonSafe('data/duties.json', 'data/duties.json'),
      fetchJsonSafe('data/birthdays.json', 'data/birthdays.json')
    ]);

    if (
      scheduleJson &&
      Array.isArray(scheduleJson.classes) &&
      hasChanged('schedule', {
        classes: scheduleJson.classes,
        bellSchedule: scheduleJson.bellSchedule || null
      })
    ) {
      state.data.classes = scheduleJson.classes;
      state.data.rawBellSchedule = scheduleJson.bellSchedule || null;
      state.data.bellSchedule = normalizeBellSchedule(
        scheduleJson.bellSchedule,
        getFallbackBoardData().bellSchedule
      );
      const updatedBell = evaluateBellStatus(now);
      renderBellStatus(updatedBell);
      state.activeLessonKey = `${updatedBell.displayDay}-${updatedBell.displayPeriod}-${updatedBell.visualState}`;
      renderLessonsPage(updatedBell, false);
    }

    if (dutiesJson && dutiesJson.days && hasChanged('duties', dutiesJson.days)) {
      state.data.dutiesDays = dutiesJson.days;
      if (state.dutyCardView === 'duties') {
        renderDuties(now);
      }
    }

    if (birthdaysJson && Array.isArray(birthdaysJson.students) && hasChanged('birthdays', birthdaysJson.students)) {
      state.data.birthdayStudents = birthdaysJson.students;
      state.data.hasRealBirthdays = true;
      updateBirthdaysForDate(now);
    }
  }

  function startContentAutoPolling() {
    if (state.contentPollTimerId) window.clearInterval(state.contentPollTimerId);
    state.contentPollTimerId = window.setInterval(pollDynamicContent, CONFIG.CONTENT_POLL_SEC * 1000);
  }

  function startCoreAutoPolling() {
    if (state.corePollTimerId) window.clearInterval(state.corePollTimerId);
    state.corePollTimerId = window.setInterval(pollCoreSchoolData, CONFIG.CORE_DATA_POLL_MS);
  }

  /* ==================== 7/24 KİOSK KONFORU & TV EKRAN KORUMA ==================== */
  function startBurnInPixelShift() {
    if (state.pixelShiftTimerId) window.clearInterval(state.pixelShiftTimerId);
    const offsets = [
      [0, 0], [2, 0], [2, 2], [0, 2],
      [-2, 2], [-2, 0], [-2, -2], [0, -2]
    ];
    state.pixelShiftTimerId = window.setInterval(() => {
      state.pixelShiftStep = (state.pixelShiftStep + 1) % offsets.length;
      const [dx, dy] = offsets[state.pixelShiftStep];
      if (dom.dashboardShell) {
        dom.dashboardShell.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      }
    }, CONFIG.PIXEL_SHIFT_MS);
  }

  function setupKioskCursorAutoHide() {
    const isFullscreenLike = () =>
      Boolean(document.fullscreenElement) ||
      (window.innerWidth >= screen.width - 2 && window.innerHeight >= screen.height - 2);

    const scheduleHide = () => {
      document.body.classList.remove('cursor-hidden');
      if (state.cursorHideTimeoutId) {
        window.clearTimeout(state.cursorHideTimeoutId);
        state.cursorHideTimeoutId = null;
      }
      if (isFullscreenLike()) {
        state.cursorHideTimeoutId = window.setTimeout(() => {
          if (isFullscreenLike()) {
            document.body.classList.add('cursor-hidden');
          }
        }, CONFIG.CURSOR_HIDE_MS);
      }
    };

    ['mousemove', 'mousedown', 'keydown', 'touchstart'].forEach((ev) => {
      document.addEventListener(ev, scheduleHide, { passive: true });
    });
    document.addEventListener('fullscreenchange', scheduleHide);
    window.addEventListener('resize', scheduleHide);
    scheduleHide();
  }

  async function requestScreenWakeLock() {
    if (!('wakeLock' in navigator) || typeof navigator.wakeLock?.request !== 'function') return;
    try {
      if (state.wakeLockSentinel && !state.wakeLockSentinel.released) return;
      state.wakeLockSentinel = await navigator.wakeLock.request('screen');
    } catch (_err) {
      // Kiosk/tarayıcı izin vermezse sessizce geç
    }
  }

  function setupWakeLock() {
    requestScreenWakeLock();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        requestScreenWakeLock();
      }
    });
  }

  /* ==================== TAM EKRAN (FULLSCREEN API) ==================== */
  function setupFullscreenControl() {
    const updateIcon = () => {
      const isFs = Boolean(document.fullscreenElement);
      dom.fsEnterIcon.classList.toggle('hidden', isFs);
      dom.fsExitIcon.classList.toggle('hidden', !isFs);
    };

    dom.fullscreenBtn.addEventListener('click', async () => {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        } else {
          await document.exitFullscreen();
        }
      } catch (_err) {
        // Kiosk tarayıcısında izin verilmezse sessiz kal
      }
    });

    document.addEventListener('fullscreenchange', updateIcon);
  }

  /* ==================== ANA SANİYELİK DÖNGÜ & GECE YARISI KONTROLÜ ==================== */
  function tickClockAndBell(forceRefresh = false) {
    const now = getNow();
    const realTodayKey = toIsoDateValue(new Date());

    // Gerçek saatte gece yarısı geçişi olursa okul verilerini anında tazele
    if (state.lastRealDayKey && state.lastRealDayKey !== realTodayKey) {
      state.lastRealDayKey = realTodayKey;
      pollCoreSchoolData();
      pollDynamicContent();
    } else if (!state.lastRealDayKey) {
      state.lastRealDayKey = realTodayKey;
    }

    setTextIfChanged(dom.liveClock, `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`);
    setTextIfChanged(dom.liveDate, formatTurkishDate(now));

    const bellStatus = evaluateBellStatus(now);
    renderBellStatus(bellStatus);

    const lessonKey = `${bellStatus.displayDay}-${bellStatus.displayPeriod}-${bellStatus.visualState}`;
    if (forceRefresh || lessonKey !== state.activeLessonKey) {
      state.activeLessonKey = lessonKey;
      renderLessonsPage(bellStatus, false);
      resetLessonPageTimer();
    }

    const dateKey = toIsoDateValue(now);
    if (forceRefresh || dateKey !== state.lastRenderedDateKey) {
      state.lastRenderedDateKey = dateKey;
      state.lastDutyDayKey = now.getDay();
      updateCountdownOrSpecialDaysForDate(now);
      updateBirthdaysForDate(now);
      updateDutyOrBookForDate(now);
      renderAnnouncementsShowcase(now);
    }
  }

  /* ==================== BAŞLATMA ==================== */
  async function bootstrap() {
    state.data = await DataProvider.loadAll();

    // İlk veri imzalarını kaydet (gereksiz yeniden çizimleri önler)
    state.signatures = {
      settings: JSON.stringify(state.data.settings),
      announcements: JSON.stringify(state.data.announcementsConfig),
      countdowns: JSON.stringify(state.data.countdownsConfig),
      specialDays: JSON.stringify(state.data.specialDaysConfig),
      ticker: JSON.stringify(state.data.tickerConfig),
      quotes: JSON.stringify(state.data.quotes),
      books: JSON.stringify(extractBooksList(state.data.booksConfig)),
      schedule: JSON.stringify({
        classes: state.data.classes,
        bellSchedule: state.data.rawBellSchedule || null
      }),
      duties: JSON.stringify(state.data.dutiesDays),
      birthdays: JSON.stringify(state.data.birthdayStudents)
    };

    applySettings(state.data.settings);

    dom.lessonsPageIndicator.addEventListener('click', () => {
      state.lessonPage = (state.lessonPage + 1) % state.totalLessonPages;
      renderLessonsPage(evaluateBellStatus(getNow()), true);
      resetLessonPageTimer();
    });

    if (dom.countdownModeSwitch) {
      dom.countdownModeSwitch.addEventListener('click', () => {
        if (!canAlternateSpecialDays()) return;
        state.countdownCardView = state.countdownCardView === 'countdown' ? 'specialDays' : 'countdown';
        renderCountdownOrSpecialDaysCard(getNow(), true);
        armCountdownAlternateTimer();
      });
    }

    if (dom.dutyModeSwitch) {
      dom.dutyModeSwitch.addEventListener('click', () => {
        if (!canAlternateDutyBook()) return;
        state.dutyCardView = state.dutyCardView === 'duties' ? 'book' : 'duties';
        renderDutyOrBookCard(getNow(), true);
        startDutyBookCycle();
      });
    }

    if (dom.birthdayModeSwitch) {
      dom.birthdayModeSwitch.addEventListener('click', () => {
        if (state.todayBirthdays.length === 0) return;
        state.bottomCardView = state.bottomCardView === 'birthday' ? 'quote' : 'birthday';
        renderBirthdayOrQuoteCard(getNow(), true);
        if ((state.data.settings?.quoteDisplayMode || 'alternate') === 'alternate') {
          armAlternateTimer();
        }
      });
    }

    renderTicker();
    setupFullscreenControl();
    if (dom.adminBtn) {
      dom.adminBtn.addEventListener('click', () => {
        window.open('admin.html', '_blank', 'noopener');
      });
    }
    setupTestPopoverControls();
    checkUrlSimulationParams();

    // İlk çizim ve saniyelik motor
    tickClockAndBell(true);
    window.setInterval(() => tickClockAndBell(false), 1000);

    // Hava durumu, arka plan veri tazeleme ve 7/24 Kiosk koruma özellikleri
    fetchCityWeather();
    window.setInterval(fetchCityWeather, CONFIG.WEATHER_REFRESH_MS);
    startContentAutoPolling();
    startCoreAutoPolling();
    startBurnInPixelShift();
    setupKioskCursorAutoHide();
    setupWakeLock();
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
