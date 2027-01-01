@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"
title Ataturk Anadolu Lisesi - Dijital Pano Kiosk

echo.
echo ========================================================================
echo  ATATURK ANADOLU LISESI - DIJITAL PANO KIOSK BASLATICI
echo ========================================================================
echo.

set "PY_CMD="
where py >nul 2>&1
if %errorlevel%==0 (
    set "PY_CMD=py"
) else (
    where python >nul 2>&1
    if %errorlevel%==0 (
        set "PY_CMD=python"
    )
)

if "%PY_CMD%"=="" (
    echo [HATA] Bilgisayarda Python bulunamadi. Lutfen Python 3 kurun.
    pause
    exit /b 1
)

set "BOARD_URL=http://localhost:8080"
set "PING_URL=http://localhost:8080/api/ping"

:: Port 8080 zaten aciksa ikinci sunucu baslatma
%PY_CMD% -c "import urllib.request, sys; r = urllib.request.urlopen('%PING_URL%', timeout=2); sys.exit(0 if r.status == 200 else 1)" >nul 2>&1
if %errorlevel%==0 (
    echo [BILGI] Pano sunucusu zaten 8080 portunda calisiyor.
    goto :OPEN_BROWSER
)

echo [BILGI] Pano sunucusu arka planda baslatiliyor...
start "Dijital Pano Sunucu" /MIN %PY_CMD% -u "%~dp0pano_sunucu.py"

set /a WAIT_COUNT=0
:WAIT_SERVER
set /a WAIT_COUNT+=1
timeout /t 1 /nobreak >nul
%PY_CMD% -c "import urllib.request, sys; r = urllib.request.urlopen('%PING_URL%', timeout=2); sys.exit(0 if r.status == 200 else 1)" >nul 2>&1
if %errorlevel%==0 (
    echo [OK] Pano sunucusu hazir.
    goto :OPEN_BROWSER
)
if %WAIT_COUNT% LSS 12 goto :WAIT_SERVER

echo [UYARI] Sunucu 12 saniye icinde yanit vermedi; yine de tarayici aciliyor...

:OPEN_BROWSER
set "BROWSER="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if "%BROWSER%"=="" if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if "%BROWSER%"=="" if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "BROWSER=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if "%BROWSER%"=="" if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if "%BROWSER%"=="" if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"

if not "%BROWSER%"=="" (
    echo [BILGI] Kiosk tarayici onbellegi temizleniyor ve tam ekran aciliyor...
    if exist "%LOCALAPPDATA%\DijitalOkulPanosu_Kiosk\Default\Cache" rmdir /s /q "%LOCALAPPDATA%\DijitalOkulPanosu_Kiosk\Default\Cache" >nul 2>&1
    if exist "%LOCALAPPDATA%\DijitalOkulPanosu_Kiosk\Default\Code Cache" rmdir /s /q "%LOCALAPPDATA%\DijitalOkulPanosu_Kiosk\Default\Code Cache" >nul 2>&1
    start "" "%BROWSER%" --kiosk --user-data-dir="%LOCALAPPDATA%\DijitalOkulPanosu_Kiosk" --disk-cache-size=1 --no-first-run --disable-infobars --autoplay-policy=no-user-gesture-required "%BOARD_URL%"
) else (
    echo [BILGI] Chrome veya Edge bulunamadi; varsayilan tarayici aciliyor...
    start "" "%BOARD_URL%"
)

endlocal
exit /b 0
