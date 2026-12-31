@echo off
rem Compiles and starts BroadcastSpotter. The website opens in the browser.
title BroadcastSpotter
cd /d "%~dp0"
chcp 65001 >nul

where javac >nul 2>nul
if errorlevel 1 (
    echo Java JDK 11 or newer was not found. Install it and try again.
    pause
    exit /b 1
)

echo Starting BroadcastSpotter...
javac --release 11 -encoding UTF-8 -d target\run -sourcepath backend\src backend\src\Main.java
if errorlevel 1 (
    echo The program could not be compiled. See the message above.
    pause
    exit /b 1
)

java -Dstdout.encoding=UTF-8 -cp target\run Main
rem 1 means that the program failed, for example because it is already running
if %errorlevel%==1 pause
