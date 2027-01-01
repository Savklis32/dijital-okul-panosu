@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"
title Dijital Pano Sunucusunu Durdur

echo.
echo ========================================================================
echo  DIJITAL PANO SUNUCUSU DURDURULUYOR (PORT 8080)
echo ========================================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command "$stopped = New-Object 'System.Collections.Generic.HashSet[int]'; $pidFile = 'data\server.pid'; if (Test-Path $pidFile) { $rawPid = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1); if ($rawPid -match '^\d+$') { $p = Get-Process -Id ([int]$rawPid) -ErrorAction SilentlyContinue; if ($p -and $p.ProcessName -match '^(python|pythonw|py)$') { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue; [void]$stopped.Add($p.Id); Write-Host ('[OK] Durduruldu (PID dosyasi) -> PID ' + $p.Id + ' (' + $p.ProcessName + ')') } }; Remove-Item $pidFile -Force -ErrorAction SilentlyContinue }; $conns = Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue; foreach ($c in $conns) { $procId = [int]$c.OwningProcess; if ($procId -gt 0 -and -not $stopped.Contains($procId)) { $p = Get-Process -Id $procId -ErrorAction SilentlyContinue; if ($p -and $p.ProcessName -match '^(python|pythonw|py)$') { Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue; [void]$stopped.Add($procId); Write-Host ('[OK] Durduruldu (Port 8080) -> PID ' + $procId + ' (' + $p.ProcessName + ')') } } }; if ($stopped.Count -eq 0) { Write-Host '[BILGI] Port 8080 uzerinde calisan bir Dijital Pano sunucusu bulunamadi.' }"

echo.
pause
endlocal
