Add-Type -AssemblyName System.IO.Compression.FileSystem
$src = Join-Path (Get-Location) 'dist'
$dst = Join-Path (Get-Location) 'rupesh-vastralaya-html-website.zip'
if (Test-Path $dst) { Remove-Item $dst -Force }
[System.IO.Compression.ZipFile]::CreateFromDirectory($src, $dst)
Write-Host "Success! Created zip file:" $dst "Size:" (Get-Item $dst).Length "bytes"

