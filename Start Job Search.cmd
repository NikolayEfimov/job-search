@echo off
setlocal DisableDelayedExpansion
set "NoDefaultCurrentDirectoryInExePath=1"
pushd "%~dp0" || exit /b 1
echo Starting Job Search. Leave this window open while you search.
py -3 -I -c "import sys; sys.exit(sys.version_info < (3,12))" >nul 2>nul
if not errorlevel 1 goto usepy
python -I -c "import sys; sys.exit(sys.version_info < (3,12))" >nul 2>nul
if errorlevel 1 goto missing
python -I start.py
goto done
:usepy
py -3 -I start.py
:done
if not errorlevel 1 goto success
echo Job Search stopped. Check the message above and try again.
goto failed
:missing
echo Install Python 3.12 or later from https://www.python.org/downloads/ and try again.
:failed
popd
pause
exit /b 1
:success
popd
exit /b 0
