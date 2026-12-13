param(
  [Parameter(Mandatory)] [string]$JavaHome,
  [Parameter(Mandatory)] [string]$AndroidJar,
  [Parameter(Mandatory)] [string]$BuildTools,
  [Parameter(Mandatory)] [string]$SigningDirectory,
  [Parameter(Mandatory)] [string]$OutputApk
)
$ErrorActionPreference = 'Stop'
$env:JAVA_HOME = (Resolve-Path -LiteralPath $JavaHome).Path
$env:PATH = (Join-Path $env:JAVA_HOME 'bin') + ';' + $env:PATH
$output = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputApk)
$signing = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($SigningDirectory)
$android = (Resolve-Path -LiteralPath $AndroidJar).Path
$tools = (Resolve-Path -LiteralPath $BuildTools).Path
$scratch = Join-Path ([IO.Path]::GetTempPath()) ('rupesh-merchant-apk-' + [Guid]::NewGuid().ToString('N'))

function Invoke-Checked([string]$Command, [string[]]$Arguments) {
  & $Command @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Command failed with exit code $LASTEXITCODE" }
}

try {
  $aapt = Join-Path $tools 'aapt2.exe'
  $zipalign = Join-Path $tools 'zipalign.exe'
  $apksigner = Join-Path $tools 'apksigner.bat'
  $d8 = Join-Path $tools 'd8.bat'
  $res = Join-Path $scratch 'res/drawable'
  $classes = Join-Path $scratch 'classes'
  $dex = Join-Path $scratch 'dex'
  New-Item -ItemType Directory -Force -Path $res,$classes,$dex,$signing,(Split-Path -Parent $output) | Out-Null
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot '../public/logo.png') -Destination (Join-Path $res 'merchant_icon.png')
  $compiledResources = Join-Path $scratch 'resources.zip'
  $unsigned = Join-Path $scratch 'unsigned.apk'
  $aligned = Join-Path $scratch 'aligned.apk'
  Invoke-Checked $aapt @('compile','--dir',(Split-Path -Parent $res),'-o',$compiledResources)
  Invoke-Checked $aapt @('link','-I',$android,'--manifest',(Join-Path $PSScriptRoot 'AndroidManifest.xml'),'-o',$unsigned,$compiledResources)
  $source = Join-Path $PSScriptRoot 'src/in/rupeshvastralaya/merchant/MerchantActivity.java'
  Invoke-Checked 'javac.exe' @('--release','8','-encoding','UTF-8','-classpath',$android,'-d',$classes,$source)
  $classFile = Join-Path $classes 'in/rupeshvastralaya/merchant/MerchantActivity.class'
  Invoke-Checked $d8 @('--release','--min-api','26','--lib',$android,'--output',$dex,$classFile)
  Push-Location -LiteralPath $dex
  try { Invoke-Checked 'jar.exe' @('uf',$unsigned,'classes.dex') }
  finally { Pop-Location }
  Invoke-Checked $zipalign @('-f','-p','4',$unsigned,$aligned)

  $keystore = Join-Path $signing 'rupesh-merchant.p12'
  $passwordFile = Join-Path $signing 'signing-password.txt'
  if (!(Test-Path -LiteralPath $passwordFile)) {
    if (Test-Path -LiteralPath $keystore) { throw 'The existing signing key requires its password file.' }
    $random = [byte[]]::new(32)
    [Security.Cryptography.RandomNumberGenerator]::Fill($random)
    [IO.File]::WriteAllText($passwordFile,[Convert]::ToBase64String($random))
  }
  $env:RV_MERCHANT_SIGNING_PASSWORD = [IO.File]::ReadAllText($passwordFile).Trim()
  if (!(Test-Path -LiteralPath $keystore)) {
    Invoke-Checked 'keytool.exe' @('-genkeypair','-storetype','PKCS12','-keystore',$keystore,'-alias','rupesh-merchant',
      '-storepass:env','RV_MERCHANT_SIGNING_PASSWORD','-dname','CN=Rupesh Merchant','-keyalg','RSA','-keysize','3072','-validity','10000')
  }
  Invoke-Checked $apksigner @('sign','--ks',$keystore,'--ks-key-alias','rupesh-merchant','--ks-pass',
    'env:RV_MERCHANT_SIGNING_PASSWORD','--out',$output,$aligned)
  Invoke-Checked $apksigner @('verify','--verbose',$output)
  Get-FileHash -LiteralPath $output -Algorithm SHA256
}
finally {
  Remove-Item Env:RV_MERCHANT_SIGNING_PASSWORD -ErrorAction SilentlyContinue
  if (Test-Path -LiteralPath $scratch) {
    $resolvedScratch = (Resolve-Path -LiteralPath $scratch).Path
    if ($resolvedScratch -eq $scratch -and (Split-Path -Leaf $resolvedScratch) -match '^rupesh-merchant-apk-[0-9a-f]{32}$' -and
        (Split-Path -Parent $resolvedScratch).TrimEnd('\') -ieq [IO.Path]::GetTempPath().TrimEnd('\')) {
      Remove-Item -LiteralPath $resolvedScratch -Recurse -Force
    }
  }
}
