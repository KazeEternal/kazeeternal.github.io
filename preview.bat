@echo off
rem Serve the site locally at http://localhost:8000 (needs Python or Node). Close this window to stop.
cd /d "%~dp0"
start "" http://localhost:8000/?mode=console
where py >nul 2>nul && (py -m http.server 8000 & goto :eof)
where python >nul 2>nul && (python -m http.server 8000 & goto :eof)
where npx >nul 2>nul && (npx --yes http-server -p 8000 -c-1 & goto :eof)
echo Neither Python nor Node was found. Install one from python.org or nodejs.org and run this again.
pause
