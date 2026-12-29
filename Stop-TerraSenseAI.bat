@echo off
echo Stopping TerraSense AI background servers (ports 8000 and 5173)...
powershell -NoProfile -ExecutionPolicy Bypass -Command "foreach ($p in @(8000, 5173)) { Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue } }"
echo TerraSense AI stopped.
timeout /t 2 >nul
