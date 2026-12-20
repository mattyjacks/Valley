@echo off
if exist "%SystemRoot%\py.exe" ("%SystemRoot%\py.exe" -3 "%~dp0valley.py" %* & exit /b %errorlevel%)
if exist "C:\Python313\python.exe" ("C:\Python313\python.exe" "%~dp0valley.py" %* & exit /b %errorlevel%)
python "%~dp0valley.py" %*
