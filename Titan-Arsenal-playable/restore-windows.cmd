@echo off
setlocal
cd /d "%~dp0"
if exist "Iron-Divide-Titan-Arsenal.html" (
  echo Iron-Divide-Titan-Arsenal.html already exists. Rename or remove it first.
  pause
  exit /b 1
)
set "TITANZIP=%TEMP%\titan-arsenal-%RANDOM%-%RANDOM%.zip"
copy /b /y part-00+part-01+part-02+part-03+part-04+part-05+part-06+part-07 "%TITANZIP%" >nul
if errorlevel 1 goto fail
powershell -NoProfile -Command "$ErrorActionPreference='Stop'; if ((Get-FileHash -LiteralPath $env:TITANZIP -Algorithm SHA256).Hash.ToLower() -ne '9c7aea3ee6a3012f34ac8c488d510aaff1e260b27d2c6f8e099867da134a5eba') { throw 'Archive checksum mismatch' }; Expand-Archive -LiteralPath $env:TITANZIP -DestinationPath .; if ((Get-FileHash -LiteralPath 'Iron-Divide-Titan-Arsenal.html' -Algorithm SHA256).Hash.ToLower() -ne '709faac311c82f574e313b5550e71150381537fe1477c4bfe2573a9824d50859') { throw 'HTML checksum mismatch' }"
if errorlevel 1 goto fail
del "%TITANZIP%"
echo Restored and verified Iron-Divide-Titan-Arsenal.html. Open it in your browser.
pause
exit /b 0
:fail
if exist "%TITANZIP%" del "%TITANZIP%"
echo Restoration failed. Check that all eight parts are present.
pause
exit /b 1
