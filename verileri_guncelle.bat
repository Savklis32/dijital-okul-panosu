@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"
title Dijital Pano - Excel Verilerini Guncelle
echo.
echo ========================================================================
echo  ATATURK ANADOLU LISESI - DIJITAL PANO VERI GUNCELLEME
echo ========================================================================
echo.
where py >nul 2>&1
if %errorlevel%==0 (
    py veri_guncelle.py
) else (
    where python >nul 2>&1
    if %errorlevel%==0 (
        python veri_guncelle.py
    ) else (
        echo [HATA] Bilgisayarda Python 3 bulunamadi. Lutfen Python kurulumunu kontrol edin.
        echo.
        pause
        endlocal
        exit /b 1
    )
)
echo.
pause
endlocal
