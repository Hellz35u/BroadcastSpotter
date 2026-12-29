"# BroadcastSpotter" 
## Transcription (Hebrew speech-to-text)
Converts Hebrew speech to text with word timestamps, and finds keywords. Code is in `backend/transcription`.
### What to download
1. **JDK 17** (Microsoft OpenJDK 17)
2. **Maven 3.9.9**
3. **whisper.cpp** release `b5907`, file `whisper-bin-x64.zip`
4. **ivrit-ai turbo model**: `ggml-model.bin` from [ivrit-ai/whisper-large-v3-turbo-ggml](https://huggingface.co/ivrit-ai/whisper-large-v3-turbo-ggml) (about 1.5 GB)
5. **FFmpeg** (only for extracting audio from MP4): `winget install Gyan.FFmpeg`
### Easiest way
```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
powershell -ExecutionPolicy Bypass -File scripts\check.ps1
```
`setup.ps1` downloads items 1 to 4 and skips what already exists. `check.ps1` should print `All checks passed`.

