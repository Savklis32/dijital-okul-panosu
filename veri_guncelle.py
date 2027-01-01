#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
===============================================================================
ATATÜRK ANADOLU LİSESİ — DİJİTAL PANO
AŞAMA 2: EXCEL (.xls / .xlsx) -> JSON VERİ DÖNÜŞTÜRÜCÜ
===============================================================================
Klasörlerdeki gerçek okul Excel dosyalarını SADECE OKUYARAK `data/` klasörüne
temiz, Türkçe karakter uyumlu UTF-8 JSON dosyaları üretir:
  - doğum tarihi ve yas/*.xls(x)       -> data/birthdays.json
  - nobet/*.xls(x)                     -> data/duties.json
  - sinifların ders programi/*.xls(x)  -> data/schedule.json
  - Kitap Listesi/*.xls(x)             -> data/books.json

Orijinal Excel dosyalarını ASLA silmez veya değiştirmez.
"""

from __future__ import annotations

import io
import json
import os
import re
import secrets
import sys
from datetime import datetime, time as dt_time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

# Windows konsolunda UTF-8 çıktıyı garanti altına al
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

try:
    import pandas as pd
except ImportError:
    print("[HATA] 'pandas' paketi kurulu değil. Kurmak için:")
    print("       py -m pip install pandas xlrd openpyxl")
    sys.exit(1)

for _pkg in ("xlrd", "openpyxl"):
    try:
        __import__(_pkg)
    except ImportError:
        print(f"[HATA] '{_pkg}' paketi kurulu değil. Kurmak için:")
        print("       py -m pip install pandas xlrd openpyxl")
        sys.exit(1)


# =============================================================================
# SABİTLER & KLASÖR YOLLARI
# =============================================================================
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
BOOKS_DIR = BASE_DIR / "Kitap Listesi"

FOLDERS = {
    "birthdays": BASE_DIR / "doğum tarihi ve yas",
    "duties": BASE_DIR / "nobet",
    "schedule": BASE_DIR / "sinifların ders programi",
    "books": BOOKS_DIR,
}

DAY_NAME_TO_NUM = {
    "pazartesi": 1,
    "salı": 2,
    "sali": 2,
    "çarşamba": 3,
    "carsamba": 3,
    "perşembe": 4,
    "persembe": 4,
    "cuma": 5,
}

DAY_NUM_TO_NAME = {
    1: "Pazartesi",
    2: "Salı",
    3: "Çarşamba",
    4: "Perşembe",
    5: "Cuma",
}

# Pano kartlarında temiz ve okunaklı görünmesi için uzun MEB ders adı eşleşmeleri
SUBJECT_DISPLAY_MAP = {
    "BİRİNCİ YABANCI DİL(İNG)": "İngilizce",
    "BİRİNCİ YABANCI DİL (İNG)": "İngilizce",
    "SEÇMELİ BİRİNCİ YABANCI DİL İNG": "Seçmeli İngilizce",
    "SEÇMELİ BİRİNCİ YABANCI DİL(İNG)": "Seçmeli İngilizce",
    "BEDEN EĞİTİMİ VE SPOR": "Beden Eğitimi",
    "BEDEN EĞİTİMİ VE SPOR/GÖRSEL SANATLAR/MÜ": "Beden Eğitimi / Sanat",
    "BEDEN EĞİTİMİ VE SPOR/GÖRSEL SANATLAR/MÜZİK": "Beden Eğitimi / Sanat",
    "DİN KÜLTÜRÜ VE AHLAK BİLGİSİ": "Din Kültürü",
    "TÜRK DİLİ VE EDEBİYATI": "Türk Dili ve Ed.",
    "SEÇMELİ TÜRK DİLİ VE EDEBİYATI": "Seçmeli Edebiyat",
    "REHBERLİK VE YÖNLENDİRME": "Rehberlik",
    "GÖRSEL SANATLAR/MÜZİK": "Görsel San. / Müzik",
    "SAĞLIK BİLGİSİ VE TRAFİK KÜLTÜRÜ": "Sağlık ve Trafik",
    "BİLİŞİM TEKNOLOJİLERİ VE YAZILIM": "Bilişim Teknolojileri",
    "T.C. İNKILAP TARİHİ VE ATATÜRKÇÜLÜK": "T.C. İnkılap Tarihi",
    "ÇAĞDAŞ TÜRK VE DÜNYA TARİHİ": "Çağdaş Türk Tarihi",
    "DEMOKRASİ VE İNSAN HAKLARI": "Demokrasi ve İnsan H.",
    "PROJE TASARIMI VE UYGULAMALARI": "Proje Tasarımı",
    "ASTRONOMİ VE UZAY BİLİMLERİ": "Astronomi ve Uzay",
    "TÜRK KÜLTÜR VE MEDENİYET TARİHİ": "Türk Kültür Tarihi",
    "HEDEF TEMELLİ DESTEK EĞİTİMİ MATEMETİK": "Destek Eğitimi (Mat.)",
    "HEDEF TEMELLİ DESTEK EĞİTİMİ MATEMATİK": "Destek Eğitimi (Mat.)",
    "HEDEF TEMELLİ DESTEK EĞİTİMİ TDE": "Destek Eğitimi (TDE)",
    "HEDEF TEMELLİ DESTEK EĞİTİMİ FELSEFE": "Destek Eğitimi (Felsefe)",
    "KUR'AN-I KERİM": "Kur'an-ı Kerim",
    "KUR`AN-I KERİM": "Kur'an-ı Kerim",
    "MATEMATİK UYGULAMALARI": "Matematik Uyg.",
    "ADABIMUAŞERET": "Adabımuaşeret",
    "PEYGAMBERİMİZİN HAYATI": "Peygamberimizin Hayatı",
    "TEMEL DİNİ BİLGİLER": "Temel Dini Bilgiler",
}

LOWERCASE_PARTICLES = {"ve", "ile", "veya", "da", "de"}
PRESERVE_UPPER_TOKENS = {"T.C.", "TDE", "AYT", "TYT", "YKS", "MEB"}


# =============================================================================
# TÜRKÇE METİN VE EXCEL YARDIMCI FONKSİYONLARI
# =============================================================================
def tr_lower(text: str) -> str:
    """Türkçe büyük/küçük harf kuralına tam uygun küçük harfe çevirme (I->ı, İ->i)."""
    if not text:
        return ""
    return (
        text.replace("I", "ı")
        .replace("İ", "i")
        .lower()
    )


def tr_upper(text: str) -> str:
    """Türkçe kuralına uygun büyük harfe çevirme (i->İ, ı->I)."""
    if not text:
        return ""
    return (
        text.replace("i", "İ")
        .replace("ı", "I")
        .upper()
    )


def _capitalize_tr_token(token: str, is_first: bool = False) -> str:
    """Tek bir kelimeyi (tire, kesme işareti ve parantezleri koruyarak) Türkçe başlık biçimine çevirir."""
    if not token:
        return ""

    upper_check = tr_upper(token)
    if upper_check in PRESERVE_UPPER_TOKENS:
        return upper_check

    # Parantez / tırnak / noktalama ile sarılı kısaltmaları koru (ör. (TDE), (AYT), YKS.)
    m_wrap = re.match(
        r"^([^A-Za-zÇĞİÖŞÜçğıöşü0-9]*)([A-Za-zÇĞİÖŞÜçğıöşü0-9.]+?)([^A-Za-zÇĞİÖŞÜçğıöşü0-9]*)$",
        token,
    )
    if m_wrap:
        lead, core, trail = m_wrap.groups()
        core_upper = tr_upper(core)
        if core_upper in PRESERVE_UPPER_TOKENS:
            return f"{lead}{core_upper}{trail}"
        if core.endswith(".") and tr_upper(core[:-1]) in PRESERVE_UPPER_TOKENS:
            return f"{lead}{tr_upper(core[:-1])}.{trail}"

    lower_token = tr_lower(token)
    if not is_first and lower_token in LOWERCASE_PARTICLES:
        return lower_token

    # İlk harf karakterini bulup yalnızca onu Türkçe büyük harfe çevir (parantez/tırnak sonrası dahil)
    chars = list(lower_token)
    for idx, ch in enumerate(chars):
        if ch.isalpha():
            chars[idx] = tr_upper(ch)
            break
    return "".join(chars)


def tr_title(text: str) -> str:
    """
    Türkçe karakter duyarlı Başlık Formatı (Turkish Title Case).
    Örnekler:
      - "AHMET YILMAZ"      -> "Ahmet Yılmaz"
      - "İREM KAYA"         -> "İrem Kaya"
      - "A.DEMİR"           -> "A. Demir"
      - "Ö.ÇELİK ARSLAN"    -> "Ö. Çelik Arslan"
      - "H.ŞAHİN"           -> "H. Şahin"
      - "ECE AYDIN"         -> "Ece Aydın"
      - "IŞIK"              -> "Işık"
    """
    if not text:
        return ""

    cleaned = re.sub(r"\s+", " ", str(text).strip())
    if not cleaned:
        return ""

    # Baş harf kısaltmalarında noktadan sonra boşluk yoksa ekle (ör. A.DEMİR -> A. DEMİR, T.POLAT -> T. POLAT)
    cleaned = re.sub(r"\.(?=[A-ZÇĞİÖŞÜa-zçğıöşü])", ". ", cleaned)
    # T.C. kısaltmasını bitişik koru
    cleaned = re.sub(r"\bT\.\s+C\.", "T.C.", cleaned, flags=re.IGNORECASE)

    # Virgül ve slash etrafındaki boşlukları düzenle
    cleaned = re.sub(r"\s*,\s*", ", ", cleaned)
    cleaned = re.sub(r"\s*/\s*", " / ", cleaned)

    words = cleaned.split(" ")
    result_words: List[str] = []

    for i, word in enumerate(words):
        if word == "/":
            result_words.append("/")
            continue
        if "-" in word and not word.startswith("-"):
            # Tireli ifadelerde (ör. Kur'an-ı) yalnızca uygun parçaları büyüt
            parts = word.split("-")
            formatted_parts = []
            for p_idx, p in enumerate(parts):
                p_low = tr_lower(p)
                if p_idx > 0 and p_low in {"ı", "i", "u", "ü"}:
                    formatted_parts.append(p_low)
                else:
                    formatted_parts.append(_capitalize_tr_token(p, is_first=(i == 0 and p_idx == 0)))
            result_words.append("-".join(formatted_parts))
        else:
            result_words.append(_capitalize_tr_token(word, is_first=(i == 0)))

    return " ".join(result_words)


def clean_cell(val: Any) -> str:
    """Excel hücre değerini güvenli biçimde temiz metne dönüştürür."""
    if val is None or (isinstance(val, float) and pd.isna(val)) or pd.isna(val):
        return ""
    return re.sub(r"\s+", " ", str(val).strip())


def find_excel_file(folder: Path) -> Path:
    """Verilen klasör içindeki en güncel .xls / .xlsx dosyasını otomatik bulur."""
    if not folder.exists() or not folder.is_dir():
        raise FileNotFoundError(f"Klasör bulunamadı: {folder}")

    candidates = sorted(
        [
            p for p in folder.iterdir()
            if p.is_file()
            and not p.name.startswith("~$")
            and p.suffix.lower() in (".xls", ".xlsx")
        ],
        key=lambda p: (p.stat().st_mtime, p.name.lower()),
        reverse=True,
    )

    if not candidates:
        raise FileNotFoundError(f"'{folder.name}' klasöründe .xls veya .xlsx dosyası bulunamadı.")

    return candidates[0]


def read_excel_raw(filepath: Path) -> pd.DataFrame:
    """Hem eski BIFF8 .xls (xlrd) hem modern .xlsx (openpyxl) dosyalarını güvenli okur."""
    ext = filepath.suffix.lower()
    if ext == ".xls":
        import xlrd

        # Bazı eski MEB/Bilsa .xls dosyalarındaki zararsız OLE2 SSCS/SSAT uyarısını sustur
        book = xlrd.open_workbook(str(filepath), logfile=io.StringIO())
        return pd.read_excel(book, header=None, engine="xlrd")
    return pd.read_excel(filepath, header=None, engine="openpyxl")


def read_excel_sheet_raw(filepath: Path, preferred_sheet: Optional[str] = None) -> pd.DataFrame:
    """Belirtilen sayfa adını (yoksa ilk sayfayı) hem .xls hem .xlsx için header=None olarak okur."""
    ext = filepath.suffix.lower()
    if ext == ".xls":
        import xlrd

        book = xlrd.open_workbook(str(filepath), logfile=io.StringIO())
        target: Any = 0
        if preferred_sheet:
            pref_low = tr_lower(clean_cell(preferred_sheet))
            for sname in book.sheet_names():
                if tr_lower(clean_cell(sname)) == pref_low:
                    target = sname
                    break
        return pd.read_excel(book, sheet_name=target, header=None, engine="xlrd")

    with pd.ExcelFile(filepath, engine="openpyxl") as xf:
        target = 0
        if preferred_sheet:
            pref_low = tr_lower(clean_cell(preferred_sheet))
            for sname in xf.sheet_names:
                if tr_lower(clean_cell(sname)) == pref_low:
                    target = sname
                    break
        return pd.read_excel(xf, sheet_name=target, header=None)


def is_all_upper_text(text: str) -> bool:
    """Metinde en az bir harf varsa ve tüm harfler büyükse True döner."""
    letters = [ch for ch in text if ch.isalpha()]
    return bool(letters) and all(ch.isupper() for ch in letters)


def has_all_upper_word(text: str) -> bool:
    """Metinde en az 2 harfli ve tamamen büyük harfli bir kelime varsa True döner."""
    for token in re.split(r"[\s/\-,]+", text):
        letters = [ch for ch in token if ch.isalpha()]
        if len(letters) >= 2 and all(ch.isupper() for ch in letters):
            return True
    return False


def format_subject_name(raw_name: str, fallback_code: str = "") -> str:
    """Uzun MEB ders adını temiz, okunaklı pano ders adına çevirir."""
    cleaned = clean_cell(raw_name).replace("`", "'")
    if not cleaned:
        return fallback_code

    # Sondaki ders saati ekini temizle (ör. COĞRAFYA-2 -> COĞRAFYA, YAZILIM-1 -> YAZILIM)
    no_suffix = re.sub(r"\s*-\s*\d+\s*$", "", cleaned).strip()
    upper_key = tr_upper(no_suffix)

    if upper_key in SUBJECT_DISPLAY_MAP:
        return SUBJECT_DISPLAY_MAP[upper_key]

    return tr_title(no_suffix)


def format_teacher_names(raw_teacher: str) -> str:
    """Tek veya virgüllü çoklu öğretmen adlarını temiz Türkçe başlık formatına çevirir."""
    cleaned = clean_cell(raw_teacher)
    if not cleaned:
        return ""
    parts = [tr_title(p) for p in cleaned.split(",") if clean_cell(p)]
    return " / ".join(parts)


# =============================================================================
# 1) DOĞUM TARİHLERİ DÖNÜŞTÜRÜCÜ -> data/birthdays.json
# =============================================================================
def _validate_calendar_date(day: int, month: int, year: int) -> Optional[Tuple[int, int, int]]:
    """Gün/ay/yıl değerlerinin gerçek bir takvim tarihi olduğunu doğrular."""
    if not (1900 <= year <= 2100):
        return None
    try:
        datetime(year, month, day)
    except ValueError:
        return None
    return day, month, year


def parse_birth_date(raw_val: Any) -> Optional[Tuple[int, int, int]]:
    """datetime/Timestamp veya GG.AA.YYYY / YYYY-AA-GG metinlerinden (day, month, year) çıkarır."""
    if raw_val is None or pd.isna(raw_val):
        return None

    if isinstance(raw_val, (datetime, pd.Timestamp)):
        return _validate_calendar_date(int(raw_val.day), int(raw_val.month), int(raw_val.year))

    text = clean_cell(raw_val)
    if not text:
        return None

    # GG.AA.YYYY veya GG/AA/YYYY
    m = re.match(r"^(\d{1,2})[./-](\d{1,2})[./-](\d{4})", text)
    if m:
        return _validate_calendar_date(int(m.group(1)), int(m.group(2)), int(m.group(3)))

    # YYYY-AA-GG (metin olarak gelmişse)
    m_iso = re.match(r"^(\d{4})-(\d{1,2})-(\d{1,2})", text)
    if m_iso:
        return _validate_calendar_date(int(m_iso.group(3)), int(m_iso.group(2)), int(m_iso.group(1)))

    return None


def parse_birthdays(filepath: Path) -> Dict[str, Any]:
    df = read_excel_raw(filepath)

    current_class = ""
    classes_seen: List[str] = []
    students: List[Dict[str, Any]] = []

    class_pattern = re.compile(
        r"(?:(\d{1,2})\.\s*Sınıf|(Hazırlık)(?:\s+Sınıfı)?)\s*/\s*([A-ZÇĞİÖŞÜ])\s*Şubesi",
        re.IGNORECASE,
    )

    for idx in range(len(df)):
        col0 = clean_cell(df.iat[idx, 0]) if df.shape[1] > 0 else ""

        # Yeni şube başlığı satırı
        if "Sınıf Listesi" in col0:
            m = class_pattern.search(col0)
            if m:
                branch = tr_upper(m.group(3))
                current_class = f"{m.group(1)}-{branch}" if m.group(1) else f"Hazırlık-{branch}"
                if current_class not in classes_seen:
                    classes_seen.append(current_class)
            continue

        # Öğrenci satırı (0. sütun yalnızca rakam)
        if re.fullmatch(r"\d+", col0):
            first_name = clean_cell(df.iat[idx, 3]) if df.shape[1] > 3 else ""
            last_name = clean_cell(df.iat[idx, 6]) if df.shape[1] > 6 else ""
            raw_dob = df.iat[idx, 11] if df.shape[1] > 11 else None

            parsed_dob = parse_birth_date(raw_dob)
            if not first_name or not parsed_dob:
                continue

            day, month, birth_year = parsed_dob
            full_name = tr_title(f"{first_name} {last_name}".strip())

            students.append({
                "name": full_name,
                "class": current_class,
                "day": day,
                "month": month,
                "birthYear": birth_year,
            })

    return {
        "updatedAt": datetime.now().isoformat(timespec="seconds"),
        "sourceFile": filepath.name,
        "totalClasses": len(classes_seen),
        "totalStudents": len(students),
        "students": students,
    }


# =============================================================================
# 2) NÖBET ÇİZELGESİ DÖNÜŞTÜRÜCÜ -> data/duties.json
# =============================================================================
VP_HEADER_KEYWORDS = ("md", "müd", "mud", "idare")


def is_numeric_header(text: str) -> bool:
    """Başlık satırındaki -1, -2, -3.0 gibi negatif/sayısal yer tutucuları ayıklar."""
    return bool(re.fullmatch(r"-?\d+(?:[.,]\d+)?", text.strip()))


def is_vice_principal_header(text: str) -> bool:
    """Başlık metninin Nöbetçi Müdür Yardımcısı / İdare sütununa ait olup olmadığını kontrol eder."""
    low = tr_lower(text)
    return any(kw in low for kw in VP_HEADER_KEYWORDS)


def format_duty_area_label(raw_header: str) -> str:
    """Nöbet alanı başlığını okunaklı Türkçe başlık formatına çevirir (ör. KAT 1 -> 1. Kat, BAHÇE -> Bahçe)."""
    cleaned = clean_cell(raw_header)
    if not cleaned:
        return ""
    low = tr_lower(cleaned)

    m_kat = re.fullmatch(r"kat\s*(\d+)", low)
    if m_kat:
        return f"{m_kat.group(1)}. Kat"

    m_num_kat = re.fullmatch(r"(\d+)\.?\s*kat", low)
    if m_num_kat:
        return f"{m_num_kat.group(1)}. Kat"

    return tr_title(cleaned)


def _row_has_duty_headers(df: pd.DataFrame, row_idx: int) -> bool:
    """Satırın 1+ sütunlarında sayısal olmayan anlamlı başlık hücreleri olup olmadığını kontrol eder."""
    if row_idx < 0 or row_idx >= len(df):
        return False
    count = 0
    for c in range(1, df.shape[1]):
        val = clean_cell(df.iat[row_idx, c])
        if val and not is_numeric_header(val):
            count += 1
    return count >= 2


def detect_duty_columns(df: pd.DataFrame) -> Tuple[List[int], List[Tuple[str, int]], set]:
    """
    Nöbet çizelgesindeki başlık satırını dinamik bulur ve
    (vp_cols, [(alan_adi, col_idx), ...], occupied_cols) döndürür.
    """
    header_row: Optional[int] = None

    # 1) "Nöbet Yerleri ->" satırını ara; başlık satırı kendisi veya 1 üst satırıdır
    for r in range(len(df)):
        col0_low = tr_lower(clean_cell(df.iat[r, 0])) if df.shape[1] > 0 else ""
        if "nöbet yerleri" in col0_low or "nobet yerleri" in col0_low:
            if _row_has_duty_headers(df, r):
                header_row = r
            elif _row_has_duty_headers(df, r - 1):
                header_row = r - 1
            break

    # 2) Yedek: "Bahçe" / "BAHÇE" içeren başlık satırını tara
    if header_row is None:
        for r in range(len(df)):
            for c in range(1, df.shape[1]):
                val_low = tr_lower(clean_cell(df.iat[r, c]))
                if "bahçe" in val_low or "bahce" in val_low:
                    if _row_has_duty_headers(df, r):
                        header_row = r
                        break
            if header_row is not None:
                break

    if header_row is None:
        raise ValueError("Nöbet çizelgesinde başlık satırı ('Nöbet Yerleri ->' / 'Bahçe') tespit edilemedi.")

    occupied_cols: set = set()
    vp_cols: List[int] = []
    location_cols: List[Tuple[str, int]] = []

    for c in range(1, df.shape[1]):
        raw_val = clean_cell(df.iat[header_row, c])
        if not raw_val or is_numeric_header(raw_val):
            continue

        occupied_cols.add(c)
        if is_vice_principal_header(raw_val):
            vp_cols.append(c)
        else:
            location_cols.append((format_duty_area_label(raw_val), c))

    return vp_cols, location_cols, occupied_cols


def collect_column_teachers(
    df: pd.DataFrame,
    row_indices: List[int],
    col: int,
    occupied_cols: set,
) -> List[str]:
    """
    3 satırlık gün bloğunda verilen sütundan öğretmen adlarını toplar.
    Birleştirilmiş hücre kayması koruması: `col - 1` başsızsa ve `col` boş olup
    `col - 1` doluysa o değeri de bu başlığa dahil eder.
    """
    left_fallback = (col - 1) if (col - 1 >= 1 and (col - 1) not in occupied_cols) else None
    teachers: List[str] = []

    for r in row_indices:
        if r < 0 or r >= len(df):
            continue
        val = clean_cell(df.iat[r, col]) if col < df.shape[1] else ""
        if not val and left_fallback is not None and left_fallback < df.shape[1]:
            val = clean_cell(df.iat[r, left_fallback])
        if val:
            formatted = tr_title(val)
            if formatted not in teachers:
                teachers.append(formatted)

    return teachers


def parse_duties(filepath: Path) -> Dict[str, Any]:
    df = read_excel_raw(filepath)
    vp_cols, location_cols, occupied_cols = detect_duty_columns(df)

    days_output: Dict[str, Any] = {}

    for idx in range(len(df)):
        col0 = clean_cell(df.iat[idx, 0]) if df.shape[1] > 0 else ""
        if not col0:
            continue

        day_num = DAY_NAME_TO_NUM.get(tr_lower(col0))
        if not day_num:
            continue

        block_rows = [idx - 1, idx, idx + 1]

        vp_list: List[str] = []
        for v_col in vp_cols:
            for name in collect_column_teachers(df, block_rows, v_col, occupied_cols):
                if name not in vp_list:
                    vp_list.append(name)
        vice_principal = " • ".join(vp_list) if vp_list else "—"

        locations = []
        for area_name, col_idx in location_cols:
            teachers = collect_column_teachers(df, block_rows, col_idx, occupied_cols)
            locations.append({
                "area": area_name,
                "teachers": teachers,
            })

        days_output[str(day_num)] = {
            "dayName": DAY_NUM_TO_NAME[day_num],
            "vicePrincipal": vice_principal,
            "locations": locations,
        }

    # Günleri 1..5 sırasına göre diz
    ordered_days = {str(k): days_output[str(k)] for k in sorted(int(x) for x in days_output.keys())}

    return {
        "updatedAt": datetime.now().isoformat(timespec="seconds"),
        "sourceFile": filepath.name,
        "totalDays": len(ordered_days),
        "days": ordered_days,
    }


# =============================================================================
# 3) SINIF DERS PROGRAMLARI DÖNÜŞTÜRÜCÜ -> data/schedule.json
# =============================================================================
DEFAULT_PERIOD_COLS = [5, 6, 8, 10, 13, 16, 18, 20]
LUNCH_BREAK_THRESHOLD_MIN = 25


def parse_time_hm(raw_val: Any) -> Optional[str]:
    """Excel hücresinden geçerli HH:MM saat bilgisini çıkarır."""
    if raw_val is None or (isinstance(raw_val, float) and pd.isna(raw_val)) or pd.isna(raw_val):
        return None

    if isinstance(raw_val, (datetime, pd.Timestamp, dt_time)):
        return f"{int(raw_val.hour):02d}:{int(raw_val.minute):02d}"

    if isinstance(raw_val, (int, float)) and 0 < float(raw_val) < 1:
        total_min = int(round(float(raw_val) * 24 * 60))
        h, m = divmod(total_min, 60)
        if 0 <= h <= 23 and 0 <= m <= 59:
            return f"{h:02d}:{m:02d}"

    text = clean_cell(raw_val)
    if not text:
        return None

    m = re.fullmatch(r"(\d{1,2})[:.](\d{2})(?::\d{2})?", text)
    if not m:
        return None

    h, mins = int(m.group(1)), int(m.group(2))
    if 0 <= h <= 23 and 0 <= mins <= 59:
        return f"{h:02d}:{mins:02d}"
    return None


def hm_to_minutes(hm: str) -> int:
    """HH:MM biçimindeki saati gün başından itibaren toplam dakikaya çevirir."""
    h, m = hm.split(":")
    return int(h) * 60 + int(m)


def extract_saat_block(df: pd.DataFrame, saat_row: int, period_cols: List[int]) -> List[Dict[str, Any]]:
    """
    0. sütunu 'Saat' olan satırın bir üst (r-1) ve bir alt (r+1) satırından
    ders başlangıç/bitiş saatlerini okur (eski Bilsa boş satır kayması için r+2 yedeğiyle).
    """
    def _read_row_times(row_idx: int) -> Dict[int, str]:
        found: Dict[int, str] = {}
        if row_idx < 0 or row_idx >= len(df):
            return found
        for p_idx, col in enumerate(period_cols, start=1):
            if col < df.shape[1]:
                t_val = parse_time_hm(df.iat[row_idx, col])
                if t_val:
                    found[p_idx] = t_val
        return found

    starts = _read_row_times(saat_row - 1)
    if not starts:
        starts = _read_row_times(saat_row - 2)

    ends = _read_row_times(saat_row + 1)
    if not ends:
        ends = _read_row_times(saat_row + 2)

    periods: List[Dict[str, Any]] = []
    for p_idx in range(1, len(period_cols) + 1):
        st = starts.get(p_idx)
        en = ends.get(p_idx)
        if st and en:
            periods.append({
                "period": p_idx,
                "start": st,
                "end": en,
            })

    return periods


def build_bell_slots(
    periods: List[Dict[str, Any]],
    lunch_threshold_min: int = LUNCH_BREAK_THRESHOLD_MIN,
) -> List[Dict[str, Any]]:
    """
    Ders saatleri listesinden ders, teneffüs ve öğle arası zaman çizelgesi üretir.
    İki ardışık ders arasındaki boşluk >= 25 dk ise 'Öğle Arası', daha kısaysa 'Teneffüs' olur.
    """
    slots: List[Dict[str, Any]] = []
    for i, item in enumerate(periods):
        slots.append({
            "type": "lesson",
            "period": item["period"],
            "label": f"{item['period']}. DERS",
            "start": item["start"],
            "end": item["end"],
        })
        if i + 1 < len(periods):
            nxt = periods[i + 1]
            gap_min = hm_to_minutes(nxt["start"]) - hm_to_minutes(item["end"])
            if gap_min > 0:
                is_lunch = gap_min >= lunch_threshold_min
                slots.append({
                    "type": "lunch" if is_lunch else "recess",
                    "nextPeriod": nxt["period"],
                    "label": "Öğle Arası" if is_lunch else "Teneffüs",
                    "start": item["end"],
                    "end": nxt["start"],
                    "durationMin": gap_min,
                })
    return slots


def detect_period_columns(df: pd.DataFrame, class_row_idx: int) -> List[int]:
    """Sınıf başlığının hemen altındaki -1..-8 satırından 8 ders sütununu dinamik doğrular."""
    header_row = class_row_idx + 1
    if header_row >= len(df):
        return list(DEFAULT_PERIOD_COLS)

    found: Dict[int, int] = {}
    for col in range(df.shape[1]):
        val = clean_cell(df.iat[header_row, col])
        m = re.fullmatch(r"-?([1-8])", val)
        if m:
            found[int(m.group(1))] = col

    if len(found) == 8:
        return [found[p] for p in range(1, 9)]

    return list(DEFAULT_PERIOD_COLS)


def extract_class_legend(df: pd.DataFrame, start_row: int, end_row: int) -> Dict[str, Dict[str, str]]:
    """
    Bir şube bloğu altındaki lejant tablosunu (1. sütun = S.No rakam) okur.
    Uzun ders adlarının üst/alt satıra taştığı (wrapped) durumları da eksiksiz birleştirir.
    """
    legend: Dict[str, Dict[str, str]] = {}

    for r in range(start_row, end_row):
        col1 = clean_cell(df.iat[r, 1]) if df.shape[1] > 1 else ""
        if not re.fullmatch(r"\d+", col1):
            continue

        code = clean_cell(df.iat[r, 2]) if df.shape[1] > 2 else ""
        if not code:
            continue

        # Ders adı: normalde 5. sütunda; çok uzun adlar (r-1) ve (r+1) satırlarına bölünür
        raw_name = clean_cell(df.iat[r, 5]) if df.shape[1] > 5 else ""
        if not raw_name:
            parts = []
            if r - 1 >= start_row:
                prev_sno = clean_cell(df.iat[r - 1, 1])
                prev_name = clean_cell(df.iat[r - 1, 5]) if df.shape[1] > 5 else ""
                if not re.fullmatch(r"\d+", prev_sno) and prev_name and prev_name != "Dersin Adı":
                    parts.append(prev_name)
            if r + 1 < end_row:
                next_sno = clean_cell(df.iat[r + 1, 1])
                next_name = clean_cell(df.iat[r + 1, 5]) if df.shape[1] > 5 else ""
                if not re.fullmatch(r"\d+", next_sno) and next_name:
                    parts.append(next_name)
            raw_name = " ".join(parts).strip()

        # Öğretmen tam adı: 11. sütun (gerekirse taşma kontrolü)
        raw_teacher = clean_cell(df.iat[r, 11]) if df.shape[1] > 11 else ""
        if not raw_teacher:
            t_parts = []
            if r - 1 >= start_row and not re.fullmatch(r"\d+", clean_cell(df.iat[r - 1, 1])):
                pt = clean_cell(df.iat[r - 1, 11]) if df.shape[1] > 11 else ""
                if pt:
                    t_parts.append(pt)
            if r + 1 < end_row and not re.fullmatch(r"\d+", clean_cell(df.iat[r + 1, 1])):
                nt = clean_cell(df.iat[r + 1, 11]) if df.shape[1] > 11 else ""
                if nt:
                    t_parts.append(nt)
            raw_teacher = " ".join(t_parts).strip()

        legend[code] = {
            "rawSubject": raw_name,
            "subject": format_subject_name(raw_name, fallback_code=code),
            "teacher": format_teacher_names(raw_teacher),
        }

    return legend


def parse_schedule(filepath: Path) -> Dict[str, Any]:
    df = read_excel_raw(filepath)

    # 2. sütunu "Sınıf" olan tüm şube başlangıç satırlarını bul
    block_starts: List[int] = []
    for r in range(len(df)):
        if df.shape[1] > 2 and clean_cell(df.iat[r, 2]) == "Sınıf":
            block_starts.append(r)

    classes_output: List[Dict[str, Any]] = []
    bell_days_raw: Dict[str, List[Dict[str, Any]]] = {}

    for b_idx, start_row in enumerate(block_starts):
        end_row = block_starts[b_idx + 1] if b_idx + 1 < len(block_starts) else len(df)

        class_name = clean_cell(df.iat[start_row, 4]) if df.shape[1] > 4 else ""
        homeroom_raw = clean_cell(df.iat[start_row, 17]) if df.shape[1] > 17 else ""
        homeroom_teacher = tr_title(homeroom_raw) if homeroom_raw else ""

        if not class_name:
            continue

        period_cols = detect_period_columns(df, start_row)
        legend = extract_class_legend(df, start_row, end_row)

        days_map: Dict[str, List[Dict[str, Any]]] = {}
        active_saat_periods: List[Dict[str, Any]] = []

        for r in range(start_row, end_row):
            col0 = clean_cell(df.iat[r, 0]) if df.shape[1] > 0 else ""
            col0_low = tr_lower(col0)

            # "Saat" satırı: üst satır (r-1) başlangıç, alt satır (r+1) bitiş saatleri
            if col0_low == "saat":
                extracted = extract_saat_block(df, r, period_cols)
                if extracted:
                    active_saat_periods = extracted
                continue

            day_num = DAY_NAME_TO_NUM.get(col0_low)
            if not day_num:
                continue

            day_key = str(day_num)
            if active_saat_periods and day_key not in bell_days_raw:
                bell_days_raw[day_key] = [dict(p) for p in active_saat_periods]

            code_row = r - 2
            teacher_row = r
            day_lessons: List[Dict[str, Any]] = []

            for p_idx, col in enumerate(period_cols, start=1):
                lesson_code = clean_cell(df.iat[code_row, col]) if (0 <= code_row < len(df) and col < df.shape[1]) else ""
                teacher_code = clean_cell(df.iat[teacher_row, col]) if (col < df.shape[1]) else ""

                if not lesson_code:
                    day_lessons.append({
                        "period": p_idx,
                        "code": "",
                        "subject": "Boş Ders",
                        "teacher": "—",
                    })
                    continue

                legend_info = legend.get(lesson_code)
                if legend_info:
                    subject_display = legend_info["subject"] or lesson_code
                    teacher_display = legend_info["teacher"] or (tr_title(teacher_code) if teacher_code else "—")
                else:
                    subject_display = lesson_code
                    teacher_display = tr_title(teacher_code) if teacher_code else "—"

                day_lessons.append({
                    "period": p_idx,
                    "code": lesson_code,
                    "subject": subject_display,
                    "teacher": teacher_display,
                })

            days_map[day_key] = day_lessons

        grade_match = re.match(r"^(\d+)", class_name)
        grade_num = int(grade_match.group(1)) if grade_match else 9

        ordered_days = {str(k): days_map[str(k)] for k in sorted(int(x) for x in days_map.keys())}

        classes_output.append({
            "name": class_name,
            "grade": grade_num,
            "homeroomTeacher": homeroom_teacher,
            "days": ordered_days,
        })

    # Dinamik zil / ders saatleri bloğunu oluştur
    ordered_bell_days = {
        str(k): bell_days_raw[str(k)]
        for k in sorted(int(x) for x in bell_days_raw.keys())
    }
    weekday_periods = (
        ordered_bell_days.get("1")
        or ordered_bell_days.get("2")
        or ordered_bell_days.get("3")
        or ordered_bell_days.get("4")
        or []
    )
    friday_periods = ordered_bell_days.get("5") or weekday_periods

    bell_schedule: Optional[Dict[str, Any]] = None
    if ordered_bell_days:
        slots_by_day = {
            k: build_bell_slots(v, LUNCH_BREAK_THRESHOLD_MIN)
            for k, v in ordered_bell_days.items()
        }
        bell_schedule = {
            "lunchThresholdMin": LUNCH_BREAK_THRESHOLD_MIN,
            "days": ordered_bell_days,
            "weekday": weekday_periods,
            "friday": friday_periods,
            "slots": slots_by_day,
        }

    payload: Dict[str, Any] = {
        "updatedAt": datetime.now().isoformat(timespec="seconds"),
        "sourceFile": filepath.name,
        "totalClasses": len(classes_output),
    }
    if bell_schedule is not None:
        payload["bellSchedule"] = bell_schedule
    payload["classes"] = classes_output

    return payload


# =============================================================================
# 4) KİTAP OKUMA LİSTESİ DÖNÜŞTÜRÜCÜ -> data/books.json
# =============================================================================
def _normalize_book_header(text: str) -> str:
    low = tr_lower(clean_cell(text))
    return (
        low.replace("ı", "i")
        .replace("ş", "s")
        .replace("ğ", "g")
        .replace("ü", "u")
        .replace("ö", "o")
        .replace("ç", "c")
    )


def _detect_book_columns(df: pd.DataFrame) -> Tuple[int, int, int, int, int]:
    """
    Kitap listesi başlık satırını dinamik bulur ve
    (data_start_row, col_no, col_title, col_author, col_publisher) döndürür.
    Başlık bulunamazsa varsayılan (0, 0, 1, 2, 3) kullanılır.
    """
    scan_limit = min(8, len(df))
    for r in range(scan_limit):
        col_no: Optional[int] = None
        col_title: Optional[int] = None
        col_author: Optional[int] = None
        col_publisher: Optional[int] = None

        for c in range(df.shape[1]):
            h = _normalize_book_header(clean_cell(df.iat[r, c]))
            if not h:
                continue
            if col_no is None and (h in ("sira no", "sira", "no", "s.no", "sno") or "sira no" in h):
                col_no = c
            elif col_title is None and ("kitap" in h or h in ("eser", "eser adi", "baslik")):
                col_title = c
            elif col_author is None and ("yazar" in h):
                col_author = c
            elif col_publisher is None and ("yayinevi" in h or "yayin evi" in h or "yayinci" in h):
                col_publisher = c

        matched_count = sum(x is not None for x in (col_no, col_title, col_author, col_publisher))
        if matched_count >= 2 and col_title is not None:
            return (
                r + 1,
                col_no if col_no is not None else 0,
                col_title,
                col_author if col_author is not None else 2,
                col_publisher if col_publisher is not None else 3,
            )

    return 0, 0, 1, 2, 3


def parse_books(filepath: Path) -> Dict[str, Any]:
    """Kitap Listesi Excel dosyasını okuyup temiz Türkçe kitap listesi sözlüğü üretir."""
    df = read_excel_sheet_raw(filepath, preferred_sheet="Kitap Listesi")
    data_start, col_no, col_title, col_author, col_publisher = _detect_book_columns(df)

    items: List[Dict[str, Any]] = []
    seen_ids: set = set()

    for r in range(data_start, len(df)):
        raw_title = clean_cell(df.iat[r, col_title]) if col_title < df.shape[1] else ""
        if not raw_title:
            continue

        raw_author = clean_cell(df.iat[r, col_author]) if col_author < df.shape[1] else ""
        raw_publisher = clean_cell(df.iat[r, col_publisher]) if col_publisher < df.shape[1] else ""
        raw_no = clean_cell(df.iat[r, col_no]) if col_no < df.shape[1] else ""

        no_val: Optional[int] = None
        if raw_no:
            m_no = re.fullmatch(r"(\d+)(?:[.,]0+)?", raw_no)
            if m_no:
                no_val = int(m_no.group(1))
        if no_val is None or no_val <= 0:
            no_val = len(items) + 1

        # Kitap İsmi ve Yazar İsmi: yalnızca tamamen BÜYÜK HARF ise tr_title() uygula
        title_clean = tr_title(raw_title) if is_all_upper_text(raw_title) else raw_title
        author_clean = tr_title(raw_author) if is_all_upper_text(raw_author) else raw_author

        # Yayınevi: büyük harfli kayıtları (İLETİŞİM YAYINLARI, YAPI KREDİ Yayınları vb.) tr_title() ile temizle
        publisher_clean = (
            tr_title(raw_publisher)
            if (raw_publisher and (is_all_upper_text(raw_publisher) or has_all_upper_word(raw_publisher)))
            else raw_publisher
        )

        base_id = f"book-{no_val}"
        book_id = base_id
        suffix = 2
        while book_id in seen_ids:
            book_id = f"{base_id}-{suffix}"
            suffix += 1
        seen_ids.add(book_id)

        items.append({
            "id": book_id,
            "no": no_val,
            "title": title_clean,
            "author": author_clean,
            "publisher": publisher_clean,
            "active": True,
        })

    return {
        "updatedAt": datetime.now().isoformat(timespec="seconds"),
        "sourceFile": filepath.name,
        "totalBooks": len(items),
        "items": items,
    }


# =============================================================================
# JSON KAYIT VE ANA ÇALIŞTIRICI
# =============================================================================
def write_json(path: Path, payload: Dict[str, Any]) -> None:
    """JSON dosyasını geçici dosyaya yazıp os.replace() ile atomik olarak günceller."""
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


def main() -> int:
    print("=" * 72)
    print(" ATATÜRK ANADOLU LİSESİ — EXCEL -> JSON VERİ GÜNCELLEME")
    print("=" * 72)

    DATA_DIR.mkdir(parents=True, exist_ok=True)

    try:
        # 1. Doğum Günleri
        b_file = find_excel_file(FOLDERS["birthdays"])
        birthdays_data = parse_birthdays(b_file)
        if birthdays_data.get("totalStudents", 0) == 0:
            raise ValueError(
                f"Doğum tarihi dosyasında ('{b_file.name}') geçerli öğrenci kaydı bulunamadı. "
                "Mevcut birthdays.json korundu; lütfen e-Okul'dan 'Sadece Veri (Excel)' formatında indirin."
            )
        b_out = DATA_DIR / "birthdays.json"
        write_json(b_out, birthdays_data)

        sample_b = next(
            (s for s in birthdays_data["students"] if s["day"] == 30 and s["month"] == 12),
            birthdays_data["students"][0] if birthdays_data["students"] else None,
        )
        print(f"\n[1/4] Doğum Günleri OK -> {b_out.relative_to(BASE_DIR)}")
        print(f"      Kaynak : {b_file.name}")
        print(f"      Özet   : {birthdays_data['totalClasses']} şube, {birthdays_data['totalStudents']} öğrenci")
        print(f"      Örnek  : {sample_b}")

        # 2. Nöbet Çizelgesi
        d_file = find_excel_file(FOLDERS["duties"])
        duties_data = parse_duties(d_file)
        if duties_data.get("totalDays", 0) == 0:
            raise ValueError(
                f"Nöbet çizelgesi dosyasında ('{d_file.name}') geçerli nöbet günü bulunamadı. "
                "Mevcut duties.json korundu; lütfen Bilsa Haftalık Ders Dağıtımından Excel olarak indirin."
            )
        d_out = DATA_DIR / "duties.json"
        write_json(d_out, duties_data)

        sample_d = duties_data.get("days", {}).get("1") or next(iter(duties_data.get("days", {}).values()), None)
        print(f"\n[2/4] Nöbet Listesi OK -> {d_out.relative_to(BASE_DIR)}")
        print(f"      Kaynak : {d_file.name}")
        print(f"      Özet   : {duties_data['totalDays']} nöbet günü (Pazartesi–Cuma)")
        vp_summary = " | ".join(
            f"{d_obj.get('dayName', k)}: {d_obj.get('vicePrincipal', '—')}"
            for k, d_obj in duties_data.get("days", {}).items()
        )
        print(f"      Md.Yrd.: {vp_summary}")
        if sample_d:
            loc_preview = ", ".join(f"{l['area']}: {', '.join(l['teachers'])}" for l in sample_d.get("locations", []))
            print(f"      Örnek  : {sample_d.get('dayName', '—')} | {loc_preview}")

        # 3. Sınıf Ders Programları
        s_file = find_excel_file(FOLDERS["schedule"])
        schedule_data = parse_schedule(s_file)
        classes_list = schedule_data.get("classes") or []
        if not classes_list:
            raise ValueError(
                f"Ders programı dosyasında ('{s_file.name}') geçerli sınıf bloğu bulunamadı. "
                "Mevcut schedule.json korundu; lütfen Bilsa Haftalık Ders Dağıtımından Excel olarak indirin."
            )
        s_out = DATA_DIR / "schedule.json"
        write_json(s_out, schedule_data)

        sample_s = classes_list[0]
        range_label = f"{classes_list[0]['name']} – {classes_list[-1]['name']}"
        print(f"\n[3/4] Ders Programı OK -> {s_out.relative_to(BASE_DIR)}")
        print(f"      Kaynak : {s_file.name}")
        print(f"      Özet   : {schedule_data['totalClasses']} şube ({range_label})")

        bell_info = schedule_data.get("bellSchedule") or {}
        wd_periods = bell_info.get("weekday") or []
        fr_periods = bell_info.get("friday") or []
        if wd_periods or fr_periods:
            def _fmt_bell_span(periods_list: List[Dict[str, Any]], slots_list: List[Dict[str, Any]]) -> str:
                if not periods_list:
                    return "—"
                span = f"{periods_list[0]['start']}–{periods_list[-1]['end']} ({len(periods_list)} ders)"
                lunch = next((sl for sl in slots_list if sl.get("type") == "lunch"), None)
                if lunch:
                    span += f", Öğle: {lunch['start']}–{lunch['end']}"
                return span

            bell_slots_map = bell_info.get("slots") or {}
            wd_str = _fmt_bell_span(wd_periods, bell_slots_map.get("1", []))
            fr_str = _fmt_bell_span(fr_periods, bell_slots_map.get("5", []))
            print(f"      Zil    : Pzt–Per {wd_str} | Cuma {fr_str}")

        mon_lessons = sample_s.get("days", {}).get("1") or []
        first_lesson = mon_lessons[0] if mon_lessons else next(
            (lessons[0] for lessons in sample_s.get("days", {}).values() if lessons),
            None,
        )
        if first_lesson:
            print(
                f"      Örnek  : {sample_s.get('name', '—')} (Sınıf Öğrt.: {sample_s.get('homeroomTeacher', '—')}) "
                f"| 1. Ders: {first_lesson.get('subject', '—')} — {first_lesson.get('teacher', '—')}"
            )

        # 4. Kitap Okuma Listesi (Klasör yoksa veya boşsa mevcut sağlam books.json korunur)
        book_excels = (
            [
                p for p in BOOKS_DIR.iterdir()
                if p.is_file()
                and not p.name.startswith("~$")
                and p.suffix.lower() in (".xls", ".xlsx")
            ]
            if (BOOKS_DIR.exists() and BOOKS_DIR.is_dir())
            else []
        )

        if not book_excels:
            print("\n[4/4] Kitap Listesi ATLANDI -> 'Kitap Listesi/' klasörü yok veya boş (mevcut data/books.json korundu).")
        else:
            bk_file = find_excel_file(BOOKS_DIR)
            books_data = parse_books(bk_file)
            if books_data.get("totalBooks", 0) == 0:
                raise ValueError(
                    f"Kitap listesi dosyasında ('{bk_file.name}') geçerli kitap kaydı bulunamadı. "
                    "Mevcut books.json korundu; sütunların Sıra No, Kitap İsmi, Yazar İsmi, Yayınevi biçiminde olduğundan emin olun."
                )
            bk_out = DATA_DIR / "books.json"
            write_json(bk_out, books_data)

            sample_bk = books_data["items"][0] if books_data.get("items") else None
            print(f"\n[4/4] Kitap Listesi OK -> {bk_out.relative_to(BASE_DIR)}")
            print(f"      Kaynak : {bk_file.name}")
            print(f"      Özet   : {books_data['totalBooks']} kitap tavsiyesi")
            if sample_bk:
                print(
                    f"      Örnek  : #{sample_bk.get('no')} {sample_bk.get('title')} — "
                    f"{sample_bk.get('author')} ({sample_bk.get('publisher')})"
                )

        print("\n" + "=" * 72)
        print(" TÜM VERİLER BAŞARIYLA GÜNCELLENDİ!")
        print("=" * 72)
        return 0

    except Exception as exc:
        print(f"\n[HATA] Dönüştürme sırasında sorun oluştu: {exc}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
