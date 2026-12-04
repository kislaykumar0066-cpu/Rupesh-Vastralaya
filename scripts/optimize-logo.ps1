Add-Type -AssemblyName System.Drawing
$orig = [System.Drawing.Image]::FromFile((Join-Path (Get-Location) 'public\logo.png'))
$newImg = New-Object System.Drawing.Bitmap 384, 384
$graph = [System.Drawing.Graphics]::FromImage($newImg)
$graph.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$graph.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$graph.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$graph.DrawImage($orig, 0, 0, 384, 384)
$orig.Dispose()
$newImg.Save((Join-Path (Get-Location) 'public\logo-optimized.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$newImg.Dispose()
Write-Host "Optimized logo size:" (Get-Item 'public\logo-optimized.png').Length "bytes"

