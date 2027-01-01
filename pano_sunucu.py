#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
===============================================================================
ATATÜRK ANADOLU LİSESİ — DİJİTAL PANO YEREL WEB & API SUNUCUSU
===============================================================================
Sıfır harici bağımlılık (yalnızca Python standart kütüphanesi).
Hem statik dijital pano dosyalarını (index.html, admin.html, assets/, data/)
servis eder hem de PIN + Bearer token korumalı /api/* uç noktalarını yönetir.

Kullanım:
    py pano_sunucu.py          (varsayılan port: 8080)
    py pano_sunucu.py 9000     (özel port)
"""

from __future__ import annotations

import base64
import hashlib
import html as html_lib
import json
import os
import re
import secrets
import shutil
import socket
import ssl
import subprocess
import sys
import threading
import time
from datetime import datetime, timedelta
from html.parser import HTMLParser
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.error import HTTPError, URLError
from urllib.parse import quote, unquote, urlencode, urljoin, urlparse, urlunparse
from urllib.request import Request, urlopen

# Windows konsolunda UTF-8 çıktıyı ve anlık satır akışını garanti altına al
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
    except Exception:
        pass
if hasattr(sys.stderr, "reconfigure"):
    try:
        sys.stderr.reconfigure(encoding="utf-8", line_buffering=True)
    except Exception:
        pass


# =============================================================================
# SABİTLER VE DİZİN YAPISI
# =============================================================================
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
IMAGES_DIR = BASE_DIR / "assets" / "images"
POSTERS_DIR = IMAGES_DIR / "posters"
AUTH_FILE = DATA_DIR / "auth.json"
PID_FILE = DATA_DIR / "server.pid"
EXCEL_SCRIPT = BASE_DIR / "veri_guncelle.py"

DEFAULT_PIN = "1234"
DEFAULT_PORT = 8080
TOKEN_TTL_SECONDS = 24 * 60 * 60  # 24 saat

ALLOWED_DATA_NAMES = {"announcements", "countdowns", "ticker", "quotes", "settings", "special-days", "books"}
ALLOWED_POSTER_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".svg"}
ALLOWED_LOGO_TARGETS = {"okul", "meb"}
ALLOWED_EXCEL_EXTS = {".xls", ".xlsx"}

MAX_POSTER_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_LOGO_BYTES = 5 * 1024 * 1024     # 5 MB
MAX_EXCEL_BYTES = 25 * 1024 * 1024   # 25 MB
MAX_JSON_BODY_BYTES = 35 * 1024 * 1024

EXCEL_TYPE_TO_FOLDER = {
    "birthdays": BASE_DIR / "doğum tarihi ve yas",
    "duties": BASE_DIR / "nobet",
    "schedule": BASE_DIR / "sinifların ders programi",
    "books": BASE_DIR / "Kitap Listesi",
}

TURKISH_ASCII_MAP = str.maketrans({
    "ç": "c", "Ç": "c",
    "ğ": "g", "Ğ": "g",
    "ı": "i", "I": "i", "İ": "i",
    "ö": "o", "Ö": "o",
    "ş": "s", "Ş": "s",
    "ü": "u", "Ü": "u",
})

TURKISH_MONTHS = [
    "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
    "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
]

MEB_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
MEB_FETCH_TIMEOUT = 12
ALLOWED_WEB_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}


# =============================================================================
# OTURUM & KİMLİK DOĞRULAMA (SALTED SHA-256 + BELLEK İÇİ BEARER TOKEN)
# =============================================================================
_sessions_lock = threading.Lock()
_sessions: Dict[str, float] = {}  # token -> unix expire timestamp
_file_lock = threading.Lock()
_excel_sync_lock = threading.Lock()
_local_ip_lock = threading.Lock()
_local_ip_cache: Tuple[str, float] = ("127.0.0.1", 0.0)
LOCAL_IP_CACHE_TTL_SEC = 300.0


def atomic_write_json(path: Path, payload: Any) -> None:
    """JSON dosyasını geçici dosyaya yazıp atomik olarak yeniden adlandırarak kaydeder."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(path.suffix + f".tmp.{secrets.token_hex(4)}")
    try:
        with tmp_path.open("w", encoding="utf-8") as fh:
            json.dump(payload, fh, ensure_ascii=False, indent=2)
        os.replace(str(tmp_path), str(path))
    finally:
        if tmp_path.exists():
            try:
                tmp_path.unlink()
            except OSError:
                pass


def hash_pin(pin: str, salt: str) -> str:
    raw = f"{salt}:{pin}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def ensure_auth_file() -> Dict[str, Any]:
    """data/auth.json yalnızca dosya hiç yoksa (FileNotFoundError) varsayılan PIN (1234) ile oluşturulur."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    try:
        with AUTH_FILE.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, dict) and data.get("salt") and data.get("pinHash"):
            return data
        raise ValueError("data/auth.json içinde 'salt' veya 'pinHash' alanı eksik.")
    except FileNotFoundError:
        salt = secrets.token_hex(16)
        auth_payload = {
            "salt": salt,
            "pinHash": hash_pin(DEFAULT_PIN, salt),
            "updatedAt": datetime.now().isoformat(timespec="seconds"),
        }
        atomic_write_json(AUTH_FILE, auth_payload)
        print(f"[GÜVENLİK] İlk çalışma: data/auth.json oluşturuldu (varsayılan PIN: {DEFAULT_PIN}).")
        return auth_payload
    except (OSError, json.JSONDecodeError, ValueError) as err:
        # Geçici I/O veya dosya kilidi hatasında mevcut PIN'i asla sıfırlama
        raise RuntimeError(f"data/auth.json okunamadı (mevcut PIN korunuyor): {err}") from err


def verify_pin(pin: str) -> bool:
    try:
        auth = ensure_auth_file()
    except RuntimeError as err:
        print(f"[HATA] {err}", flush=True)
        return False
    candidate = hash_pin(str(pin), auth["salt"])
    return secrets.compare_digest(candidate, auth["pinHash"])


def update_pin(new_pin: str) -> None:
    salt = secrets.token_hex(16)
    payload = {
        "salt": salt,
        "pinHash": hash_pin(str(new_pin), salt),
        "updatedAt": datetime.now().isoformat(timespec="seconds"),
    }
    with _file_lock:
        atomic_write_json(AUTH_FILE, payload)


def create_session_token() -> Tuple[str, str]:
    token = secrets.token_urlsafe(32)
    expires_ts = time.time() + TOKEN_TTL_SECONDS
    expires_iso = (datetime.now() + timedelta(seconds=TOKEN_TTL_SECONDS)).isoformat(timespec="seconds")
    with _sessions_lock:
        _purge_expired_sessions_locked()
        _sessions[token] = expires_ts
    return token, expires_iso


def validate_session_token(token: Optional[str]) -> bool:
    if not token:
        return False
    now_ts = time.time()
    with _sessions_lock:
        exp = _sessions.get(token)
        if exp is None:
            return False
        if exp < now_ts:
            _sessions.pop(token, None)
            return False
        return True


def revoke_session_token(token: Optional[str]) -> None:
    if not token:
        return
    with _sessions_lock:
        _sessions.pop(token, None)


def _purge_expired_sessions_locked() -> None:
    now_ts = time.time()
    expired = [t for t, exp in _sessions.items() if exp < now_ts]
    for t in expired:
        _sessions.pop(t, None)


# =============================================================================
# YARDIMCI FONKSİYONLAR
# =============================================================================
def get_local_ip() -> str:
    """Yerel ağ IP adresini 5 dakikalık önbellekle döndürür."""
    global _local_ip_cache
    now = time.monotonic()
    with _local_ip_lock:
        cached_ip, cached_at = _local_ip_cache
        if cached_at > 0.0 and (now - cached_at) < LOCAL_IP_CACHE_TTL_SEC:
            return cached_ip

    ip = "127.0.0.1"
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("8.8.8.8", 80))
            ip = sock.getsockname()[0]
    except OSError:
        ip = "127.0.0.1"

    with _local_ip_lock:
        _local_ip_cache = (ip, now)
    return ip


def sanitize_filename(raw_name: str, allowed_exts: set) -> Tuple[str, str]:
    """Dosya adındaki Türkçe karakter ve özel işaretleri temizler, güvenli ad + uzantı döner."""
    base = Path(str(raw_name or "")).name
    stem = Path(base).stem.translate(TURKISH_ASCII_MAP).lower()
    ext = Path(base).suffix.lower()

    if ext not in allowed_exts:
        raise ValueError(f"Desteklenmeyen dosya uzantısı: '{ext or 'yok'}'")

    clean_stem = re.sub(r"[^a-z0-9_-]+", "-", stem).strip("-_")
    if not clean_stem:
        clean_stem = "dosya"
    clean_stem = clean_stem[:64]
    return clean_stem, ext


def decode_base64_payload(content_b64: str, max_bytes: int) -> bytes:
    if not isinstance(content_b64, str) or not content_b64.strip():
        raise ValueError("Boş dosya içeriği gönderildi.")

    raw_b64 = content_b64.strip()
    if "," in raw_b64 and raw_b64.lower().startswith("data:"):
        raw_b64 = raw_b64.split(",", 1)[1]

    # Boyut ön kontrolü (~3/4 oranı)
    if len(raw_b64) > int(max_bytes * 1.45):
        raise ValueError(f"Dosya boyutu izin verilen sınırı ({max_bytes // (1024 * 1024)} MB) aşıyor.")

    try:
        data = base64.b64decode(raw_b64, validate=True)
    except Exception:
        raise ValueError("Geçersiz Base64 dosya verisi.")

    if len(data) == 0:
        raise ValueError("Dosya içeriği boş.")
    if len(data) > max_bytes:
        raise ValueError(f"Dosya boyutu izin verilen sınırı ({max_bytes // (1024 * 1024)} MB) aşıyor.")
    return data


def read_json_silent(path: Path) -> Optional[Dict[str, Any]]:
    if not path.exists():
        return None
    try:
        with path.open("r", encoding="utf-8") as fh:
            return json.load(fh)
    except Exception:
        return None


def list_posters() -> List[Dict[str, Any]]:
    POSTERS_DIR.mkdir(parents=True, exist_ok=True)
    entries: List[Tuple[float, Dict[str, Any]]] = []
    for p in POSTERS_DIR.iterdir():
        try:
            if not p.is_file() or p.suffix.lower() not in ALLOWED_POSTER_EXTS:
                continue
            st = p.stat()
        except FileNotFoundError:
            continue
        entries.append((
            st.st_mtime,
            {
                "filename": p.name,
                "url": f"assets/images/posters/{p.name}",
                "sizeBytes": st.st_size,
                "modifiedAt": datetime.fromtimestamp(st.st_mtime).isoformat(timespec="seconds"),
            },
        ))
    entries.sort(key=lambda item: item[0], reverse=True)
    return [item[1] for item in entries]


def build_status_summary(port: int) -> Dict[str, Any]:
    all_names = [
        "schedule", "duties", "birthdays", "announcements",
        "countdowns", "ticker", "quotes", "settings", "special-days", "books",
    ]
    files_info: Dict[str, Any] = {}
    parsed: Dict[str, Optional[Dict[str, Any]]] = {}

    for name in all_names:
        fpath = DATA_DIR / f"{name}.json"
        obj = read_json_silent(fpath)
        parsed[name] = obj
        if fpath.exists():
            mtime = datetime.fromtimestamp(fpath.stat().st_mtime).isoformat(timespec="seconds")
            files_info[name] = {
                "exists": True,
                "updatedAt": (obj or {}).get("updatedAt") or mtime,
                "sizeBytes": fpath.stat().st_size,
            }
        else:
            files_info[name] = {"exists": False, "updatedAt": None, "sizeBytes": 0}

    ann_items = (parsed["announcements"] or {}).get("items", [])
    cd_items = (parsed["countdowns"] or {}).get("items", [])
    tk_items = (parsed["ticker"] or {}).get("items", [])
    qt_items = (parsed["quotes"] or {}).get("items", [])
    sd_items = (parsed["special-days"] or {}).get("items", [])
    active_sd_count = sum(1 for x in sd_items if x.get("active", True))
    bk_items = (parsed["books"] or {}).get("items", [])
    active_bk_count = sum(1 for x in bk_items if x.get("active", True))
    sch_classes = (parsed["schedule"] or {}).get("classes", [])
    b_students = (parsed["birthdays"] or {}).get("students", [])
    d_days = (parsed["duties"] or {}).get("days", {})
    posters = list_posters()

    return {
        "ok": True,
        "serverTime": datetime.now().isoformat(timespec="seconds"),
        "localIp": get_local_ip(),
        "port": port,
        "specialDaysCount": active_sd_count,
        "booksCount": active_bk_count,
        "files": files_info,
        "counts": {
            "students": len(b_students),
            "birthdayClasses": (parsed["birthdays"] or {}).get("totalClasses", 0),
            "classes": len(sch_classes),
            "dutyDays": len(d_days),
            "announcements": len(ann_items),
            "activeAnnouncements": sum(1 for x in ann_items if x.get("active", True)),
            "countdowns": len(cd_items),
            "specialDays": len(sd_items),
            "specialDaysCount": active_sd_count,
            "books": len(bk_items),
            "activeBooks": active_bk_count,
            "booksCount": active_bk_count,
            "tickerItems": len(tk_items),
            "quotes": len(qt_items),
            "posters": len(posters),
        },
    }


def run_excel_sync(port: int) -> Dict[str, Any]:
    if not EXCEL_SCRIPT.exists():
        return {
            "ok": False,
            "returncode": -1,
            "stdout": "",
            "stderr": "veri_guncelle.py dosyası bulunamadı.",
            "summary": build_status_summary(port),
        }

    with _excel_sync_lock:
        proc = subprocess.run(
            [sys.executable, str(EXCEL_SCRIPT)],
            cwd=str(BASE_DIR),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=60,
        )

    return {
        "ok": proc.returncode == 0,
        "returncode": proc.returncode,
        "stdout": proc.stdout,
        "stderr": proc.stderr,
        "summary": build_status_summary(port),
    }


# =============================================================================
# MEB WEB SİTESİ (*.meb.k12.tr) HABER & DUYURU ÇEKİCİ
# =============================================================================
def normalize_web_url(raw_url: str) -> str:
    """URL'yi doğrular (yalnızca http/https), çift /icerikler/ hatasını düzeltir."""
    url = str(raw_url or "").strip()
    if not url:
        raise ValueError("Geçerli bir web adresi (URL) girilmelidir.")

    parsed = urlparse(url)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.netloc:
        raise ValueError("Yalnızca http:// veya https:// web adresleri desteklenir.")

    # Çift /icerikler/icerikler/ yapıştırma hatasını otomatik tekilleştir
    clean_path = re.sub(r"(/icerikler){2,}/", "/icerikler/", parsed.path, flags=re.IGNORECASE)
    return urlunparse((parsed.scheme, parsed.netloc, clean_path, parsed.params, parsed.query, ""))


def encode_url_for_urllib(url: str) -> str:
    """URL yolundaki Türkçe/Unicode karakterleri güvenli biçimde yüzde-kodlar."""
    parsed = urlparse(url)
    encoded_path = quote(parsed.path, safe="/:@!$&'()*+,;=-._~%")
    encoded_query = quote(parsed.query, safe="=&/:@!$'()*+,;-._~%")
    return urlunparse((parsed.scheme, parsed.netloc, encoded_path, parsed.params, encoded_query, ""))


def _http_fetch_bytes(
    url: str,
    data: Optional[bytes] = None,
    extra_headers: Optional[Dict[str, str]] = None,
    timeout: int = MEB_FETCH_TIMEOUT,
) -> Tuple[bytes, str, str]:
    """Gerçekçi tarayıcı başlıklarıyla sayfa/dosya indirir; (bytes, content_type, final_url) döner."""
    headers = {
        "User-Agent": MEB_USER_AGENT,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/*,*/*;q=0.8",
        "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.7,en;q=0.5",
    }
    if extra_headers:
        headers.update(extra_headers)

    ctx = ssl.create_default_context()
    req = Request(encode_url_for_urllib(url), data=data, headers=headers, method="POST" if data is not None else "GET")
    with urlopen(req, timeout=timeout, context=ctx) as resp:
        raw = resp.read(MAX_POSTER_BYTES + 1)
        ctype = resp.headers.get("Content-Type", "")
        final_url = resp.geturl() or url
        return raw, ctype, final_url


def decode_turkish_html(raw: bytes, content_type: str = "") -> str:
    """MEB sayfalarındaki UTF-8 / Windows-1254 / ISO-8859-9 karakter kodlamalarını temiz çözümler."""
    m = re.search(r"charset=([a-zA-Z0-9_-]+)", content_type or "", re.IGNORECASE)
    preferred = [m.group(1)] if m else []
    for enc in preferred + ["utf-8", "windows-1254", "iso-8859-9"]:
        try:
            return raw.decode(enc)
        except (UnicodeDecodeError, LookupError):
            continue
    return raw.decode("utf-8", errors="replace")


def fetch_meb_html(raw_url: str) -> Tuple[str, str]:
    """MEB sayfasını indirir; gerekirse normalleştirilmiş farklı URL ile bir kez daha dener."""
    clean_url = normalize_web_url(raw_url)
    try:
        raw, ctype, final_url = _http_fetch_bytes(clean_url)
        return decode_turkish_html(raw, ctype), normalize_web_url(final_url)
    except HTTPError as err:
        if err.code == 404:
            retry_url = re.sub(r"(/icerikler){2,}/", "/icerikler/", clean_url, flags=re.IGNORECASE)
            if retry_url != clean_url:
                raw, ctype, final_url = _http_fetch_bytes(retry_url)
                return decode_turkish_html(raw, ctype), normalize_web_url(final_url)
        raise ValueError(f"MEB sayfası açılamadı (HTTP {err.code}).")
    except URLError as err:
        raise ValueError(f"Web sitesine bağlanılamadı: {err.reason}")
    except TimeoutError:
        raise ValueError("MEB web sitesi zaman aşımına uğradı (12 sn).")


class _ElementInnerHtmlExtractor(HTMLParser):
    """İç içe aynı etiketleri derinlik sayacıyla takip ederek hedef bloğun tam iç HTML'ini çıkarır."""

    def __init__(self, target_tags: set, attr_matcher: Any) -> None:
        super().__init__(convert_charrefs=False)
        self._target_tags = target_tags
        self._attr_matcher = attr_matcher
        self._capture_tag: Optional[str] = None
        self._depth = 0
        self._chunks: List[str] = []
        self.result: Optional[str] = None

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        if self.result is not None:
            return
        tag_l = tag.lower()
        if self._capture_tag is None:
            if tag_l in self._target_tags and self._attr_matcher(tag_l, dict(attrs)):
                self._capture_tag = tag_l
                self._depth = 1
            return
        if tag_l == self._capture_tag:
            self._depth += 1
        raw = self.get_starttag_text()
        if raw:
            self._chunks.append(raw)

    def handle_startendtag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        if self._capture_tag is not None and self.result is None:
            raw = self.get_starttag_text()
            if raw:
                self._chunks.append(raw)

    def handle_endtag(self, tag: str) -> None:
        if self._capture_tag is None or self.result is not None:
            return
        tag_l = tag.lower()
        if tag_l == self._capture_tag:
            self._depth -= 1
            if self._depth <= 0:
                self.result = "".join(self._chunks)
                self._capture_tag = None
                return
        self._chunks.append(f"</{tag}>")

    def handle_data(self, data: str) -> None:
        if self._capture_tag is not None and self.result is None:
            self._chunks.append(data)

    def handle_entityref(self, name: str) -> None:
        if self._capture_tag is not None and self.result is None:
            self._chunks.append(f"&{name};")

    def handle_charref(self, name: str) -> None:
        if self._capture_tag is not None and self.result is None:
            self._chunks.append(f"&#{name};")


def _extract_html_block(html_text: str, target_tags: set, attr_matcher: Any) -> Optional[str]:
    extractor = _ElementInnerHtmlExtractor(target_tags, attr_matcher)
    try:
        extractor.feed(html_text)
        extractor.close()
    except Exception:
        pass
    if extractor.result is not None:
        return extractor.result
    if extractor._chunks:
        return "".join(extractor._chunks)
    return None


def _extract_meb_article_html(html_text: str) -> str:
    """MEB haber/duyuru ana içerik bloğunu iç içe div kesilmesi olmadan HTMLParser ile çıkarır."""
    # Öncelik 1: <article id="haberMetni">
    art = _extract_html_block(
        html_text,
        {"article"},
        lambda _t, attrs: (attrs.get("id") or "").strip().lower() == "habermetni",
    )
    if art:
        return art

    # Öncelik 2: <div class="...haber-metni|icerik-metin|icerik-detay...">
    div_classes = ("haber-metni", "icerik-metin", "icerik-detay")
    div_block = _extract_html_block(
        html_text,
        {"div"},
        lambda _t, attrs: any(cls in (attrs.get("class") or "").lower() for cls in div_classes),
    )
    if div_block:
        return div_block

    # Öncelik 3: <main>
    main_block = _extract_html_block(html_text, {"main"}, lambda _t, _a: True)
    if main_block:
        return main_block

    return html_text


def _clean_meb_title_suffix(title: str) -> str:
    """Başlık sonundaki okul adı / bakanlık / site eklerini tüm MEB okulları için temizler."""
    cleaned = (title or "").strip()
    if not cleaned:
        return ""

    def _tr_low(s: str) -> str:
        return s.replace("İ", "i").replace("I", "ı").lower()

    settings_obj = read_json_silent(DATA_DIR / "settings.json") or {}
    school_name = str(settings_obj.get("schoolName") or "").strip()
    norm_school = _tr_low(school_name) if school_name else ""

    institutional_kw = (
        "t.c.", "meb", "milli", "millî", "eğitim", "bakanlığı", "müdürlüğü",
        "lisesi", "okulu", "ilkokulu", "ortaokulu", "anaokulu", "koleji",
        "anadolu", "fen lisesi", "mesleki", "imam hatip", "meb.k12.tr",
    )

    parts = [p.strip() for p in re.split(r"\s+[|–—]\s+|\s+-\s+", cleaned) if p.strip()]
    while len(parts) > 1:
        tail_low = _tr_low(parts[-1])
        matches_school = bool(norm_school and (tail_low in norm_school or norm_school in tail_low))
        matches_inst = any(kw in tail_low for kw in institutional_kw)
        if matches_school or matches_inst:
            parts.pop()
        else:
            break

    cleaned = " - ".join(parts).strip()

    if " | " in cleaned:
        left = cleaned.split(" | ", 1)[0].strip()
        if len(left) >= 6:
            cleaned = left

    return cleaned


def clean_html_text(fragment: str) -> str:
    text = re.sub(r"<(script|style|noscript)[^>]*>.*?</\1>", " ", fragment or "", flags=re.S | re.I)
    text = re.sub(r"<br\s*/?>", " ", text, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html_lib.unescape(text)
    text = text.replace("\xa0", " ").replace("\u200b", "").replace("\ufeff", "")
    return re.sub(r"\s+", " ", text).strip()


def format_tr_date_from_text(text: str) -> Optional[str]:
    """GG.AA.YYYY, GG/AA/YYYY veya '30 Aralık 2026' biçiminden standart Türkçe tarih üretir."""
    if not text:
        return None
    m_num = re.search(r"\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b", text)
    if m_num:
        d, m, y = int(m_num.group(1)), int(m_num.group(2)), int(m_num.group(3))
        if 1 <= m <= 12 and 1 <= d <= 31:
            return f"{d} {TURKISH_MONTHS[m - 1]} {y}"

    months_rx = "|".join(TURKISH_MONTHS)
    m_word = re.search(rf"\b(\d{{1,2}})\s+({months_rx})\s+(\d{{4}})\b", text, re.IGNORECASE)
    if m_word:
        d = int(m_word.group(1))
        month_raw = m_word.group(2).lower()
        y = int(m_word.group(3))
        month_proper = next((mn for mn in TURKISH_MONTHS if mn.lower() == month_raw), m_word.group(2))
        return f"{d} {month_proper} {y}"
    return None


def today_tr_date_label() -> str:
    now = datetime.now()
    return f"{now.day} {TURKISH_MONTHS[now.month - 1]} {now.year}"


def truncate_summary(text: str, max_chars: int = 320) -> str:
    """Metni cümle veya kelime ortasından bölmeden TV ekranına uygun uzunluğa kısaltır."""
    clean = re.sub(r"\s+", " ", (text or "").strip())
    if len(clean) <= max_chars:
        return clean

    cut = clean[:max_chars]
    # Önce son cümle sonunu bul (en az %60 uzunluktaysa)
    last_sentence = max(cut.rfind(". "), cut.rfind("! "), cut.rfind("? "))
    if last_sentence >= int(max_chars * 0.58):
        return cut[: last_sentence + 1].strip()

    # Yoksa son boşluktan kes
    last_space = cut.rfind(" ")
    if last_space > 40:
        cut = cut[:last_space]
    return cut.rstrip(" ,;:-") + "…"


def extract_meb_content_id(url: str) -> Optional[str]:
    """MEB içerik URL'sindeki sayısal kimliği (ör. ..._17992166.html -> '17992166') çıkarır."""
    m = re.search(r"_(\d{5,})\.html", url or "", re.IGNORECASE)
    return m.group(1) if m else None


def get_existing_announcement_urls() -> Tuple[set, set]:
    """announcements.json içindeki mevcut sourceUrl ve MEB içerik kimliklerini döndürür."""
    ann_data = read_json_silent(DATA_DIR / "announcements.json") or {}
    urls = set()
    ids = set()
    for item in ann_data.get("items", []):
        su = str(item.get("sourceUrl") or "").strip()
        if su:
            try:
                norm = normalize_web_url(su)
            except Exception:
                norm = su
            urls.add(norm.lower())
            cid = extract_meb_content_id(norm)
            if cid:
                ids.add(cid)
    return urls, ids


def download_meb_image(img_url: str, referer_url: str) -> Optional[str]:
    """MEB görselini indirip assets/images/posters/meb_<hash>.<ext> olarak yerel diske kaydeder."""
    try:
        full_url = normalize_web_url(urljoin(referer_url, img_url))
    except ValueError:
        return None

    parsed_ext = Path(urlparse(full_url).path).suffix.lower()
    if parsed_ext and parsed_ext not in ALLOWED_WEB_IMAGE_EXTS:
        return None

    try:
        raw, ctype, _ = _http_fetch_bytes(
            full_url,
            extra_headers={"Referer": referer_url},
            timeout=MEB_FETCH_TIMEOUT,
        )
    except Exception:
        return None

    if not raw or len(raw) > MAX_POSTER_BYTES or len(raw) < 512:
        return None

    ctype_l = (ctype or "").lower()
    if "text/html" in ctype_l:
        return None

    ext = parsed_ext
    if not ext:
        if "png" in ctype_l:
            ext = ".png"
        elif "webp" in ctype_l:
            ext = ".webp"
        else:
            ext = ".jpg"

    if ext not in ALLOWED_WEB_IMAGE_EXTS:
        return None

    digest = hashlib.sha1(full_url.encode("utf-8")).hexdigest()[:12]
    filename = f"meb_{digest}{ext}"
    POSTERS_DIR.mkdir(parents=True, exist_ok=True)
    dest = (POSTERS_DIR / filename).resolve()
    if dest.parent != POSTERS_DIR.resolve():
        return None

    tmp_dest = dest.with_suffix(dest.suffix + f".tmp.{secrets.token_hex(3)}")
    with _file_lock:
        tmp_dest.write_bytes(raw)
        os.replace(str(tmp_dest), str(dest))

    return f"assets/images/posters/{filename}"


def parse_meb_item(raw_url: str, download_image: bool = True) -> Dict[str, Any]:
    """Tekil MEB haber/duyuru sayfasından başlık, özet, tarih, kategori ve görsel ayıklar."""
    html_text, final_url = fetch_meb_html(raw_url)

    # 1. Bölüm başlığı (<h1> genellikle 'Haberler' veya 'Duyurular' olur)
    h1_matches = [clean_html_text(m) for m in re.findall(r"<h1[^>]*>(.*?)</h1>", html_text, re.S | re.I)]
    h1_first = h1_matches[0] if h1_matches else ""
    h1_lower = h1_first.lower()

    # 2. İçerik başlığı (öncelik: h2.haber-detay-baslik / icerik-baslik -> anlamlı h1 -> og:title -> title)
    title = ""
    m_detay_h2 = re.search(
        r'<h[12][^>]+class=["\'][^"\']*(?:haber-detay-baslik|icerik-baslik|detay-baslik)[^"\']*["\'][^>]*>(.*?)</h[12]>',
        html_text,
        re.S | re.I,
    )
    if m_detay_h2:
        title = clean_html_text(m_detay_h2.group(1))

    if not title and h1_first and h1_lower not in ("haberler", "duyurular", "etkinlikler", "anasayfa"):
        title = h1_first

    if not title:
        m_og_t = re.search(
            r'<meta[^>]+property=["\']og:title["\'][^>]+content=["\']([^"\']+)["\']',
            html_text,
            re.I,
        )
        if m_og_t:
            title = clean_html_text(m_og_t.group(1))

    if not title:
        m_title = re.search(r"<title[^>]*>(.*?)</title>", html_text, re.S | re.I)
        if m_title:
            title = clean_html_text(m_title.group(1))

    # Sondaki okul/site adı ekini tüm MEB okulları için genel biçimde temizle
    title = _clean_meb_title_suffix(title)
    if not title:
        title = "Okul Duyurusu"

    # 3. Kategori önerisi
    url_lower = final_url.lower()
    if "duyuru" in h1_lower or "duyuru" in url_lower or "sinav" in url_lower or "sınav" in title.lower():
        category, category_label = "DUYURU", "DUYURU"
    elif "haber" in h1_lower:
        category, category_label = "HABER", "HABER"
    elif "etkinlik" in url_lower or "etkinli" in title.lower():
        category, category_label = "ETKINLIK", "ETKİNLİK"
    else:
        category, category_label = "HABER", "HABER"

    # 4. Yayın Tarihi (öncelikle Haber Künyesi <dt>Tarih</dt><dd>...</dd>)
    date_label = None
    m_kunye_date = re.search(
        r"Tarih</dt>\s*<dd[^>]*>(.*?)</dd>",
        html_text,
        re.S | re.I,
    )
    if m_kunye_date:
        date_label = format_tr_date_from_text(clean_html_text(m_kunye_date.group(1)))

    if not date_label:
        m_kunye_block = re.search(r"Haber Künyesi.*?</dl>", html_text, re.S | re.I)
        if m_kunye_block:
            date_label = format_tr_date_from_text(clean_html_text(m_kunye_block.group(0)))

    if not date_label:
        # Ana içerik bölgesinden tarih ara
        main_html = _extract_html_block(html_text, {"main"}, lambda _t, _a: True)
        if main_html:
            date_label = format_tr_date_from_text(clean_html_text(main_html))

    if not date_label:
        date_label = today_tr_date_label()

    # 5. Açıklama / Özet Metin (HTMLParser derinlik sayacıyla iç içe div'leri kesmeden çıkar)
    article_html = _extract_meb_article_html(html_text)

    # Menü, stil, slayt alt yazısı ve form parçalarını ayıkla
    cleaned_art = re.sub(r"<(style|script|nav|form|button)[^>]*>.*?</\1>", " ", article_html, flags=re.S | re.I)
    cleaned_art = re.sub(r'<section[^>]+class=["\'][^"\']*icerik-slayt[^"\']*["\'][^>]*>.*?</section>', " ", cleaned_art, flags=re.S | re.I)
    cleaned_art = re.sub(r"<figcaption[^>]*>.*?</figcaption>", " ", cleaned_art, flags=re.S | re.I)

    boilerplate_phrases = (
        "içerikte bir hata fark ettiyseniz",
        "meb ©",
        "tüm hakları saklıdır",
        "kapatmak için esc",
        "tıklayınız",
        "geri bildirim",
    )

    paragraphs: List[str] = []
    for p_raw in re.findall(r"<p[^>]*>(.*?)</p>", cleaned_art, re.S | re.I):
        p_txt = clean_html_text(p_raw)
        if len(p_txt) < 12:
            continue
        p_low = p_txt.lower()
        if any(bp in p_low for bp in boilerplate_phrases):
            continue
        if p_txt not in paragraphs:
            paragraphs.append(p_txt)

    if paragraphs:
        body_full = " ".join(paragraphs)
    else:
        body_full = clean_html_text(cleaned_art)
        for bp in boilerplate_phrases:
            idx_bp = body_full.lower().find(bp)
            if idx_bp > 20:
                body_full = body_full[:idx_bp].strip()

    body = truncate_summary(body_full, max_chars=320) if body_full else title

    # 6. Görsel seçimi:
    #    1. Öncelik: Üst başlık / manşet (hero / kapak) bloğu (haber-manseti-gorsel, haber-manseti vb.)
    #    2. Öncelik: <meta property="og:image"> ve <meta name="twitter:image">
    #    3. Öncelik (Yalnızca manşet yoksa yedek): Haber gövdesi / galeri içindeki ilk anlamlı fotoğraf
    bad_img_hints = (
        "logo", "meblogo", "icon", "favicon", "bayrak", "ataturk",
        "sosyal", "whatsapp", "facebook", "twitter", "default", "varsayilan",
        "no-image", "placeholder", "/tema/tema/",
    )

    def _is_valid_content_img(u: str) -> bool:
        ul = (u or "").strip().lower()
        if not ul or ul.startswith("data:"):
            return False
        if any(h in ul for h in bad_img_hints):
            return False
        ext = Path(urlparse(ul).path).suffix.lower()
        return ext in ALLOWED_WEB_IMAGE_EXTS

    def _expand_hires_variants(raw_img_url: str) -> List[str]:
        """Küçük önizleme (k_ / thumb / kucuk) yerine önce yüksek çözünürlüklü orijinal URL'yi dener."""
        variants: List[str] = []
        abs_u = urljoin(final_url, (raw_img_url or "").strip())
        parsed_u = urlparse(abs_u)
        path_obj = Path(parsed_u.path)
        fname = path_obj.name

        # MEB manşet/küçük önizleme öneki: k_<hash>.jpg -> <hash>.jpg (daha yüksek kalite orijinal)
        if fname.lower().startswith("k_") and len(fname) > 2:
            hires_path = str(path_obj.with_name(fname[2:])).replace("\\", "/")
            hires_url = urlunparse((parsed_u.scheme, parsed_u.netloc, hires_path, parsed_u.params, parsed_u.query, ""))
            variants.append(hires_url)

        # Diğer olası /kucuk/ veya /thumb/ klasör yapıları
        for seg in ("/kucuk/", "/thumb/", "/thumbs/"):
            if seg in parsed_u.path.lower():
                alt_path = re.sub(re.escape(seg), "/", parsed_u.path, count=1, flags=re.I)
                alt_url = urlunparse((parsed_u.scheme, parsed_u.netloc, alt_path, parsed_u.params, parsed_u.query, ""))
                if alt_url not in variants:
                    variants.append(alt_url)

        if abs_u not in variants:
            variants.append(abs_u)
        return variants

    candidate_imgs: List[str] = []

    def _push_candidate(raw_src: str) -> None:
        if not _is_valid_content_img(raw_src):
            return
        for variant in _expand_hires_variants(raw_src):
            if variant not in candidate_imgs:
                candidate_imgs.append(variant)

    def _extract_block_image_urls(block_html: str) -> List[str]:
        """Bir HTML bloğundaki lightbox <a href>, data-src ve <img src> görsel adreslerini çıkarır."""
        found: List[str] = []
        if not block_html:
            return found
        # Önce lightbox / tam boyutlu <a href="...jpg|png|webp"> bağlantıları
        for href in re.findall(r'<a[^>]+href=["\']([^"\']+)["\']', block_html, re.I):
            if _is_valid_content_img(href) and href not in found:
                found.append(href)
        # Sonra <img data-src / src>
        for attr_val in re.findall(r'<img[^>]+(?:data-src|src)=["\']([^"\']+)["\']', block_html, re.I):
            if _is_valid_content_img(attr_val) and attr_val not in found:
                found.append(attr_val)
        return found

    # 1. Öncelik: Üst başlık / manşet (hero / banner / kapak) bloğu
    hero_class_hints = (
        "haber-manseti-gorsel",
        "haber-manseti",
        "icerik-manset",
        "manset-gorsel",
        "haber-kapak",
        "icerik-kapak",
        "kapak-gorsel",
        "hero-gorsel",
        "detay-gorsel",
    )
    hero_block = _extract_html_block(
        html_text,
        {"figure", "header", "div", "section"},
        lambda _t, attrs: any(h in (attrs.get("class") or "").lower() for h in hero_class_hints),
    )
    if hero_block:
        for u in _extract_block_image_urls(hero_block):
            _push_candidate(u)

    # 2. Öncelik: <meta property="og:image"> ve <meta name="twitter:image"> (her iki öznitelik sırasıyla)
    meta_patterns = (
        r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)["\']',
        r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image["\']',
        r'<meta[^>]+name=["\']twitter:image["\'][^>]+content=["\']([^"\']+)["\']',
        r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+name=["\']twitter:image["\']',
    )
    for pat in meta_patterns:
        for m_val in re.findall(pat, html_text, re.I):
            _push_candidate(m_val)

    # 3. Öncelik (Yalnızca manşet/meta görseli yoksa yedek): Haber gövdesi / galeri ilk anlamlı fotoğrafı
    for u in _extract_block_image_urls(article_html):
        if "meb_iys_dosyalar" in u.lower():
            _push_candidate(u)

    for src in re.findall(r'<img[^>]+src=["\']([^"\']+)["\']', html_text, re.I):
        if "meb_iys_dosyalar" in src.lower():
            _push_candidate(src)

    local_image_path = ""
    remote_image_url = ""
    for cand in candidate_imgs[:8]:
        abs_img = urljoin(final_url, cand)
        remote_image_url = abs_img
        if download_image:
            saved = download_meb_image(abs_img, final_url)
            if saved:
                local_image_path = saved
                break
        else:
            local_image_path = abs_img
            break

    layout = "stacked" if local_image_path else "text"

    # Kaynak okul alan adını alt imza için çıkar
    host = urlparse(final_url).netloc
    return {
        "title": title,
        "body": body,
        "dateLabel": date_label,
        "category": category,
        "categoryLabel": category_label,
        "image": local_image_path,
        "remoteImage": remote_image_url,
        "layout": layout,
        "sourceUrl": final_url,
        "footerLeft": "Okul Web Sitesi",
        "footerRight": host,
    }


def parse_meb_list(raw_url: str, kind: str = "haber", limit: int = 12) -> Dict[str, Any]:
    """MEB Haberler / Duyurular liste sayfasını tarar (DataTables AJAX + statik HTML yedekli)."""
    limit = max(1, min(30, int(limit or 12)))
    html_text, final_url = fetch_meb_html(raw_url)
    existing_urls, existing_ids = get_existing_announcement_urls()

    parsed_base = urlparse(final_url)
    origin = f"{parsed_base.scheme}://{parsed_base.netloc}"

    items: List[Dict[str, Any]] = []
    seen_ids = set()
    seen_urls = set()

    def _add_entry(title_txt: str, item_url: str, date_txt: str, summary_txt: str = "", thumb_url: str = "") -> None:
        if len(items) >= limit:
            return
        try:
            norm_url = normalize_web_url(urljoin(origin, item_url))
        except ValueError:
            return
        if "listele_" in norm_url.lower():
            return

        cid = extract_meb_content_id(norm_url)
        key_url = norm_url.lower()
        if (cid and cid in seen_ids) or key_url in seen_urls:
            return
        if cid:
            seen_ids.add(cid)
        seen_urls.add(key_url)

        already = (key_url in existing_urls) or (bool(cid) and cid in existing_ids)
        items.append({
            "title": clean_html_text(title_txt) or "Başlıksız İçerik",
            "url": norm_url,
            "dateLabel": format_tr_date_from_text(date_txt) or date_txt or "",
            "summary": truncate_summary(clean_html_text(summary_txt), 160) if summary_txt else "",
            "thumb": urljoin(origin, thumb_url) if thumb_url else "",
            "kind": kind,
            "alreadyAdded": already,
        })

    # Yöntem 1: MEB 2025/2026 DataTables AJAX uç noktası (/tema/icerik_listele_ajax.php)
    cat_match = re.search(r'data-kategori=["\'](\d+)["\']', html_text, re.I)
    if not cat_match:
        cat_match = re.search(r"listele_(\d+)_", final_url, re.I)

    if cat_match and ("icerik_listele_ajax.php" in html_text or ".meb.k12.tr" in parsed_base.netloc.lower()):
        kategori_id = cat_match.group(1)
        ajax_url = urljoin(origin, "/tema/icerik_listele_ajax.php")
        form_bytes = urlencode({
            "draw": "1",
            "start": "0",
            "length": str(limit),
            "kategori": kategori_id,
            "search[value]": "",
            "order[0][column]": "3",
            "order[0][dir]": "desc",
        }).encode("utf-8")

        try:
            raw_ajax, ctype_ajax, _ = _http_fetch_bytes(
                ajax_url,
                data=form_bytes,
                extra_headers={
                    "X-Requested-With": "XMLHttpRequest",
                    "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
                    "Referer": final_url,
                    "Accept": "application/json, text/javascript, */*; q=0.01",
                },
                timeout=MEB_FETCH_TIMEOUT,
            )
            ajax_json = json.loads(decode_turkish_html(raw_ajax, ctype_ajax))
            for row in ajax_json.get("data", []):
                if not isinstance(row, dict):
                    continue
                link = str(row.get("LINK") or "").strip()
                baslik = str(row.get("BASLIK") or "").strip()
                tarih = str(row.get("BASLANGICTARIHI") or row.get("ISLEMSAAT") or "").strip()
                kisa = str(row.get("KISAICERIK") or "").strip()
                resim = str(row.get("MANSETRESIM") or "").strip()
                if link and baslik:
                    _add_entry(baslik, link, tarih, kisa, resim)
        except Exception:
            # AJAX başarısız olursa sessizce statik HTML tarayıcıya düş
            pass

    # Yöntem 2: Statik HTML <a href=".../icerikler/...html"> yedeği
    if not items:
        for href, inner in re.findall(
            r'<a[^>]+href=["\']([^"\']*icerikler/[^"\']*\.html)["\'][^>]*>(.*?)</a>',
            html_text,
            re.S | re.I,
        ):
            if "listele_" in href.lower():
                continue
            txt = clean_html_text(inner)
            if len(txt) < 4:
                continue
            dt = format_tr_date_from_text(txt) or ""
            # Link metni sonundaki tarih parçasını başlıktan ayır
            title_clean = re.sub(r"\s*\b\d{1,2}[./-]\d{1,2}[./-]\d{4}\b\s*$", "", txt).strip()
            _add_entry(title_clean or txt, href, dt)

    return {
        "ok": True,
        "sourceUrl": final_url,
        "kind": kind,
        "count": len(items),
        "items": items,
    }


# =============================================================================
# HTTP İSTEK YÖNETİCİSİ (STATİK DOSYALAR + /api/* REST UÇ NOKTALARI)
# =============================================================================
class PanoRequestHandler(SimpleHTTPRequestHandler):
    server_port = DEFAULT_PORT

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def setup(self) -> None:
        super().setup()
        self.request.settimeout(30)

    # Temiz konsol günlüğü
    def log_message(self, format: str, *args: Any) -> None:
        msg = format % args
        ts = datetime.now().strftime("%H:%M:%S")
        print(f"[{ts}] {self.address_string()} {msg}", flush=True)

    @staticmethod
    def _is_no_cache_path(raw_path: str) -> bool:
        path = urlparse(raw_path or "").path.lower()
        return (
            path in ("", "/")
            or path.startswith("/api/")
            or path.startswith("/data/")
            or path.endswith((".html", ".css", ".js", ".json"))
        )

    def end_headers(self) -> None:
        # API, veri ve statik uygulama kaynaklarında (.html/.css/.js/.json ve kök '/') tarayıcı önbelleğini kapat
        if self._is_no_cache_path(getattr(self, "path", "")):
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate, max-age=0")
            self.send_header("Pragma", "no-cache")
            self.send_header("Expires", "0")
        super().end_headers()

    def _send_json(self, payload: Any, status: int = HTTPStatus.OK) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> Optional[Dict[str, Any]]:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._send_json({"ok": False, "error": "Geçersiz Content-Length başlığı."}, HTTPStatus.BAD_REQUEST)
            return None

        if length <= 0:
            return {}
        if length > MAX_JSON_BODY_BYTES:
            self._send_json({"ok": False, "error": "İstek boyutu izin verilen sınırı aşıyor."}, HTTPStatus.REQUEST_ENTITY_TOO_LARGE)
            return None

        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except Exception:
            self._send_json({"ok": False, "error": "Geçersiz JSON gövdesi."}, HTTPStatus.BAD_REQUEST)
            return None

        if not isinstance(data, dict):
            self._send_json({"ok": False, "error": "JSON gövdesi nesne (object) olmalıdır."}, HTTPStatus.BAD_REQUEST)
            return None
        return data

    def _get_bearer_token(self) -> Optional[str]:
        auth_header = self.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            return auth_header[7:].strip()
        return None

    def _require_auth(self) -> Optional[str]:
        token = self._get_bearer_token()
        if not validate_session_token(token):
            self._send_json(
                {"ok": False, "error": "Oturum geçersiz veya süresi dolmuş. Lütfen tekrar giriş yapın."},
                HTTPStatus.UNAUTHORIZED,
            )
            return None
        return token

    # -------------------- GET --------------------
    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        # data/auth.json dosyasının statik indirilmesini kesin olarak engelle
        normalized = path.replace("\\", "/").lower()
        if normalized.endswith("/auth.json") or normalized == "/data/auth.json":
            self._send_json({"ok": False, "error": "Erişim engellendi."}, HTTPStatus.FORBIDDEN)
            return

        if not path.startswith("/api/"):
            # HTML/CSS/JS/JSON dosyalarında 304 Not Modified yerine her zaman güncel 200 OK döndür
            if self._is_no_cache_path(self.path):
                for hdr in ("If-Modified-Since", "If-None-Match"):
                    if hdr in self.headers:
                        del self.headers[hdr]
            super().do_GET()
            return

        # Yetkisiz sağlık kontrolü (admin.html yanlış port / Live Server koruması için)
        if path == "/api/ping":
            self._send_json({
                "ok": True,
                "service": "dijital-okul-panosu",
                "serverTime": datetime.now().isoformat(timespec="seconds"),
            })
            return

        if path == "/api/status":
            if not self._require_auth():
                return
            self._send_json(build_status_summary(self.server_port))
            return

        if path == "/api/posters":
            if not self._require_auth():
                return
            self._send_json({"ok": True, "items": list_posters()})
            return

        if path.startswith("/api/data/"):
            if not self._require_auth():
                return
            name = path[len("/api/data/"):].strip("/")
            if name not in ALLOWED_DATA_NAMES:
                self._send_json({"ok": False, "error": f"İzin verilmeyen veri adı: {name}"}, HTTPStatus.BAD_REQUEST)
                return
            fpath = DATA_DIR / f"{name}.json"
            if not fpath.exists():
                self._send_json({"ok": False, "error": f"{name}.json bulunamadı."}, HTTPStatus.NOT_FOUND)
                return
            data = read_json_silent(fpath)
            if data is None:
                self._send_json({"ok": False, "error": f"{name}.json okunamadı."}, HTTPStatus.INTERNAL_SERVER_ERROR)
                return
            self._send_json({"ok": True, "name": name, "data": data})
            return

        self._send_json({"ok": False, "error": "Bilinmeyen API uç noktası."}, HTTPStatus.NOT_FOUND)

    # -------------------- POST --------------------
    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        if path == "/api/login":
            body = self._read_json_body()
            if body is None:
                return
            pin = str(body.get("pin", "")).strip()
            if not pin or not verify_pin(pin):
                self._send_json({"ok": False, "error": "Hatalı yönetici PIN kodu."}, HTTPStatus.UNAUTHORIZED)
                return
            token, expires_at = create_session_token()
            self._send_json({"ok": True, "token": token, "expiresAt": expires_at})
            return

        if path == "/api/logout":
            token = self._get_bearer_token()
            revoke_session_token(token)
            self._send_json({"ok": True})
            return

        # Aşağıdaki tüm POST uç noktaları Bearer token zorunlu kılar
        if not self._require_auth():
            return

        if path == "/api/change-pin":
            body = self._read_json_body()
            if body is None:
                return
            current_pin = str(body.get("currentPin", "")).strip()
            new_pin = str(body.get("newPin", "")).strip()
            if not verify_pin(current_pin):
                self._send_json({"ok": False, "error": "Mevcut PIN kodu doğrulanamadı."}, HTTPStatus.BAD_REQUEST)
                return
            if len(new_pin) < 4 or len(new_pin) > 20:
                self._send_json({"ok": False, "error": "Yeni PIN en az 4, en fazla 20 karakter olmalıdır."}, HTTPStatus.BAD_REQUEST)
                return
            update_pin(new_pin)
            self._send_json({"ok": True, "message": "Yönetici PIN kodu başarıyla güncellendi."})
            return

        if path.startswith("/api/data/"):
            name = path[len("/api/data/"):].strip("/")
            if name not in ALLOWED_DATA_NAMES:
                self._send_json({"ok": False, "error": f"Yazma izni olmayan dosya: {name}"}, HTTPStatus.BAD_REQUEST)
                return
            body = self._read_json_body()
            if body is None:
                return
            # Gövde doğrudan veri nesnesi veya { "data": {...} } biçiminde kabul edilir
            payload = body["data"] if ("data" in body and isinstance(body["data"], dict) and len(body) == 1) else body
            payload["updatedAt"] = datetime.now().isoformat(timespec="seconds")
            target_path = DATA_DIR / f"{name}.json"
            with _file_lock:
                atomic_write_json(target_path, payload)
            self._send_json({"ok": True, "name": name, "updatedAt": payload["updatedAt"], "data": payload})
            return

        if path == "/api/upload/logo":
            body = self._read_json_body()
            if body is None:
                return
            target = str(body.get("target", "")).strip().lower()
            if target not in ALLOWED_LOGO_TARGETS:
                self._send_json(
                    {"ok": False, "error": "Geçersiz logo hedefi. ('okul' veya 'meb' olmalıdır)"},
                    HTTPStatus.BAD_REQUEST,
                )
                return

            try:
                _stem, ext = sanitize_filename(body.get("filename", ""), ALLOWED_POSTER_EXTS)
                file_bytes = decode_base64_payload(body.get("contentBase64", ""), MAX_LOGO_BYTES)
            except ValueError as err:
                self._send_json({"ok": False, "error": str(err)}, HTTPStatus.BAD_REQUEST)
                return

            IMAGES_DIR.mkdir(parents=True, exist_ok=True)
            backup_dir = IMAGES_DIR / "backups"
            backup_dir.mkdir(parents=True, exist_ok=True)

            canonical_name = f"{target}-logo{ext}"
            dest = (IMAGES_DIR / canonical_name).resolve()
            if dest.parent != IMAGES_DIR.resolve():
                self._send_json({"ok": False, "error": "Güvenli olmayan dosya yolu."}, HTTPStatus.BAD_REQUEST)
                return

            ts_prefix = datetime.now().strftime("%Y%m%d_%H%M%S")
            epoch_ts = int(time.time())
            backed_up: List[str] = []

            with _file_lock:
                # Önceki aynı hedefe ait logoyu backups/ altına yedekle ve farklı uzantıları temizle
                for existing in list(IMAGES_DIR.iterdir()):
                    if (
                        existing.is_file()
                        and existing.stem.lower() == f"{target}-logo"
                        and existing.suffix.lower() in ALLOWED_POSTER_EXTS
                    ):
                        backup_target = backup_dir / f"{ts_prefix}_{existing.name}"
                        shutil.copy2(str(existing), str(backup_target))
                        backed_up.append(backup_target.name)
                        if existing.resolve() != dest:
                            try:
                                existing.unlink()
                            except OSError:
                                pass

                tmp_dest = dest.with_suffix(dest.suffix + f".tmp.{secrets.token_hex(3)}")
                tmp_dest.write_bytes(file_bytes)
                os.replace(str(tmp_dest), str(dest))

                # settings.json içindeki ilgili logo yolunu ve önbellek kırıcı zaman damgasını güncelle
                settings_path = DATA_DIR / "settings.json"
                settings_obj = read_json_silent(settings_path) or {}
                rel_path = f"assets/images/{canonical_name}"
                if target == "okul":
                    settings_obj["okulLogoPath"] = rel_path
                else:
                    settings_obj["mebLogoPath"] = rel_path
                settings_obj["logoUpdatedAt"] = epoch_ts
                settings_obj["updatedAt"] = datetime.now().isoformat(timespec="seconds")
                atomic_write_json(settings_path, settings_obj)

            self._send_json({
                "ok": True,
                "target": target,
                "filename": canonical_name,
                "path": rel_path,
                "logoUpdatedAt": epoch_ts,
                "backedUpFiles": backed_up,
                "settings": settings_obj,
            })
            return

        if path == "/api/upload/poster":
            body = self._read_json_body()
            if body is None:
                return
            try:
                stem, ext = sanitize_filename(body.get("filename", ""), ALLOWED_POSTER_EXTS)
                file_bytes = decode_base64_payload(body.get("contentBase64", ""), MAX_POSTER_BYTES)
            except ValueError as err:
                self._send_json({"ok": False, "error": str(err)}, HTTPStatus.BAD_REQUEST)
                return

            POSTERS_DIR.mkdir(parents=True, exist_ok=True)
            unique_name = f"{stem}-{datetime.now().strftime('%Y%m%d-%H%M%S')}-{secrets.token_hex(2)}{ext}"
            dest = (POSTERS_DIR / unique_name).resolve()
            if dest.parent != POSTERS_DIR.resolve():
                self._send_json({"ok": False, "error": "Güvenli olmayan dosya yolu."}, HTTPStatus.BAD_REQUEST)
                return

            tmp_dest = dest.with_suffix(dest.suffix + ".tmp")
            with _file_lock:
                tmp_dest.write_bytes(file_bytes)
                os.replace(str(tmp_dest), str(dest))

            rel_url = f"assets/images/posters/{unique_name}"
            self._send_json({
                "ok": True,
                "filename": unique_name,
                "url": rel_url,
                "sizeBytes": len(file_bytes),
            })
            return

        if path == "/api/upload/excel":
            body = self._read_json_body()
            if body is None:
                return
            excel_type = str(body.get("type", "")).strip().lower()
            if excel_type not in EXCEL_TYPE_TO_FOLDER:
                self._send_json(
                    {"ok": False, "error": "Geçersiz Excel türü. (birthdays | duties | schedule | books)"},
                    HTTPStatus.BAD_REQUEST,
                )
                return

            try:
                stem, ext = sanitize_filename(body.get("filename", ""), ALLOWED_EXCEL_EXTS)
                file_bytes = decode_base64_payload(body.get("contentBase64", ""), MAX_EXCEL_BYTES)
            except ValueError as err:
                self._send_json({"ok": False, "error": str(err)}, HTTPStatus.BAD_REQUEST)
                return

            target_dir = EXCEL_TYPE_TO_FOLDER[excel_type]
            backup_dir = target_dir / "backups"
            target_dir.mkdir(parents=True, exist_ok=True)
            backup_dir.mkdir(parents=True, exist_ok=True)

            backed_up: List[str] = []
            moved_backups: List[Tuple[Path, Path]] = []
            ts_prefix = datetime.now().strftime("%Y%m%d_%H%M%S")
            new_filename = f"{stem}{ext}"
            dest_path = target_dir / new_filename

            with _file_lock:
                # Klasördeki mevcut .xls/.xlsx dosyalarını backups/ klasörüne yedekle
                for existing in list(target_dir.iterdir()):
                    if existing.is_file() and existing.suffix.lower() in ALLOWED_EXCEL_EXTS and not existing.name.startswith("~$"):
                        backup_target = backup_dir / f"{ts_prefix}_{existing.name}"
                        shutil.move(str(existing), str(backup_target))
                        backed_up.append(backup_target.name)
                        moved_backups.append((existing, backup_target))

                tmp_dest = dest_path.with_suffix(dest_path.suffix + ".tmp")
                tmp_dest.write_bytes(file_bytes)
                os.replace(str(tmp_dest), str(dest_path))

            sync_result = run_excel_sync(self.server_port)
            if not sync_result["ok"]:
                # Başarısız senkronizasyonda bozuk dosyayı sil ve önceki sağlam Excel dosyasını geri yükle (Rollback)
                with _file_lock:
                    try:
                        if dest_path.exists():
                            dest_path.unlink()
                    except OSError:
                        pass
                    for orig_path, backup_path in moved_backups:
                        try:
                            if backup_path.exists():
                                shutil.move(str(backup_path), str(orig_path))
                        except OSError:
                            pass

                err_lines = [
                    ln.strip()
                    for ln in ((sync_result.get("stderr") or "") + "\n" + (sync_result.get("stdout") or "")).splitlines()
                    if ln.strip()
                ]
                err_hint = next((ln for ln in reversed(err_lines) if "[HATA]" in ln), err_lines[-1] if err_lines else "")
                sync_result["rolledBack"] = True
                sync_result["uploadedFile"] = new_filename
                sync_result["backedUpFiles"] = []
                sync_result["error"] = (
                    "Yüklenen Excel dosyası beklenen formatta olmadığı için işlem iptal edildi; "
                    "önceki sağlam dosya otomatik olarak geri yüklendi."
                    + (f" Detay: {err_hint}" if err_hint else "")
                )
                self._send_json(sync_result, HTTPStatus.UNPROCESSABLE_ENTITY)
                return

            sync_result["rolledBack"] = False
            sync_result["uploadedFile"] = new_filename
            sync_result["backedUpFiles"] = backed_up
            self._send_json(sync_result, HTTPStatus.OK)
            return

        if path == "/api/meb/fetch-item":
            body = self._read_json_body()
            if body is None:
                return
            raw_url = str(body.get("url", "")).strip()
            download_img = body.get("downloadImage", True) is not False
            try:
                item = parse_meb_item(raw_url, download_image=download_img)
            except ValueError as err:
                self._send_json({"ok": False, "error": str(err)}, HTTPStatus.BAD_REQUEST)
                return
            except Exception as err:
                self._send_json({"ok": False, "error": f"İçerik çekilirken hata oluştu: {err}"}, HTTPStatus.BAD_GATEWAY)
                return
            self._send_json({"ok": True, "item": item})
            return

        if path == "/api/meb/fetch-list":
            body = self._read_json_body()
            if body is None:
                return
            raw_url = str(body.get("url", "")).strip()
            kind = str(body.get("kind", "haber")).strip().lower()
            if kind not in ("haber", "duyuru"):
                kind = "duyuru" if "duyuru" in raw_url.lower() else "haber"
            limit = body.get("limit", 12)
            try:
                result = parse_meb_list(raw_url, kind=kind, limit=limit)
            except ValueError as err:
                self._send_json({"ok": False, "error": str(err)}, HTTPStatus.BAD_REQUEST)
                return
            except Exception as err:
                self._send_json({"ok": False, "error": f"Liste taranırken hata oluştu: {err}"}, HTTPStatus.BAD_GATEWAY)
                return
            self._send_json(result)
            return

        if path == "/api/sync-excel":
            result = run_excel_sync(self.server_port)
            status_code = HTTPStatus.OK if result["ok"] else HTTPStatus.INTERNAL_SERVER_ERROR
            self._send_json(result, status_code)
            return

        self._send_json({"ok": False, "error": "Bilinmeyen API uç noktası."}, HTTPStatus.NOT_FOUND)

    # -------------------- DELETE --------------------
    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        if not path.startswith("/api/posters/"):
            self._send_json({"ok": False, "error": "Bilinmeyen DELETE uç noktası."}, HTTPStatus.NOT_FOUND)
            return

        if not self._require_auth():
            return

        raw_filename = path[len("/api/posters/"):]
        # Path traversal koruması: tek segmentli dosya adı olmalı ve POSTERS_DIR içinde çözümlenmeli
        if (
            not raw_filename
            or "/" in raw_filename
            or "\\" in raw_filename
            or ".." in raw_filename
            or Path(raw_filename).name != raw_filename
        ):
            self._send_json({"ok": False, "error": "Geçersiz dosya adı."}, HTTPStatus.BAD_REQUEST)
            return

        posters_root = POSTERS_DIR.resolve()
        target = (posters_root / raw_filename).resolve()
        if target.parent != posters_root or target.suffix.lower() not in ALLOWED_POSTER_EXTS:
            self._send_json({"ok": False, "error": "Bu dosya silinemez."}, HTTPStatus.FORBIDDEN)
            return

        if not target.exists() or not target.is_file():
            self._send_json({"ok": False, "error": "Afiş dosyası bulunamadı."}, HTTPStatus.NOT_FOUND)
            return

        with _file_lock:
            target.unlink()

        self._send_json({"ok": True, "deleted": raw_filename})


class DualStackThreadingHTTPServer(ThreadingHTTPServer):
    """Hem IPv4 (127.0.0.1 / LAN IP) hem IPv6 (::1 localhost) bağlantılarını tek sokette kabul eder."""
    address_family = socket.AF_INET6
    allow_reuse_address = os.name != "nt"
    daemon_threads = True

    def server_bind(self) -> None:
        try:
            self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        except OSError:
            pass
        super().server_bind()


class ExclusiveThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = os.name != "nt"
    daemon_threads = True


# =============================================================================
# SUNUCU BAŞLATICI
# =============================================================================
def create_server(port: int) -> ThreadingHTTPServer:
    try:
        return DualStackThreadingHTTPServer(("::", port), PanoRequestHandler)
    except OSError:
        return ExclusiveThreadingHTTPServer(("0.0.0.0", port), PanoRequestHandler)


def main() -> int:
    port = DEFAULT_PORT
    if len(sys.argv) > 1:
        try:
            port = int(sys.argv[1])
        except ValueError:
            print(f"[HATA] Geçersiz port numarası: {sys.argv[1]}")
            return 1

    ensure_auth_file()
    POSTERS_DIR.mkdir(parents=True, exist_ok=True)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    try:
        PID_FILE.write_text(str(os.getpid()), encoding="utf-8")
    except OSError:
        pass

    PanoRequestHandler.server_port = port
    server = create_server(port)
    local_ip = get_local_ip()

    print("=" * 72, flush=True)
    print(" ATATÜRK ANADOLU LİSESİ — DİJİTAL PANO SUNUCUSU", flush=True)
    print("=" * 72, flush=True)
    print(f" Canlı Pano (Yerel)      : http://localhost:{port}", flush=True)
    print(f" Yönetici Paneli (Yerel) : http://localhost:{port}/admin.html", flush=True)
    print(f" Canlı Pano (Okul Ağı)   : http://{local_ip}:{port}", flush=True)
    print(f" Yönetici (Okul Ağı)     : http://{local_ip}:{port}/admin.html", flush=True)
    print(" Durdurmak için          : CTRL + C", flush=True)
    print("=" * 72, flush=True)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[BİLGİ] Sunucu kapatılıyor...", flush=True)
    finally:
        server.server_close()
        try:
            if PID_FILE.exists() and PID_FILE.read_text(encoding="utf-8").strip() == str(os.getpid()):
                PID_FILE.unlink()
        except OSError:
            pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
