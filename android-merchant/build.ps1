param(
    [Parameter(Mandatory)][string]$JavaHome,
    [Parameter(Mandatory)][string]$SdkRoot,
    [Parameter(Mandatory)][string]$SigningDirectory,
    [Parameter(Mandatory)][string]$OutputApk
)

$ErrorActionPreference = 'Stop'
$java = (Resolve-Path -LiteralPath $JavaHome).Path
$sdk = (Resolve-Path -LiteralPath $SdkRoot).Path
$signing = (Resolve-Path -LiteralPath $SigningDirectory).Path
$output = [IO.Path]::GetFullPath($OutputApk)
foreach ($file in @('rupesh-merchant.p12', 'signing-password.txt')) {
    if (-not (Test-Path -LiteralPath (Join-Path $signing $file) -PathType Leaf)) {
        throw "The existing signing directory must contain $file."
    }
}
if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'app/google-services.json') -PathType Leaf)) {
    throw 'Download the Rupesh Merchant Firebase Android configuration into app/google-services.json.'
}

$previousJava = $env:JAVA_HOME
$previousSdk = $env:ANDROID_HOME
$previousSigning = $env:RUPESH_ANDROID_SIGNING_DIRECTORY
try {
    $env:JAVA_HOME = $java
    $env:ANDROID_HOME = $sdk
    $env:RUPESH_ANDROID_SIGNING_DIRECTORY = $signing
    & (Join-Path $PSScriptRoot 'gradlew.bat') -p $PSScriptRoot :app:assembleRelease --console=plain
    if ($LASTEXITCODE -ne 0) { throw 'The Android release build failed.' }
    $signedApk = Join-Path $PSScriptRoot 'app/build/outputs/apk/release/app-release.apk'
    $signer = Join-Path $sdk 'build-tools/36.0.0/apksigner.bat'
    & $signer verify --verbose $signedApk
    if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed.' }
    New-Item -ItemType Directory -Path (Split-Path -Parent $output) -Force | Out-Null
    Copy-Item -LiteralPath $signedApk -Destination $output -Force
    Get-FileHash -LiteralPath $output -Algorithm SHA256
} finally {
    $env:JAVA_HOME = $previousJava
    $env:ANDROID_HOME = $previousSdk
    $env:RUPESH_ANDROID_SIGNING_DIRECTORY = $previousSigning
}
