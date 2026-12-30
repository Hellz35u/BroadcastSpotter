# BroadcastSpotter setup (Windows). Installs the 4 things transcription needs.
# Skips anything already installed. Run:
#   powershell -ExecutionPolicy Bypass -File scripts\setup.ps1

$ErrorActionPreference = "Stop"
$tools    = "$env:USERPROFILE\tools"
$mvnDir   = "$tools\apache-maven-3.9.9"
$whisper  = "$tools\whisper"
$model    = "$whisper\models\ivrit-turbo-ggml.bin"
New-Item -ItemType Directory -Force "$tools", "$whisper\models" | Out-Null

# 1. JDK 17
if (-not (Get-ChildItem 'C:\Program Files\Microsoft' -Directory -Filter 'jdk-17*' -ErrorAction SilentlyContinue)) {
    winget install --id Microsoft.OpenJDK.17 -e --accept-package-agreements --accept-source-agreements
}

# 2. Maven 3.9.9
if (-not (Test-Path $mvnDir)) {
    $zip = "$tools\maven.zip"
    Invoke-WebRequest "https://archive.apache.org/dist/maven/maven-3/3.9.9/binaries/apache-maven-3.9.9-bin.zip" -OutFile $zip
    Expand-Archive $zip $tools -Force
    Remove-Item $zip
}

# 3. whisper.cpp (release b5907, Windows x64)
if (-not (Test-Path "$whisper\Release\whisper-cli.exe")) {
    $zip = "$whisper\whisper.zip"
    Invoke-WebRequest "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip" -OutFile $zip
    Expand-Archive $zip $whisper -Force
    Remove-Item $zip
}

# 4. ivrit-ai turbo model (about 1.5 GB)
if (-not (Test-Path $model)) {
    Invoke-WebRequest "https://huggingface.co/ivrit-ai/whisper-large-v3-turbo-ggml/resolve/main/ggml-model.bin" -OutFile $model
}

# Set paths for the user (new terminals pick them up)
$jdk = (Get-ChildItem 'C:\Program Files\Microsoft' -Directory -Filter 'jdk-17*' | Select-Object -First 1).FullName
[Environment]::SetEnvironmentVariable('JAVA_HOME', $jdk, 'User')
[Environment]::SetEnvironmentVariable('WHISPER_CLI', "$whisper\Release\whisper-cli.exe", 'User')
[Environment]::SetEnvironmentVariable('WHISPER_MODEL', $model, 'User')

Write-Host "Setup finished. Close and reopen the terminal, then check:"
Write-Host "  java -version   (should show 17)"
Write-Host "  & `"$mvnDir\bin\mvn.cmd`" -v"
Write-Host "Note: FFmpeg is only needed to extract audio from MP4 (install: winget install Gyan.FFmpeg)."
