@echo off
rem SHIZEN media server: serves your episodes under media\ to the SHIZEN app and
rem prepares new ones automatically. Keep this window open while you study.
rem Extra options pass through, e.g. --public-url https://your-pc.your-tailnet.ts.net
title SHIZEN media server
cd /d "%~dp0.."
set "PUBLIC_URL_ARG="
if exist "generated\server\public-url" (
  set /p PUBLIC_URL=<"generated\server\public-url"
)
if defined PUBLIC_URL set "PUBLIC_URL_ARG=--public-url %PUBLIC_URL%"
uv run --project scripts/media shizen-media serve %PUBLIC_URL_ARG% %*
echo.
echo The server stopped. Press any key to close this window.
pause >nul
