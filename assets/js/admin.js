/**
 * ============================================================================
 * ATATÜRK ANADOLU LİSESİ — YÖNETİCİ PANELİ
 * ============================================================================
 * Yerel `pano_sunucu.py` API'si ile PIN + Bearer token korumalı tam CRUD yönetimi.
 */

(function initAdminPanel() {
  'use strict';

  const SESSION_TOKEN_KEY = 'aal_admin_token';

  const CATEGORY_LABELS = {
    ONEMLI: 'ÖNEMLİ',
    HABER: 'HABER',
    ETKINLIK: 'ETKİNLİK',
    BASARI: 'BAŞARI',
    DUYURU: 'DUYURU'
  };

  const CATEGORY_PILL_CLASS = {
    ONEMLI: 'pill-red',
    HABER: 'pill-blue',
    ETKINLIK: 'pill-cyan',
    BASARI: 'pill-emerald',
    DUYURU: 'pill-indigo'
  };

  const LAYOUT_LABELS = {
    text: 'Metin',
    stacked: 'Yatay Haber',
    split: 'Görsel + Metin',
    poster: 'Tam Afiş'
  };

  const TAB_TITLES = {
    announcements: 'Duyurular & Afişler',
    countdowns: 'Geri Sayım Sayaçları',
    'special-days': 'Belirli Gün ve Haftalar',
    ticker: 'Kayan Yazı Bandı',
    excel: 'Excel Verileri & Senkronizasyon',
    quotes: 'Günün Sözleri',
    books: 'Kitap Tavsiyeleri',
    settings: 'Pano Ayarları & Güvenlik'
  };

  const TR_MONTHS = [
    'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
    'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
  ];

  const state = {
    token: sessionStorage.getItem(SESSION_TOKEN_KEY) || '',
    status: null,
    announcements: { defaultDurationSec: 9, items: [] },
    countdowns: { academicYear: '2026 – 2027 Eğitim Yılı', items: [] },
    specialDays: { source: 'T.C. Millî Eğitim Bakanlığı Belirli Gün ve Haftalar Çizelgesi', items: [] },
    ticker: { speedSec: 38, items: [] },
    quotes: { items: [] },
    books: { totalBooks: 0, items: [] },
    settings: {},
    posters: [],
    mebScanResults: []
  };

  /* ==================== YARDIMCILAR ==================== */
  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type = 'success') {
    const container = $('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    window.setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      window.setTimeout(() => toast.remove(), 260);
    }, 3400);
  }

  function setLastSaved(label) {
    const nowStr = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    $('lastSavedStatus').textContent = `${label} • ${nowStr}`;
  }

  function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Dosya okunamadı.'));
      reader.readAsDataURL(file);
    });
  }

  function formatShortIso(iso) {
    if (!iso) return '—';
    return iso.replace('T', ' ').slice(0, 16);
  }

  function makeId(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  /* ==================== API İSTEMCİSİ ==================== */
  async function apiFetch(url, options = {}) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
    if (state.token) {
      headers.Authorization = `Bearer ${state.token}`;
    }

    const res = await fetch(url, {
      ...options,
      headers,
      cache: 'no-store'
    });

    let json = {};
    try {
      json = await res.json();
    } catch (_err) {
      json = { ok: false, error: `Sunucu yanıtı çözümlenemedi (HTTP ${res.status})` };
    }

    if (res.status === 405 || (res.status === 404 && url.startsWith('/api/'))) {
      showServerWarning();
      throw new Error('Pano sunucusu (port 8080) bulunamadı; lütfen http://localhost:8080/admin.html adresinden açın.');
    }

    if (res.status === 401 && url !== '/api/login') {
      handleSessionExpired();
      throw new Error('Oturum süresi doldu.');
    }

    if (!res.ok) {
      throw new Error(json.error || `İstek başarısız (HTTP ${res.status})`);
    }
    return json;
  }

  /* ==================== SUNUCU SAĞLIK KONTROLÜ (405 / file:// KORUMASI) ==================== */
  function showServerWarning() {
    const box = $('serverWarningBox');
    if (box) box.classList.remove('hidden');
  }

  function hideServerWarning() {
    const box = $('serverWarningBox');
    if (box) box.classList.add('hidden');
  }

  async function checkApiHealth() {
    if (window.location.protocol === 'file:') {
      showServerWarning();
      return false;
    }

    try {
      const controller = new AbortController();
      const tId = window.setTimeout(() => controller.abort(), 4000);
      const res = await fetch(`/api/ping?t=${Date.now()}`, {
        cache: 'no-store',
        signal: controller.signal
      });
      window.clearTimeout(tId);
      if (!res.ok) {
        showServerWarning();
        return false;
      }
      const data = await res.json();
      if (data && data.ok === true && data.service === 'dijital-okul-panosu') {
        hideServerWarning();
        return true;
      }
      showServerWarning();
      return false;
    } catch (_err) {
      showServerWarning();
      return false;
    }
  }

  /* ==================== OTURUM & GİRİŞ ==================== */
  function showLoginScreen() {
    $('adminApp').classList.add('hidden');
    $('loginScreen').classList.remove('hidden');
    $('pinInput').value = '';
    $('pinInput').focus();
  }

  function showAdminApp() {
    $('loginScreen').classList.add('hidden');
    $('adminApp').classList.remove('hidden');
  }

  function handleSessionExpired() {
    state.token = '';
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
    showLoginScreen();
    showToast('Oturum süresi doldu, lütfen tekrar giriş yapın.', 'error');
  }

  async function tryRestoreSession() {
    const serverOk = await checkApiHealth();
    if (!serverOk) {
      showLoginScreen();
      return;
    }

    if (!state.token) {
      showLoginScreen();
      return;
    }
    try {
      await loadAllAdminData();
      showAdminApp();
    } catch (_err) {
      state.token = '';
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
      showLoginScreen();
    }
  }

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = $('pinInput').value.trim();
    const errEl = $('loginError');
    const btn = $('loginSubmitBtn');

    errEl.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Doğrulanıyor...';

    try {
      const res = await apiFetch('/api/login', {
        method: 'POST',
        body: JSON.stringify({ pin })
      });
      state.token = res.token;
      sessionStorage.setItem(SESSION_TOKEN_KEY, state.token);
      await loadAllAdminData();
      showAdminApp();
      showToast('Yönetici paneline hoş geldiniz!', 'success');
    } catch (err) {
      errEl.textContent = err.message || 'Giriş başarısız.';
      errEl.classList.remove('hidden');
      $('pinInput').select();
    } finally {
      btn.disabled = false;
      btn.textContent = 'Giriş Yap';
    }
  });

  $('logoutBtn').addEventListener('click', async () => {
    try {
      await apiFetch('/api/logout', { method: 'POST', body: '{}' });
    } catch (_err) {
      // Sunucu yanıt vermese de yerel oturumu kapat
    }
    state.token = '';
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
    showLoginScreen();
    showToast('Oturum kapatıldı.', 'info');
  });

  /* ==================== SEKME GEÇİŞİ ==================== */
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tab}`));
      $('activeTabTitle').textContent = TAB_TITLES[tab] || '';
    });
  });

  /* ==================== TÜM VERİLERİ YÜKLE ==================== */
  async function loadAllAdminData() {
    const [statusRes, annRes, cdRes, sdRes, tkRes, qtRes, bkRes, setRes, postersRes] = await Promise.all([
      apiFetch('/api/status'),
      apiFetch('/api/data/announcements'),
      apiFetch('/api/data/countdowns'),
      apiFetch('/api/data/special-days').catch(() => ({ data: { source: '', items: [] } })),
      apiFetch('/api/data/ticker'),
      apiFetch('/api/data/quotes'),
      apiFetch('/api/data/books').catch(() => ({ data: { totalBooks: 0, items: [] } })),
      apiFetch('/api/data/settings'),
      apiFetch('/api/posters')
    ]);

    state.status = statusRes;
    state.announcements = annRes.data;
    state.countdowns = cdRes.data;
    state.specialDays = sdRes.data || { items: [] };
    state.ticker = tkRes.data;
    state.quotes = qtRes.data;
    state.books = bkRes.data || { totalBooks: 0, items: [] };
    state.settings = setRes.data;
    state.posters = postersRes.items || [];

    renderStatusSummary();
    renderAnnouncementsTab();
    renderPosterGallery();
    renderCountdownsTab();
    renderSpecialDaysTab();
    renderTickerTab();
    renderQuotesTab();
    renderBooksTab();
    renderSettingsTab();
    updateNavBadges();
  }

  function updateNavBadges() {
    $('navCountAnnouncements').textContent = String((state.announcements.items || []).length);
    $('navCountCountdowns').textContent = String((state.countdowns.items || []).length);
    const activeSd = (state.specialDays.items || []).filter((x) => x.active !== false).length;
    if ($('navCountSpecialDays')) $('navCountSpecialDays').textContent = String(activeSd);
    $('navCountTicker').textContent = String((state.ticker.items || []).length);
    $('navCountQuotes').textContent = String((state.quotes.items || []).length);
    const activeBk = (state.books.items || []).filter((x) => x.active !== false).length;
    if ($('navCountBooks')) $('navCountBooks').textContent = String(activeBk);
  }

  function renderStatusSummary() {
    const st = state.status;
    if (!st) return;

    $('sidebarLanUrl').textContent = `http://${st.localIp}:${st.port}`;
    $('statStudents').textContent = String(st.counts.students ?? '—');
    $('statBirthdayClasses').textContent = `${st.counts.birthdayClasses ?? 0} şube öğrenci verisi`;
    $('statClasses').textContent = String(st.counts.classes ?? '—');
    $('statDutyDays').textContent = String(st.counts.dutyDays ?? '—');

    if ($('statBooks')) {
      const totalBk = st.counts.books ?? (state.books.items || []).length;
      const activeBk = st.counts.activeBooks ?? st.booksCount ?? totalBk;
      $('statBooks').textContent = String(totalBk);
      if ($('statActiveBooks')) {
        $('statActiveBooks').textContent = `${activeBk} aktif kitap önerisi`;
      }
    }

    const schUpd = st.files?.schedule?.updatedAt || st.serverTime;
    $('statUpdatedAt').textContent = formatShortIso(schUpd);
  }

  /* ==================== 1) DUYURULAR & AFİŞLER ==================== */
  async function persistAnnouncements(msg = 'Duyurular kaydedildi.') {
    const res = await apiFetch('/api/data/announcements', {
      method: 'POST',
      body: JSON.stringify(state.announcements)
    });
    state.announcements = res.data;
    renderAnnouncementsTab();
    updateNavBadges();
    setLastSaved('Duyurular güncellendi');
    showToast(msg, 'success');
  }

  function renderAnnouncementsTab() {
    $('annDefaultDuration').value = state.announcements.defaultDurationSec || 9;
    const listEl = $('announcementsList');
    const items = state.announcements.items || [];

    if (!items.length) {
      listEl.innerHTML = '<div class="empty-state">Henüz duyuru eklenmemiş. Sağdaki formdan ilk duyuruyu oluşturabilirsiniz.</div>';
      return;
    }

    listEl.innerHTML = items
      .map((item, idx) => {
        const pillCls = CATEGORY_PILL_CLASS[item.category] || 'pill-indigo';
        const thumbHtml = item.image
          ? `<img class="list-thumb" src="${escapeHtml(item.image)}" alt="" />`
          : '';
        const rangeInfo =
          item.startDate || item.endDate
            ? ` • Yayın: ${item.startDate || '...'} → ${item.endDate || '...'}`
            : '';

        return `
          <div class="list-card ${item.active === false ? 'is-inactive' : ''}">
            <div class="list-card-main">
              ${thumbHtml}
              <div class="list-info">
                <div class="list-title-row">
                  <span class="pill ${pillCls}">${escapeHtml(item.categoryLabel || item.category)}</span>
                  <span class="pill pill-muted">${escapeHtml(LAYOUT_LABELS[item.layout] || 'Metin')}</span>
                  <span class="list-title">${escapeHtml(item.title)}</span>
                </div>
                <div class="list-sub">
                  ${escapeHtml(item.dateLabel || 'Tarih yok')} • ${item.durationSec || state.announcements.defaultDurationSec || 9} sn${escapeHtml(rangeInfo)}
                </div>
              </div>
            </div>

            <div class="list-actions">
              <button type="button" class="btn btn-sm btn-ghost" data-ann-action="up" data-idx="${idx}" title="Yukarı Taşı" ${idx === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" class="btn btn-sm btn-ghost" data-ann-action="down" data-idx="${idx}" title="Aşağı Taşı" ${idx === items.length - 1 ? 'disabled' : ''}>↓</button>
              <button type="button" class="btn btn-sm ${item.active === false ? 'btn-ghost' : 'btn-secondary'}" data-ann-action="toggle" data-idx="${idx}">
                ${item.active === false ? 'Pasif' : 'Aktif'}
              </button>
              <button type="button" class="btn btn-sm btn-ghost" data-ann-action="edit" data-idx="${idx}">Düzenle</button>
              <button type="button" class="btn btn-sm btn-danger-ghost" data-ann-action="delete" data-idx="${idx}">Sil</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  $('announcementsList').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-ann-action]');
    if (!btn) return;
    const action = btn.dataset.annAction;
    const idx = Number(btn.dataset.idx);
    const items = state.announcements.items;
    if (!items[idx]) return;

    try {
      if (action === 'up' && idx > 0) {
        [items[idx - 1], items[idx]] = [items[idx], items[idx - 1]];
        await persistAnnouncements('Duyuru sırası güncellendi.');
      } else if (action === 'down' && idx < items.length - 1) {
        [items[idx + 1], items[idx]] = [items[idx], items[idx + 1]];
        await persistAnnouncements('Duyuru sırası güncellendi.');
      } else if (action === 'toggle') {
        items[idx].active = items[idx].active === false ? true : false;
        await persistAnnouncements(items[idx].active ? 'Duyuru yayına alındı.' : 'Duyuru pasifleştirildi.');
      } else if (action === 'edit') {
        populateAnnouncementForm(items[idx]);
      } else if (action === 'delete') {
        if (!window.confirm(`"${items[idx].title}" duyurusu silinsin mi?`)) return;
        const deletedId = items[idx].id;
        items.splice(idx, 1);
        if ($('annEditId').value && $('annEditId').value === deletedId) {
          resetAnnouncementForm();
        }
        await persistAnnouncements('Duyuru silindi.');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  function populateAnnouncementForm(item) {
    $('annEditId').value = item.id;
    $('annFormHeading').textContent = 'Duyuruyu Düzenle';
    $('annCancelEditBtn').classList.remove('hidden');
    $('annSubmitBtn').textContent = 'Değişiklikleri Kaydet';

    $('annLayout').value = item.layout || 'text';
    $('annCategory').value = item.category || 'DUYURU';
    $('annTitle').value = item.title || '';
    $('annBody').value = item.body || '';
    $('annDateLabel').value = item.dateLabel || '';
    $('annDuration').value = item.durationSec || state.announcements.defaultDurationSec || 9;
    $('annStartDate').value = item.startDate || '';
    $('annEndDate').value = item.endDate || '';
    $('annMetaTags').value = (item.metaTags || []).join(', ');
    $('annFooterLeft').value = item.footerLeft || '';
    $('annFooterRight').value = item.footerRight || '';
    $('annSourceUrl').value = item.sourceUrl || '';
    $('annImage').value = item.image || '';
    $('annActive').checked = item.active !== false;

    updatePosterPreview(item.image || '');
    renderPosterGallery();
  }

  function resetAnnouncementForm() {
    $('announcementForm').reset();
    $('annEditId').value = '';
    $('annFormHeading').textContent = 'Yeni Duyuru / Afiş Ekle';
    $('annCancelEditBtn').classList.add('hidden');
    $('annSubmitBtn').textContent = 'Duyuruyu Kaydet ve Yayınla';
    $('annDuration').value = state.announcements.defaultDurationSec || 9;
    $('annActive').checked = true;
    $('annImage').value = '';
    $('annSourceUrl').value = '';
    updatePosterPreview('');
    renderPosterGallery();
  }

  $('annCancelEditBtn').addEventListener('click', resetAnnouncementForm);

  /* ---------- MEB Okul Web Sitesi Tarayıcı & Tekil Link Çekici ---------- */
  $('mebPanelToggleBtn').addEventListener('click', () => {
    const body = $('mebImportBody');
    const isHidden = body.classList.toggle('hidden');
    $('mebPanelToggleBtn').textContent = isHidden ? 'Göster' : 'Gizle';
  });

  function renderMebScanResults() {
    const container = $('mebScannedList');
    const items = state.mebScanResults || [];
    if (!items.length) {
      container.innerHTML = '<div class="empty-state compact-empty">Bu sayfada listelenecek haber veya duyuru bulunamadı.</div>';
      return;
    }

    container.innerHTML = items
      .map(
        (item, idx) => `
          <div class="meb-result-row">
            <div class="meb-result-info">
              <div class="meb-result-title">${escapeHtml(item.title)}</div>
              <div class="meb-result-meta">
                <span>${escapeHtml(item.dateLabel || 'Tarih belirtilmemiş')}</span>
                <span>•</span>
                <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener">Sayfayı Aç ↗</a>
              </div>
            </div>
            <div class="meb-result-actions">
              ${
                item.alreadyAdded
                  ? '<span class="pill pill-emerald">Eklendi ✓</span>'
                  : `<button type="button" class="btn btn-sm btn-primary" data-meb-add="${idx}">Panoya Ekle</button>`
              }
            </div>
          </div>
        `
      )
      .join('');
  }

  async function scanMebList(url, kind) {
    const cleanUrl = String(url || '').trim();
    if (!cleanUrl) {
      showToast('Lütfen geçerli bir MEB liste adresi girin.', 'error');
      return;
    }

    $('mebListUrlInput').value = cleanUrl;
    const container = $('mebScannedList');
    const scanBtn = $('mebScanSubmitBtn');
    const newsBtn = $('mebScanNewsBtn');
    const annBtn = $('mebScanAnnBtn');

    [scanBtn, newsBtn, annBtn].forEach((b) => { if (b) b.disabled = true; });
    container.innerHTML = '<div class="empty-state compact-empty">MEB web sitesi taranıyor, lütfen bekleyin...</div>';

    try {
      const res = await apiFetch('/api/meb/fetch-list', {
        method: 'POST',
        body: JSON.stringify({ url: cleanUrl, kind, limit: 12 })
      });
      state.mebScanResults = res.items || [];
      renderMebScanResults();
      showToast(`MEB sitesinden ${state.mebScanResults.length} içerik listelendi.`, 'success');
    } catch (err) {
      container.innerHTML = `<div class="empty-state compact-empty">Hata: ${escapeHtml(err.message)}</div>`;
      showToast(err.message, 'error');
    } finally {
      [scanBtn, newsBtn, annBtn].forEach((b) => { if (b) b.disabled = false; });
    }
  }

  $('mebScanNewsBtn').addEventListener('click', () => {
    const url = state.settings?.mebNewsUrl || 'https://ornekokul.meb.k12.tr/icerikler/listele_230102_Haberler';
    scanMebList(url, 'haber');
  });

  $('mebScanAnnBtn').addEventListener('click', () => {
    const url = state.settings?.mebAnnouncementsUrl || 'https://ornekokul.meb.k12.tr/icerikler/listele_230103_Duyurular';
    scanMebList(url, 'duyuru');
  });

  $('mebListScanForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const url = $('mebListUrlInput').value.trim();
    const kind = url.toLowerCase().includes('duyuru') ? 'duyuru' : 'haber';
    scanMebList(url, kind);
  });

  $('mebScannedList').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-meb-add]');
    if (!btn) return;
    const idx = Number(btn.dataset.mebAdd);
    const entry = state.mebScanResults[idx];
    if (!entry) return;

    btn.disabled = true;
    btn.textContent = 'Çekiliyor...';

    try {
      const res = await apiFetch('/api/meb/fetch-item', {
        method: 'POST',
        body: JSON.stringify({ url: entry.url, downloadImage: true })
      });
      const fetched = res.item;
      const newRecord = {
        id: makeId('meb'),
        active: true,
        layout: fetched.layout || (fetched.image ? 'stacked' : 'text'),
        category: fetched.category || (entry.kind === 'duyuru' ? 'DUYURU' : 'HABER'),
        categoryLabel: fetched.categoryLabel || CATEGORY_LABELS[fetched.category] || 'HABER',
        title: fetched.title || entry.title,
        body: fetched.body || '',
        image: fetched.image || '',
        dateLabel: fetched.dateLabel || entry.dateLabel || '',
        metaTags: [],
        footerLeft: fetched.footerLeft || 'Okul Web Sitesi',
        footerRight: fetched.footerRight || '',
        sourceUrl: fetched.sourceUrl || entry.url,
        startDate: '',
        endDate: '',
        durationSec: state.announcements.defaultDurationSec || 10
      };

      state.announcements.items.unshift(newRecord);
      await persistAnnouncements(`"${newRecord.title}" panoya eklendi.`);
      entry.alreadyAdded = true;
      renderMebScanResults();

      const postersRes = await apiFetch('/api/posters');
      state.posters = postersRes.items || [];
      renderPosterGallery();
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Panoya Ekle';
      showToast(err.message, 'error');
    }
  });

  $('mebFetchSingleBtn').addEventListener('click', async () => {
    const rawUrl = $('mebSingleUrlInput').value.trim();
    if (!rawUrl) {
      showToast('Lütfen önce bir MEB haber veya duyuru linki yapıştırın.', 'error');
      return;
    }

    const btn = $('mebFetchSingleBtn');
    btn.disabled = true;
    btn.textContent = 'Çekiliyor...';

    try {
      const res = await apiFetch('/api/meb/fetch-item', {
        method: 'POST',
        body: JSON.stringify({ url: rawUrl, downloadImage: true })
      });
      const item = res.item;

      $('annLayout').value = item.layout || (item.image ? 'stacked' : 'text');
      $('annCategory').value = CATEGORY_LABELS[item.category] ? item.category : 'HABER';
      $('annTitle').value = item.title || '';
      $('annBody').value = item.body || '';
      $('annDateLabel').value = item.dateLabel || '';
      $('annFooterLeft').value = item.footerLeft || 'Okul Web Sitesi';
      $('annFooterRight').value = item.footerRight || '';
      $('annSourceUrl').value = item.sourceUrl || rawUrl;
      $('annImage').value = item.image || '';
      $('annActive').checked = true;

      updatePosterPreview(item.image || '');
      const postersRes = await apiFetch('/api/posters');
      state.posters = postersRes.items || [];
      renderPosterGallery();
      showToast('MEB içeriği forma aktarıldı! Kontrol edip Kaydet butonuna basabilirsiniz.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Linkten Çek';
    }
  });

  $('saveAnnDefaultsBtn').addEventListener('click', async () => {
    const val = Math.max(3, Math.min(120, Number($('annDefaultDuration').value) || 9));
    state.announcements.defaultDurationSec = val;
    try {
      await persistAnnouncements(`Varsayılan slayt süresi ${val} sn olarak kaydedildi.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('announcementForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = $('annEditId').value;
    const category = $('annCategory').value;
    const tags = $('annMetaTags').value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const record = {
      id: editId || makeId('ann'),
      active: $('annActive').checked,
      layout: $('annLayout').value,
      category,
      categoryLabel: CATEGORY_LABELS[category] || category,
      title: $('annTitle').value.trim(),
      body: $('annBody').value.trim(),
      image: $('annImage').value.trim(),
      dateLabel: $('annDateLabel').value.trim(),
      metaTags: tags,
      footerLeft: $('annFooterLeft').value.trim(),
      footerRight: $('annFooterRight').value.trim(),
      sourceUrl: $('annSourceUrl').value.trim(),
      startDate: $('annStartDate').value,
      endDate: $('annEndDate').value,
      durationSec: Math.max(3, Math.min(120, Number($('annDuration').value) || 9))
    };

    try {
      if (editId) {
        const idx = state.announcements.items.findIndex((x) => x.id === editId);
        if (idx >= 0) {
          state.announcements.items[idx] = record;
          await persistAnnouncements('Duyuru güncellendi.');
        } else {
          record.id = makeId('ann');
          state.announcements.items.unshift(record);
          await persistAnnouncements('Düzenlenen duyuru listeden silinmiş olduğu için yeni duyuru olarak eklendi.');
        }
      } else {
        state.announcements.items.unshift(record);
        await persistAnnouncements('Yeni duyuru eklendi ve yayına alındı.');
      }
      resetAnnouncementForm();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  /* ---------- Afiş Görseli Yükleme & Galeri ---------- */
  function updatePosterPreview(url) {
    const box = $('annPosterPreviewBox');
    const img = $('annPosterPreviewImg');
    if (url && url.trim()) {
      img.src = url.trim();
      box.classList.remove('hidden');
    } else {
      img.src = '';
      box.classList.add('hidden');
    }
  }

  $('annImage').addEventListener('input', () => {
    updatePosterPreview($('annImage').value);
    renderPosterGallery();
  });

  $('clearPosterBtn').addEventListener('click', () => {
    $('annImage').value = '';
    updatePosterPreview('');
    renderPosterGallery();
  });

  function renderPosterGallery() {
    const gallery = $('posterGallery');
    const selectedUrl = $('annImage').value.trim();

    if (!state.posters.length) {
      gallery.innerHTML = '<span class="panel-hint">Henüz kayıtlı afiş yok.</span>';
      return;
    }

    gallery.innerHTML = state.posters
      .map(
        (p) => `
          <div class="gallery-item ${p.url === selectedUrl ? 'selected' : ''}" data-poster-url="${escapeHtml(p.url)}" title="${escapeHtml(p.filename)}">
            <img src="${escapeHtml(p.url)}" alt="${escapeHtml(p.filename)}" />
            <button type="button" class="gallery-del-btn" data-delete-poster="${escapeHtml(p.filename)}" title="Afişi Sil">&times;</button>
          </div>
        `
      )
      .join('');
  }

  $('posterGallery').addEventListener('click', async (e) => {
    const delBtn = e.target.closest('[data-delete-poster]');
    if (delBtn) {
      e.stopPropagation();
      const fname = delBtn.dataset.deletePoster;
      if (!window.confirm(`"${fname}" afiş görseli kalıcı olarak silinsin mi?`)) return;
      try {
        await apiFetch(`/api/posters/${encodeURIComponent(fname)}`, { method: 'DELETE' });
        const postersRes = await apiFetch('/api/posters');
        state.posters = postersRes.items || [];
        if ($('annImage').value.endsWith(`/${fname}`)) {
          $('annImage').value = '';
          updatePosterPreview('');
        }
        renderPosterGallery();
        showToast('Afiş görseli silindi.', 'info');
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }

    const item = e.target.closest('[data-poster-url]');
    if (item) {
      const url = item.dataset.posterUrl;
      $('annImage').value = url;
      updatePosterPreview(url);
      if ($('annLayout').value === 'text') {
        $('annLayout').value = 'poster';
      }
      renderPosterGallery();
    }
  });

  async function uploadPosterFile(file) {
    if (!file) return;
    try {
      showToast('Afiş yükleniyor...', 'info');
      const contentBase64 = await readFileAsBase64(file);
      const res = await apiFetch('/api/upload/poster', {
        method: 'POST',
        body: JSON.stringify({ filename: file.name, contentBase64 })
      });
      $('annImage').value = res.url;
      updatePosterPreview(res.url);
      if ($('annLayout').value === 'text') {
        $('annLayout').value = 'poster';
      }
      const postersRes = await apiFetch('/api/posters');
      state.posters = postersRes.items || [];
      renderPosterGallery();
      showToast(`Afiş yüklendi: ${res.filename}`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  $('posterBrowseBtn').addEventListener('click', () => $('posterFileInput').click());
  $('posterFileInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) uploadPosterFile(file);
    e.target.value = '';
  });

  const dropzone = $('posterDropzone');
  ['dragenter', 'dragover'].forEach((ev) => {
    dropzone.addEventListener(ev, (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
  });
  ['dragleave', 'drop'].forEach((ev) => {
    dropzone.addEventListener(ev, (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
    });
  });
  dropzone.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) uploadPosterFile(file);
  });

  /* ==================== 2) GERİ SAYIM SAYAÇLARI ==================== */
  async function persistCountdowns(msg = 'Geri sayım sayaçları kaydedildi.') {
    const res = await apiFetch('/api/data/countdowns', {
      method: 'POST',
      body: JSON.stringify(state.countdowns)
    });
    state.countdowns = res.data;
    renderCountdownsTab();
    updateNavBadges();
    setLastSaved('Geri sayımlar güncellendi');
    showToast(msg, 'success');
  }

  function renderCountdownsTab() {
    $('cdAcademicYear').value = state.countdowns.academicYear || '';
    const listEl = $('countdownsList');
    const items = state.countdowns.items || [];

    if (!items.length) {
      listEl.innerHTML = '<div class="empty-state">Kayıtlı geri sayım hedefi yok.</div>';
      return;
    }

    const today = new Date();
    const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    listEl.innerHTML = items
      .map((item, idx) => {
        const [y, m, d] = (item.targetDate || '2027-01-01').split('-').map(Number);
        const diff = Math.round((new Date(y, m - 1, d) - todayMid) / 86400000);
        const diffText = diff > 0 ? `${diff} gün kaldı` : diff === 0 ? 'BUGÜN!' : 'Tarihi geçti';

        return `
          <div class="list-card ${item.active === false ? 'is-inactive' : ''}">
            <div class="list-card-main">
              <div class="list-info">
                <div class="list-title-row">
                  <span class="pill pill-${escapeHtml(item.accent || 'cyan')}">${escapeHtml(diffText)}</span>
                  ${item.pinned ? '<span class="pill pill-amber">📌 Sabit</span>' : ''}
                  <span class="list-title">${escapeHtml(item.title)}</span>
                </div>
                <div class="list-sub">${escapeHtml(item.targetDate)}${item.subtitle ? ` • ${escapeHtml(item.subtitle)}` : ''}</div>
              </div>
            </div>

            <div class="list-actions">
              <button type="button" class="btn btn-sm ${item.pinned ? 'btn-secondary' : 'btn-ghost'}" data-cd-action="pin" data-idx="${idx}" title="Ana Ekrana Sabitle">📌</button>
              <button type="button" class="btn btn-sm ${item.active === false ? 'btn-ghost' : 'btn-secondary'}" data-cd-action="toggle" data-idx="${idx}">
                ${item.active === false ? 'Pasif' : 'Aktif'}
              </button>
              <button type="button" class="btn btn-sm btn-ghost" data-cd-action="edit" data-idx="${idx}">Düzenle</button>
              <button type="button" class="btn btn-sm btn-danger-ghost" data-cd-action="delete" data-idx="${idx}">Sil</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  $('saveAcademicYearBtn').addEventListener('click', async () => {
    state.countdowns.academicYear = $('cdAcademicYear').value.trim();
    try {
      await persistCountdowns('Eğitim yılı etiketi güncellendi.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('countdownsList').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-cd-action]');
    if (!btn) return;
    const action = btn.dataset.cdAction;
    const idx = Number(btn.dataset.idx);
    const items = state.countdowns.items;
    if (!items[idx]) return;

    try {
      if (action === 'pin') {
        items[idx].pinned = !items[idx].pinned;
        await persistCountdowns(items[idx].pinned ? 'Hedef ana ekrana sabitlendi.' : 'Sabitleme kaldırıldı.');
      } else if (action === 'toggle') {
        items[idx].active = items[idx].active === false ? true : false;
        await persistCountdowns('Sayaç durumu güncellendi.');
      } else if (action === 'edit') {
        const it = items[idx];
        $('cdEditId').value = it.id;
        $('cdFormHeading').textContent = 'Geri Sayımı Düzenle';
        $('cdCancelEditBtn').classList.remove('hidden');
        $('cdTitle').value = it.title || '';
        $('cdTargetDate').value = it.targetDate || '';
        $('cdAccent').value = it.accent || 'cyan';
        $('cdSubtitle').value = it.subtitle || '';
        $('cdPinned').checked = Boolean(it.pinned);
        $('cdActive').checked = it.active !== false;
      } else if (action === 'delete') {
        if (!window.confirm(`"${items[idx].title}" sayacı silinsin mi?`)) return;
        const deletedId = items[idx].id;
        items.splice(idx, 1);
        if ($('cdEditId').value && $('cdEditId').value === deletedId) {
          resetCountdownForm();
        }
        await persistCountdowns('Sayaç silindi.');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  function resetCountdownForm() {
    $('countdownForm').reset();
    $('cdEditId').value = '';
    $('cdFormHeading').textContent = 'Yeni Geri Sayım Ekle';
    $('cdCancelEditBtn').classList.add('hidden');
    $('cdActive').checked = true;
    $('cdPinned').checked = false;
  }

  $('cdCancelEditBtn').addEventListener('click', resetCountdownForm);

  $('countdownForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = $('cdEditId').value;
    const rec = {
      id: editId || makeId('cd'),
      active: $('cdActive').checked,
      pinned: $('cdPinned').checked,
      title: $('cdTitle').value.trim(),
      targetDate: $('cdTargetDate').value,
      accent: $('cdAccent').value,
      subtitle: $('cdSubtitle').value.trim()
    };

    try {
      if (editId) {
        const idx = state.countdowns.items.findIndex((x) => x.id === editId);
        if (idx >= 0) {
          state.countdowns.items[idx] = rec;
          await persistCountdowns('Geri sayım güncellendi.');
        } else {
          rec.id = makeId('cd');
          state.countdowns.items.push(rec);
          await persistCountdowns('Düzenlenen sayaç listeden silinmiş olduğu için yeni sayaç olarak eklendi.');
        }
      } else {
        state.countdowns.items.push(rec);
        await persistCountdowns('Yeni geri sayım eklendi.');
      }
      resetCountdownForm();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  /* ==================== 2B) BELİRLİ GÜN VE HAFTALAR ==================== */
  function formatSpecialDayDateLabel(item) {
    const sm = Number(item.startMonth) || 1;
    const sd = Number(item.startDay) || 1;
    const em = Number(item.endMonth) || sm;
    const ed = Number(item.endDay) || sd;
    const sMon = TR_MONTHS[sm - 1] || '';
    const eMon = TR_MONTHS[em - 1] || sMon;
    if (sm === em && sd === ed) return `${sd} ${sMon}`;
    if (sm === em) return `${sd} – ${ed} ${sMon}`;
    return `${sd} ${sMon} – ${ed} ${eMon}`;
  }

  function sortSpecialDaysInPlace() {
    if (!Array.isArray(state.specialDays.items)) state.specialDays.items = [];
    state.specialDays.items.sort((a, b) => {
      if ((a.startMonth || 0) !== (b.startMonth || 0)) return (a.startMonth || 0) - (b.startMonth || 0);
      if ((a.startDay || 0) !== (b.startDay || 0)) return (a.startDay || 0) - (b.startDay || 0);
      if ((a.endMonth || 0) !== (b.endMonth || 0)) return (a.endMonth || 0) - (b.endMonth || 0);
      return (a.endDay || 0) - (b.endDay || 0);
    });
  }

  async function persistSpecialDays(msg = 'Belirli gün ve haftalar kaydedildi.') {
    sortSpecialDaysInPlace();
    const res = await apiFetch('/api/data/special-days', {
      method: 'POST',
      body: JSON.stringify(state.specialDays)
    });
    state.specialDays = res.data;
    renderSpecialDaysTab();
    updateNavBadges();
    setLastSaved('Belirli günler güncellendi');
    showToast(msg, 'success');
  }

  function normalizeTrSearch(str) {
    return String(str || '').replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase().trim();
  }

  function renderSpecialDaysTab() {
    const listEl = $('specialDaysList');
    if (!listEl) return;
    sortSpecialDaysInPlace();

    const query = normalizeTrSearch($('sdSearchInput')?.value || '');
    const monthFilter = Number($('sdMonthFilter')?.value || 0);
    const items = state.specialDays.items || [];

    const filtered = items.filter((item) => {
      if (monthFilter > 0 && Number(item.startMonth) !== monthFilter && Number(item.endMonth) !== monthFilter) {
        return false;
      }
      if (query) {
        const hay = normalizeTrSearch(`${item.title} ${formatSpecialDayDateLabel(item)}`);
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      listEl.innerHTML = '<div class="empty-state">Seçili filtreye uygun belirli gün veya hafta bulunamadı.</div>';
      return;
    }

    listEl.innerHTML = filtered
      .map((item) => {
        const dateLabel = formatSpecialDayDateLabel(item);
        const typeLabel = item.type === 'hafta' ? 'Hafta' : 'Gün';
        return `
          <div class="list-card ${item.active === false ? 'is-inactive' : ''}">
            <div class="list-card-main">
              <div class="list-info">
                <div class="list-title-row">
                  <span class="pill pill-${escapeHtml(item.accent || 'cyan')}">${escapeHtml(dateLabel)}</span>
                  <span class="pill pill-muted">${escapeHtml(typeLabel)}</span>
                  <span class="list-title">${escapeHtml(item.title)}</span>
                </div>
              </div>
            </div>

            <div class="list-actions">
              <button type="button" class="btn btn-sm ${item.active === false ? 'btn-ghost' : 'btn-secondary'}" data-sd-action="toggle" data-id="${escapeHtml(item.id)}">
                ${item.active === false ? 'Pasif' : 'Aktif'}
              </button>
              <button type="button" class="btn btn-sm btn-ghost" data-sd-action="edit" data-id="${escapeHtml(item.id)}">Düzenle</button>
              <button type="button" class="btn btn-sm btn-danger-ghost" data-sd-action="delete" data-id="${escapeHtml(item.id)}">Sil</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  $('sdSearchInput')?.addEventListener('input', renderSpecialDaysTab);
  $('sdMonthFilter')?.addEventListener('change', renderSpecialDaysTab);

  // Tek gün seçiliyse başlangıç tarihi değişince bitiş tarihini otomatik eşitle
  function syncSingleDayEndDate() {
    if ($('sdType')?.value === 'gun') {
      $('sdEndMonth').value = $('sdStartMonth').value;
      $('sdEndDay').value = $('sdStartDay').value;
    }
  }
  $('sdType')?.addEventListener('change', syncSingleDayEndDate);
  $('sdStartMonth')?.addEventListener('change', syncSingleDayEndDate);
  $('sdStartDay')?.addEventListener('input', syncSingleDayEndDate);

  $('specialDaysList')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-sd-action]');
    if (!btn) return;
    const action = btn.dataset.sdAction;
    const id = btn.dataset.id;
    const idx = (state.specialDays.items || []).findIndex((x) => x.id === id);
    if (idx < 0) return;

    const item = state.specialDays.items[idx];
    try {
      if (action === 'toggle') {
        item.active = item.active === false ? true : false;
        await persistSpecialDays(item.active ? 'Kayıt aktifleştirildi.' : 'Kayıt pasifleştirildi.');
      } else if (action === 'edit') {
        $('sdEditId').value = item.id;
        $('sdFormHeading').textContent = 'Belirli Gün / Haftayı Düzenle';
        $('sdCancelEditBtn').classList.remove('hidden');
        $('sdTitle').value = item.title || '';
        $('sdType').value = item.type === 'hafta' ? 'hafta' : 'gun';
        $('sdAccent').value = item.accent || 'cyan';
        $('sdStartMonth').value = String(item.startMonth || 1);
        $('sdStartDay').value = String(item.startDay || 1);
        $('sdEndMonth').value = String(item.endMonth || item.startMonth || 1);
        $('sdEndDay').value = String(item.endDay || item.startDay || 1);
        $('sdActive').checked = item.active !== false;
      } else if (action === 'delete') {
        if (!window.confirm(`"${item.title}" kaydı silinsin mi?`)) return;
        state.specialDays.items.splice(idx, 1);
        if ($('sdEditId').value === id) resetSpecialDayForm();
        await persistSpecialDays('Belirli gün/hafta kaydı silindi.');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  function resetSpecialDayForm() {
    $('specialDayForm')?.reset();
    if ($('sdEditId')) $('sdEditId').value = '';
    if ($('sdFormHeading')) $('sdFormHeading').textContent = 'Yeni Belirli Gün / Hafta Ekle';
    $('sdCancelEditBtn')?.classList.add('hidden');
    if ($('sdActive')) $('sdActive').checked = true;
    if ($('sdStartDay')) $('sdStartDay').value = '1';
    if ($('sdEndDay')) $('sdEndDay').value = '1';
  }

  $('sdCancelEditBtn')?.addEventListener('click', resetSpecialDayForm);

  $('specialDayForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = $('sdEditId').value;
    const typeVal = $('sdType').value === 'hafta' ? 'hafta' : 'gun';
    const sm = Math.max(1, Math.min(12, Number($('sdStartMonth').value) || 1));
    const sd = Math.max(1, Math.min(31, Number($('sdStartDay').value) || 1));
    const em = typeVal === 'gun' ? sm : Math.max(1, Math.min(12, Number($('sdEndMonth').value) || sm));
    const ed = typeVal === 'gun' ? sd : Math.max(1, Math.min(31, Number($('sdEndDay').value) || sd));

    const rec = {
      id: editId || makeId('sd'),
      title: $('sdTitle').value.trim(),
      startMonth: sm,
      startDay: sd,
      endMonth: em,
      endDay: ed,
      type: (sm === em && sd === ed) ? 'gun' : 'hafta',
      accent: $('sdAccent').value || 'cyan',
      active: $('sdActive').checked
    };

    try {
      if (editId) {
        const idx = state.specialDays.items.findIndex((x) => x.id === editId);
        if (idx >= 0) {
          state.specialDays.items[idx] = rec;
          await persistSpecialDays('Belirli gün/hafta kaydı güncellendi.');
        } else {
          rec.id = makeId('sd');
          state.specialDays.items.push(rec);
          await persistSpecialDays('Yeni belirli gün/hafta eklendi.');
        }
      } else {
        state.specialDays.items.push(rec);
        await persistSpecialDays('Yeni belirli gün/hafta eklendi.');
      }
      resetSpecialDayForm();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  /* ==================== 3) KAYAN YAZI BANDI ==================== */
  async function persistTicker(msg = 'Kayan yazı bandı kaydedildi.') {
    const res = await apiFetch('/api/data/ticker', {
      method: 'POST',
      body: JSON.stringify(state.ticker)
    });
    state.ticker = res.data;
    renderTickerTab();
    updateNavBadges();
    setLastSaved('Kayan yazı güncellendi');
    showToast(msg, 'success');
  }

  function renderTickerTab() {
    const speed = state.ticker.speedSec || 38;
    $('tickerSpeedRange').value = speed;
    $('tickerSpeedValue').textContent = String(speed);

    const listEl = $('tickerList');
    const items = state.ticker.items || [];

    if (!items.length) {
      listEl.innerHTML = '<div class="empty-state">Kayan yazı satırı bulunmuyor.</div>';
      return;
    }

    listEl.innerHTML = items
      .map(
        (item, idx) => `
          <div class="list-card ${item.active === false ? 'is-inactive' : ''}">
            <div class="list-card-main">
              <div class="list-info">
                <div class="list-title-row">
                  ${item.highlight ? '<span class="pill pill-amber">⭐ Vurgulu</span>' : '<span class="pill pill-muted">Normal</span>'}
                  <span class="list-title">${escapeHtml(item.text)}</span>
                </div>
              </div>
            </div>

            <div class="list-actions">
              <button type="button" class="btn btn-sm btn-ghost" data-tk-action="up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" class="btn btn-sm btn-ghost" data-tk-action="down" data-idx="${idx}" ${idx === items.length - 1 ? 'disabled' : ''}>↓</button>
              <button type="button" class="btn btn-sm ${item.highlight ? 'btn-secondary' : 'btn-ghost'}" data-tk-action="highlight" data-idx="${idx}" title="Vurguyu Değiştir">⭐</button>
              <button type="button" class="btn btn-sm ${item.active === false ? 'btn-ghost' : 'btn-secondary'}" data-tk-action="toggle" data-idx="${idx}">
                ${item.active === false ? 'Pasif' : 'Aktif'}
              </button>
              <button type="button" class="btn btn-sm btn-ghost" data-tk-action="edit" data-idx="${idx}">Düzenle</button>
              <button type="button" class="btn btn-sm btn-danger-ghost" data-tk-action="delete" data-idx="${idx}">Sil</button>
            </div>
          </div>
        `
      )
      .join('');
  }

  $('tickerSpeedRange').addEventListener('input', () => {
    $('tickerSpeedValue').textContent = $('tickerSpeedRange').value;
  });

  $('saveTickerSpeedBtn').addEventListener('click', async () => {
    state.ticker.speedSec = Number($('tickerSpeedRange').value) || 38;
    try {
      await persistTicker(`Kayan yazı akış süresi ${state.ticker.speedSec} sn olarak kaydedildi.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('tickerList').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-tk-action]');
    if (!btn) return;
    const action = btn.dataset.tkAction;
    const idx = Number(btn.dataset.idx);
    const items = state.ticker.items;
    if (!items[idx]) return;

    try {
      if (action === 'up' && idx > 0) {
        [items[idx - 1], items[idx]] = [items[idx], items[idx - 1]];
        await persistTicker('Kayan yazı sırası güncellendi.');
      } else if (action === 'down' && idx < items.length - 1) {
        [items[idx + 1], items[idx]] = [items[idx], items[idx + 1]];
        await persistTicker('Kayan yazı sırası güncellendi.');
      } else if (action === 'highlight') {
        items[idx].highlight = !items[idx].highlight;
        await persistTicker('Vurgu durumu güncellendi.');
      } else if (action === 'toggle') {
        items[idx].active = items[idx].active === false ? true : false;
        await persistTicker('Kayan yazı durumu güncellendi.');
      } else if (action === 'edit') {
        $('tkEditId').value = items[idx].id;
        $('tkFormHeading').textContent = 'Kayan Duyuruyu Düzenle';
        $('tkCancelEditBtn').classList.remove('hidden');
        $('tkText').value = items[idx].text || '';
        $('tkHighlight').checked = Boolean(items[idx].highlight);
        $('tkActive').checked = items[idx].active !== false;
      } else if (action === 'delete') {
        if (!window.confirm('Bu kayan duyuru satırı silinsin mi?')) return;
        const deletedId = items[idx].id;
        items.splice(idx, 1);
        if ($('tkEditId').value && $('tkEditId').value === deletedId) {
          resetTickerForm();
        }
        await persistTicker('Kayan duyuru silindi.');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  function resetTickerForm() {
    $('tickerForm').reset();
    $('tkEditId').value = '';
    $('tkFormHeading').textContent = 'Yeni Kayan Duyuru Ekle';
    $('tkCancelEditBtn').classList.add('hidden');
    $('tkActive').checked = true;
  }

  $('tkCancelEditBtn').addEventListener('click', resetTickerForm);

  $('tickerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = $('tkEditId').value;
    const rec = {
      id: editId || makeId('tk'),
      active: $('tkActive').checked,
      text: $('tkText').value.trim(),
      highlight: $('tkHighlight').checked
    };

    try {
      if (editId) {
        const idx = state.ticker.items.findIndex((x) => x.id === editId);
        if (idx >= 0) {
          state.ticker.items[idx] = rec;
          await persistTicker('Kayan duyuru güncellendi.');
        } else {
          rec.id = makeId('tk');
          state.ticker.items.unshift(rec);
          await persistTicker('Düzenlenen kayan duyuru listeden silinmiş olduğu için yeni duyuru olarak eklendi.');
        }
      } else {
        state.ticker.items.unshift(rec);
        await persistTicker('Yeni kayan duyuru eklendi.');
      }
      resetTickerForm();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  /* ==================== 4) EXCEL & SENKRONİZASYON ==================== */
  $('syncExcelBtn').addEventListener('click', async () => {
    const btn = $('syncExcelBtn');
    const logEl = $('excelLogConsole');
    btn.disabled = true;
    logEl.textContent = 'veri_guncelle.py çalıştırılıyor, lütfen bekleyin...';

    try {
      const res = await apiFetch('/api/sync-excel', { method: 'POST', body: '{}' });
      logEl.textContent = (res.stdout || '') + (res.stderr ? `\n[STDERR]\n${res.stderr}` : '');
      if (res.summary) {
        state.status = res.summary;
        renderStatusSummary();
      }
      try {
        const bkRes = await apiFetch('/api/data/books');
        state.books = bkRes.data || { totalBooks: 0, items: [] };
        renderBooksTab();
        updateNavBadges();
      } catch (_err) {}
      setLastSaved('Excel senkronize edildi');
      showToast('Tüm Excel verileri başarıyla güncellendi!', 'success');
    } catch (err) {
      logEl.textContent = `[HATA] ${err.message}`;
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  document.querySelectorAll('.excel-upload-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const type = btn.dataset.type;
      const inputEl = $(btn.dataset.input);
      const file = inputEl?.files?.[0];
      if (!file) {
        showToast('Lütfen önce bir .xls veya .xlsx dosyası seçin.', 'error');
        return;
      }

      const logEl = $('excelLogConsole');
      btn.disabled = true;
      logEl.textContent = `"${file.name}" yükleniyor ve veri_guncelle.py çalıştırılıyor...`;

      try {
        const contentBase64 = await readFileAsBase64(file);
        const res = await apiFetch('/api/upload/excel', {
          method: 'POST',
          body: JSON.stringify({ type, filename: file.name, contentBase64 })
        });
        const backupInfo =
          res.backedUpFiles && res.backedUpFiles.length
            ? `[YEDEK] Önceki dosya(lar) backups/ klasörüne taşındı: ${res.backedUpFiles.join(', ')}\n\n`
            : '';
        logEl.textContent = backupInfo + (res.stdout || '') + (res.stderr ? `\n[STDERR]\n${res.stderr}` : '');
        if (res.summary) {
          state.status = res.summary;
          renderStatusSummary();
        }
        if (type === 'books') {
          try {
            const bkRes = await apiFetch('/api/data/books');
            state.books = bkRes.data || { totalBooks: 0, items: [] };
            renderBooksTab();
            updateNavBadges();
          } catch (_err) {}
        }
        inputEl.value = '';
        setLastSaved('Excel yüklendi');
        showToast(`"${file.name}" yüklendi ve pano verileri güncellendi!`, 'success');
      } catch (err) {
        logEl.textContent = `[HATA] ${err.message}`;
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });
  });

  /* ==================== 5) GÜNÜN SÖZLERİ ==================== */
  async function persistQuotes(msg = 'Özdeyiş havuzu kaydedildi.') {
    const res = await apiFetch('/api/data/quotes', {
      method: 'POST',
      body: JSON.stringify(state.quotes)
    });
    state.quotes = res.data;
    renderQuotesTab();
    updateNavBadges();
    setLastSaved('Günün sözleri güncellendi');
    showToast(msg, 'success');
  }

  function renderQuotesTab() {
    const listEl = $('quotesList');
    const items = state.quotes.items || [];

    if (!items.length) {
      listEl.innerHTML = '<div class="empty-state">Henüz özdeyiş eklenmemiş.</div>';
      return;
    }

    listEl.innerHTML = items
      .map(
        (q, idx) => `
          <div class="list-card">
            <div class="list-card-main">
              <div class="list-info">
                <div class="list-title">“${escapeHtml(q.text)}”</div>
                <div class="list-sub">— ${escapeHtml(q.author)}</div>
              </div>
            </div>
            <div class="list-actions">
              <button type="button" class="btn btn-sm btn-ghost" data-qt-action="edit" data-idx="${idx}">Düzenle</button>
              <button type="button" class="btn btn-sm btn-danger-ghost" data-qt-action="delete" data-idx="${idx}">Sil</button>
            </div>
          </div>
        `
      )
      .join('');
  }

  $('quotesList').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-qt-action]');
    if (!btn) return;
    const action = btn.dataset.qtAction;
    const idx = Number(btn.dataset.idx);
    const items = state.quotes.items;
    if (!items[idx]) return;

    try {
      if (action === 'edit') {
        $('qtEditIndex').value = String(idx);
        $('qtFormHeading').textContent = 'Özdeyişi Düzenle';
        $('qtCancelEditBtn').classList.remove('hidden');
        $('qtText').value = items[idx].text || '';
        $('qtAuthor').value = items[idx].author || '';
      } else if (action === 'delete') {
        if (!window.confirm('Bu özdeyiş silinsin mi?')) return;
        const activeEditIdx = Number($('qtEditIndex').value);
        items.splice(idx, 1);
        if (activeEditIdx === idx) {
          resetQuoteForm();
        } else if (activeEditIdx > idx) {
          $('qtEditIndex').value = String(activeEditIdx - 1);
        }
        await persistQuotes('Özdeyiş silindi.');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  function resetQuoteForm() {
    $('quoteForm').reset();
    $('qtEditIndex').value = '-1';
    $('qtFormHeading').textContent = 'Yeni Özdeyiş Ekle';
    $('qtCancelEditBtn').classList.add('hidden');
  }

  $('qtCancelEditBtn').addEventListener('click', resetQuoteForm);

  $('quoteForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editIdx = Number($('qtEditIndex').value);
    const rec = {
      text: $('qtText').value.trim(),
      author: $('qtAuthor').value.trim()
    };

    try {
      if (editIdx >= 0) {
        if (state.quotes.items[editIdx]) {
          state.quotes.items[editIdx] = rec;
          await persistQuotes('Özdeyiş güncellendi.');
        } else {
          state.quotes.items.unshift(rec);
          await persistQuotes('Düzenlenen özdeyiş listeden silinmiş olduğu için yeni özdeyiş olarak eklendi.');
        }
      } else {
        state.quotes.items.unshift(rec);
        await persistQuotes('Yeni özdeyiş eklendi.');
      }
      resetQuoteForm();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  /* ==================== 5B) KİTAP TAVSİYELERİ ==================== */
  async function persistBooks(msg = 'Kitap listesi kaydedildi.') {
    if (!Array.isArray(state.books.items)) state.books.items = [];
    state.books.totalBooks = state.books.items.length;
    const res = await apiFetch('/api/data/books', {
      method: 'POST',
      body: JSON.stringify(state.books)
    });
    state.books = res.data;
    renderBooksTab();
    updateNavBadges();
    if ($('statBooks')) {
      const totalBk = (state.books.items || []).length;
      const activeBk = (state.books.items || []).filter((x) => x.active !== false).length;
      $('statBooks').textContent = String(totalBk);
      if ($('statActiveBooks')) $('statActiveBooks').textContent = `${activeBk} aktif kitap önerisi`;
    }
    setLastSaved('Kitap listesi güncellendi');
    showToast(msg, 'success');
  }

  function renderBooksTab() {
    const listEl = $('booksList');
    if (!listEl) return;

    const query = normalizeTrSearch($('bkSearchInput')?.value || '');
    const statusFilter = $('bkStatusFilter')?.value || 'all';
    const items = state.books.items || [];

    const filtered = items.filter((item) => {
      const isActive = item.active !== false;
      if (statusFilter === 'active' && !isActive) return false;
      if (statusFilter === 'inactive' && isActive) return false;
      if (query) {
        const hay = normalizeTrSearch(`${item.no || ''} ${item.title || ''} ${item.author || ''} ${item.publisher || ''}`);
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      listEl.innerHTML = '<div class="empty-state">Arama veya filtreye uygun kitap tavsiyesi bulunamadı.</div>';
      return;
    }

    listEl.innerHTML = filtered
      .map((item) => {
        const metaParts = [item.author, item.publisher].filter(Boolean).join(' • ');
        return `
          <div class="list-card ${item.active === false ? 'is-inactive' : ''}">
            <div class="list-card-main">
              <div class="list-info">
                <div class="list-title-row">
                  <span class="pill pill-indigo">#${escapeHtml(item.no || '—')}</span>
                  <span class="list-title">${escapeHtml(item.title)}</span>
                </div>
                <div class="list-sub">${escapeHtml(metaParts || 'Yazar / Yayınevi belirtilmemiş')}</div>
              </div>
            </div>

            <div class="list-actions">
              <button type="button" class="btn btn-sm ${item.active === false ? 'btn-ghost' : 'btn-secondary'}" data-bk-action="toggle" data-id="${escapeHtml(item.id)}">
                ${item.active === false ? 'Pasif' : 'Aktif'}
              </button>
              <button type="button" class="btn btn-sm btn-ghost" data-bk-action="edit" data-id="${escapeHtml(item.id)}">Düzenle</button>
              <button type="button" class="btn btn-sm btn-danger-ghost" data-bk-action="delete" data-id="${escapeHtml(item.id)}">Sil</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  $('bkSearchInput')?.addEventListener('input', renderBooksTab);
  $('bkStatusFilter')?.addEventListener('change', renderBooksTab);

  $('booksList')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-bk-action]');
    if (!btn) return;
    const action = btn.dataset.bkAction;
    const id = btn.dataset.id;
    const idx = (state.books.items || []).findIndex((x) => x.id === id);
    if (idx < 0) return;

    const item = state.books.items[idx];
    try {
      if (action === 'toggle') {
        item.active = item.active === false ? true : false;
        await persistBooks(item.active ? 'Kitap tavsiyesi aktifleştirildi.' : 'Kitap tavsiyesi pasifleştirildi.');
      } else if (action === 'edit') {
        $('bkEditId').value = item.id;
        $('bkFormHeading').textContent = 'Kitap Tavsiyesini Düzenle';
        $('bkCancelEditBtn').classList.remove('hidden');
        $('bkSubmitBtn').textContent = 'Değişiklikleri Kaydet';
        $('bkNo').value = item.no || '';
        $('bkTitle').value = item.title || '';
        $('bkAuthor').value = item.author || '';
        $('bkPublisher').value = item.publisher || '';
        $('bkActive').checked = item.active !== false;
      } else if (action === 'delete') {
        if (!window.confirm(`"${item.title}" kitabı listeden silinsin mi?`)) return;
        state.books.items.splice(idx, 1);
        if ($('bkEditId').value === id) resetBookForm();
        await persistBooks('Kitap listeden silindi.');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  function resetBookForm() {
    $('bookForm')?.reset();
    if ($('bkEditId')) $('bkEditId').value = '';
    if ($('bkFormHeading')) $('bkFormHeading').textContent = 'Yeni Kitap Tavsiyesi Ekle';
    $('bkCancelEditBtn')?.classList.add('hidden');
    if ($('bkSubmitBtn')) $('bkSubmitBtn').textContent = 'Kitabı Kaydet';
    if ($('bkActive')) $('bkActive').checked = true;
  }

  $('bkCancelEditBtn')?.addEventListener('click', resetBookForm);

  $('bookForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = $('bkEditId').value;
    const rawNo = parseInt($('bkNo').value, 10);
    const items = state.books.items || [];
    const maxNo = items.reduce((acc, it) => Math.max(acc, Number(it.no) || 0), 0);
    const nextNo = Number.isInteger(rawNo) && rawNo > 0 ? rawNo : maxNo + 1;

    const rec = {
      id: editId || makeId('book'),
      no: nextNo,
      title: $('bkTitle').value.trim(),
      author: $('bkAuthor').value.trim(),
      publisher: $('bkPublisher').value.trim(),
      active: $('bkActive').checked
    };

    try {
      if (editId) {
        const idx = items.findIndex((x) => x.id === editId);
        if (idx >= 0) {
          items[idx] = rec;
          await persistBooks('Kitap tavsiyesi güncellendi.');
        } else {
          rec.id = makeId('book');
          items.push(rec);
          await persistBooks('Yeni kitap tavsiyesi eklendi.');
        }
      } else {
        items.push(rec);
        await persistBooks('Yeni kitap tavsiyesi eklendi.');
      }
      resetBookForm();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  /* ==================== 6) AYARLAR, LOGOLAR & PIN GÜVENLİĞİ ==================== */
  function syncAdminLogos() {
    const s = state.settings || {};
    const ver = s.logoUpdatedAt ? `?v=${s.logoUpdatedAt}` : '';
    const mebSrc = `${s.mebLogoPath || 'assets/images/meb-logo.png'}${ver}`;
    const okulSrc = `${s.okulLogoPath || 'assets/images/okul-logo.svg'}${ver}`;

    ['previewMebLogo', 'sidebarMebLogo', 'loginMebLogo'].forEach((id) => {
      const el = $(id);
      if (el) el.src = mebSrc;
    });
    ['previewOkulLogo', 'sidebarOkulLogo', 'loginOkulLogo'].forEach((id) => {
      const el = $(id);
      if (el) el.src = okulSrc;
    });
  }

  function renderSettingsTab() {
    const s = state.settings || {};
    $('setSchoolName').value = s.schoolName || '';
    $('setSchoolSubtitle').value = s.schoolSubtitle || '';
    $('setCity').value = s.city || 'Ankara';
    $('setLat').value = s.lat ?? 39.9334;
    $('setLon').value = s.lon ?? 32.8597;
    $('setLessonSec').value = s.lessonPageDurationSec ?? 8;
    $('setRefreshSec').value = s.autoRefreshSec ?? 60;
    $('setQuoteMode').value = s.quoteDisplayMode || 'alternate';
    $('setQuoteSec').value = s.quoteAlternateSec ?? 10;
    if ($('setSpecialDaysMode')) $('setSpecialDaysMode').value = s.specialDaysDisplayMode || 'alternate';
    if ($('setSpecialDaysSec')) $('setSpecialDaysSec').value = s.specialDaysAlternateSec ?? 10;
    if ($('setBookMode')) $('setBookMode').value = s.bookDisplayMode || 'alternate';
    if ($('setBookSec')) $('setBookSec').value = s.bookAlternateSec ?? 10;
    $('setMebNewsUrl').value = s.mebNewsUrl || 'https://ornekokul.meb.k12.tr/icerikler/listele_230102_Haberler';
    $('setMebAnnouncementsUrl').value = s.mebAnnouncementsUrl || 'https://ornekokul.meb.k12.tr/icerikler/listele_230103_Duyurular';

    if ($('mebListUrlInput') && !$('mebListUrlInput').value) {
      $('mebListUrlInput').value = $('setMebNewsUrl').value;
    }

    const themeVal = s.theme === 'light' ? 'light' : 'dark';
    const radio = document.querySelector(`input[name="boardTheme"][value="${themeVal}"]`);
    if (radio) radio.checked = true;

    syncAdminLogos();
  }

  $('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const selectedTheme = document.querySelector('input[name="boardTheme"]:checked')?.value || 'dark';
    const prev = state.settings || {};
    const parsedLat = parseFloat($('setLat').value);
    const parsedLon = parseFloat($('setLon').value);
    const payload = {
      schoolName: $('setSchoolName').value.trim(),
      schoolSubtitle: $('setSchoolSubtitle').value.trim(),
      city: $('setCity').value.trim(),
      lat: Number.isFinite(parsedLat) ? parsedLat : 39.9334,
      lon: Number.isFinite(parsedLon) ? parsedLon : 32.8597,
      theme: selectedTheme,
      lessonPageDurationSec: Math.max(4, Math.min(60, Number($('setLessonSec').value) || 8)),
      autoRefreshSec: Math.max(10, Math.min(600, Number($('setRefreshSec').value) || 60)),
      quoteDisplayMode: $('setQuoteMode').value || 'alternate',
      quoteAlternateSec: Math.max(4, Math.min(60, Number($('setQuoteSec').value) || 10)),
      specialDaysDisplayMode: $('setSpecialDaysMode')?.value || 'alternate',
      specialDaysAlternateSec: Math.max(4, Math.min(60, Number($('setSpecialDaysSec')?.value) || 10)),
      bookDisplayMode: $('setBookMode')?.value || 'alternate',
      bookAlternateSec: Math.max(4, Math.min(60, Number($('setBookSec')?.value) || 10)),
      okulLogoPath: prev.okulLogoPath || 'assets/images/okul-logo.svg',
      mebLogoPath: prev.mebLogoPath || 'assets/images/meb-logo.png',
      logoUpdatedAt: prev.logoUpdatedAt || 0,
      mebNewsUrl: $('setMebNewsUrl').value.trim(),
      mebAnnouncementsUrl: $('setMebAnnouncementsUrl').value.trim()
    };

    try {
      const res = await apiFetch('/api/data/settings', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      state.settings = res.data;
      setLastSaved('Ayarlar kaydedildi');
      showToast('Pano ayarları, tema ve günün sözü modu kaydedildi!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  async function handleLogoUpload(target, file) {
    if (!file) return;
    const label = target === 'meb' ? 'MEB Logosu' : 'Okul Logosu';
    const btn = target === 'meb' ? $('uploadMebLogoBtn') : $('uploadOkulLogoBtn');
    btn.disabled = true;

    try {
      showToast(`${label} yükleniyor...`, 'info');
      const contentBase64 = await readFileAsBase64(file);
      const res = await apiFetch('/api/upload/logo', {
        method: 'POST',
        body: JSON.stringify({ target, filename: file.name, contentBase64 })
      });
      if (res.settings) {
        state.settings = res.settings;
      }
      syncAdminLogos();
      setLastSaved(`${label} güncellendi`);
      showToast(`${label} başarıyla güncellendi! Ana pano otomatik olarak yenilenecektir.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  }

  $('uploadMebLogoBtn').addEventListener('click', () => $('mebLogoFileInput').click());
  $('uploadOkulLogoBtn').addEventListener('click', () => $('okulLogoFileInput').click());

  $('mebLogoFileInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handleLogoUpload('meb', file);
    e.target.value = '';
  });

  $('okulLogoFileInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handleLogoUpload('okul', file);
    e.target.value = '';
  });

  $('changePinForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const currentPin = $('currentPinInput').value.trim();
    const newPin = $('newPinInput').value.trim();
    const confirmPin = $('confirmPinInput').value.trim();

    if (newPin !== confirmPin) {
      showToast('Yeni PIN tekrarı eşleşmiyor.', 'error');
      return;
    }

    try {
      await apiFetch('/api/change-pin', {
        method: 'POST',
        body: JSON.stringify({ currentPin, newPin })
      });
      $('changePinForm').reset();
      setLastSaved('PIN güncellendi');
      showToast('Yönetici PIN kodu başarıyla değiştirildi!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  /* ==================== BAŞLAT ==================== */
  document.addEventListener('DOMContentLoaded', tryRestoreSession);
})();
