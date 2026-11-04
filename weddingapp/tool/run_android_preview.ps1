param(
    [string]$Device = 'emulator-5554',
    [string]$ApiBaseUrl = 'http://10.0.2.2:4000/api'
)
$ErrorActionPreference = 'Stop'
$env:FLUTTER_WINDOWS = 'false'
$env:ORG_GRADLE_PROJECT_emulatorPreview = 'true'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    & flutter run --release --no-enable-impeller --no-pub -d $Device "--dart-define=API_BASE_URL=$ApiBaseUrl"
    if ($LASTEXITCODE -ne 0) { throw "Flutter exited with code $LASTEXITCODE" }
} finally {
    Pop-Location
}
