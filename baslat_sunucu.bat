@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"
title Ataturk Anadolu Lisesi - Dijital Pano Sunucusu

echo.
echo ========================================================================
echo  ATATURK ANADOLU LISESI - DIJITAL PANO SUNUCUSU
echo ========================================================================
echo.

where py >nul 2>&1
if %errorlevel%==0 (
    py -u "%~dp0pano_sunucu.py"
) else (
    where python >nul 2>&1
    if %errorlevel%==0 (
        python -u "%~dp0pano_sunucu.py"
    ) else (
        echo [HATA] Python 3 bulunamadi. Lutfen Python kurulumunu kontrol edin.
    )
)

echo.
pause
endlocal
