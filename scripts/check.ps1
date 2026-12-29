# BroadcastSpotter check: tells you if your machine is ready. Changes nothing.
# Run:  powershell -ExecutionPolicy Bypass -File scripts\check.ps1

$root   = Split-Path -Parent $PSScriptRoot
$tools  = "$env:USERPROFILE\tools"
$mvn    = "$tools\apache-maven-3.9.9\bin\mvn.cmd"
$jdk    = (Get-ChildItem 'C:\Program Files\Microsoft' -Directory -Filter 'jdk-17*' -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
$whisper = "$tools\whisper\Release\whisper-cli.exe"
$model   = "$tools\whisper\models\ivrit-turbo-ggml.bin"
$failed  = 0

function Check($name, $ok, $hint) {
    if ($ok) { Write-Host "[OK]   $name" -ForegroundColor Green }
    else { Write-Host "[FAIL] $name - $hint" -ForegroundColor Red; $script:failed++ }
}

# 1. Java 17
$javaOk = $false
if ($jdk) { $v = & "$jdk\bin\java.exe" -version 2>&1 | Out-String; $javaOk = $v -match '"17\.' }
Check "Java 17 installed" $javaOk "run scripts\setup.ps1, then reopen the terminal"

# 2. Maven
Check "Maven 3.9.9 installed" (Test-Path $mvn) "run scripts\setup.ps1"

# 3. whisper.cpp
Check "whisper-cli.exe found" (Test-Path $whisper) "run scripts\setup.ps1"

# 4. Hebrew model
Check "ivrit-ai model found" (Test-Path $model) "run scripts\setup.ps1 (about 1.5 GB download)"

# 5. Project compiles and self-tests pass
if ($javaOk -and (Test-Path $mvn)) {
    $env:JAVA_HOME = $jdk
    Push-Location $root
    & $mvn -q -B compile 2>&1 | Out-Null
    $compiled = ($LASTEXITCODE -eq 0)
    $tests = $false
    if ($compiled) {
        & "$jdk\bin\java.exe" "-Dfile.encoding=UTF-8" -cp target\classes backend.transcription.SelfTest | Out-Null
        $tests = ($LASTEXITCODE -eq 0)
    }
    Pop-Location
    Check "project compiles" $compiled "run mvn compile in the project and read the errors"
    Check "self-tests pass (8 tests)" $tests "run SelfTest and check which test printed FAIL"
} else {
    Check "project compiles" $false "fix Java and Maven first"
}

# 6. whisper runs on a generated audio clip (no download needed)
if ((Test-Path $whisper) -and (Test-Path $model)) {
    Add-Type -AssemblyName System.Speech
    $wav = "$env:TEMP\bs-check.wav"
    $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
    $fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
    $synth.SetOutputToWaveFile($wav, $fmt)
    $synth.Speak("Hello, this is a test.")
    $synth.Dispose()
    $out = & $whisper -m $model -f $wav -l en -nt 2>$null | Out-String
    Check "whisper transcribes a test clip" ($out.Trim().Length -gt 0) "whisper ran but produced no text; check the model file"
    Write-Host "       whisper output: $($out.Trim())"
    Remove-Item $wav -ErrorAction SilentlyContinue
} else {
    Check "whisper transcribes a test clip" $false "install whisper and the model first"
}

Write-Host ""
if ($failed -eq 0) { Write-Host "All checks passed. Your machine is ready." -ForegroundColor Green }
else { Write-Host "$failed check(s) failed. Fix the items marked FAIL and run this again." -ForegroundColor Yellow }
