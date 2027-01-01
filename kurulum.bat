@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"
title Dijital Pano - Gerekli Paket Kurulumu

echo.
echo ========================================================================
echo  ATATURK ANADOLU LISESI - DIJITAL PANO PAKET KURULUMU
echo ========================================================================
echo.

set "PY_CMD="

python -c "import sys; sys.exit(0 if sys.version_info.major >= 3 else 1)" >nul 2>&1
if %errorlevel%==0 (
    set "PY_CMD=python"
    goto :PYTHON_FOUND
)

py -3 -c "import sys; sys.exit(0 if sys.version_info.major >= 3 else 1)" >nul 2>&1
if %errorlevel%==0 (
    set "PY_CMD=py -3"
    goto :PYTHON_FOUND
)

py -c "import sys; sys.exit(0 if sys.version_info.major >= 3 else 1)" >nul 2>&1
if %errorlevel%==0 (
    set "PY_CMD=py"
    goto :PYTHON_FOUND
)

:NO_PYTHON
echo [HATA] Bu bilgisayarda Python 3 kurulu degil veya PATH'e eklenmemis!
echo.
echo Lutfen asagidaki resmi adresten Python 3 indirin ve kurun:
echo   https://www.python.org/downloads/
echo.
echo ------------------------------------------------------------------------
echo  ONEMLI UYARI:
echo  Kurulum penceresinin en altindaki
echo      [X] "Add Python to PATH" (Python'u PATH'e ekle)
echo  kutusunu MUTLAKA isaretleyiniz!
echo ------------------------------------------------------------------------
echo.
echo Python kurulumu tamamlandiktan sonra bu dosyaya (kurulum.bat)
echo tekrar cift tiklayiniz.
echo.
if /i not "%~1"=="--no-pause" pause
endlocal
exit /b 1

:PYTHON_FOUND
echo [BILGI] Algilanan Python surumu:
%PY_CMD% --version
echo.

if not exist "requirements.txt" (
    echo [HATA] "requirements.txt" dosyasi proje klasorunde bulunamadi!
    echo.
    if /i not "%~1"=="--no-pause" pause
    endlocal
    exit /b 1
)

echo [BILGI] Excel veri isleme paketleri kuruluyor (pandas, xlrd, openpyxl)...
echo         Komut: %PY_CMD% -m pip install -r requirements.txt
echo.
%PY_CMD% -m pip install -r requirements.txt
if not %errorlevel%==0 (
    echo.
    echo [HATA] Paket kurulumu sirasinda bir sorun olustu.
    echo        Internet baglantinizi kontrol edip bu dosyayi tekrar calistirin.
    echo.
    if /i not "%~1"=="--no-pause" pause
    endlocal
    exit /b 1
)

echo.
echo ========================================================================
echo  [BASARILI] KURULUM TAMAMLANDI!
echo  Tum gerekli Python kutuphaneleri (pandas, xlrd, openpyxl) hazir.
echo  Panoyu baslatmak icin "baslat_kiosk.bat" veya "baslat_sunucu.bat"
echo  dosyasina cift tiklayabilirsiniz.
echo ========================================================================
echo.
if /i not "%~1"=="--no-pause" pause
endlocal
exit /b 0
