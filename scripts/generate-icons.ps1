Add-Type -AssemblyName System.Drawing

$sizes = @(16, 32, 48, 128)
$outputDirectory = Join-Path $PSScriptRoot '..\public\icons'
[System.IO.Directory]::CreateDirectory($outputDirectory) | Out-Null

foreach ($size in $sizes) {
  $bitmap = New-Object System.Drawing.Bitmap($size, $size)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.Clear([System.Drawing.Color]::Transparent)

  $rect = New-Object System.Drawing.RectangleF(0, 0, $size, $size)
  $gradient = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $rect,
    [System.Drawing.Color]::FromArgb(255, 255, 50, 92),
    [System.Drawing.Color]::FromArgb(255, 255, 92, 66),
    45
  )

  $radius = $size * 0.25
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $diameter = $radius * 2
  $path.AddArc(0, 0, $diameter, $diameter, 180, 90)
  $path.AddArc($size - $diameter, 0, $diameter, $diameter, 270, 90)
  $path.AddArc($size - $diameter, $size - $diameter, $diameter, $diameter, 0, 90)
  $path.AddArc(0, $size - $diameter, $diameter, $diameter, 90, 90)
  $path.CloseFigure()
  $graphics.FillPath($gradient, $path)

  $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
  $play = New-Object System.Drawing.Drawing2D.GraphicsPath
  $play.AddPolygon([System.Drawing.PointF[]]@(
    [System.Drawing.PointF]::new($size * 0.37, $size * 0.28),
    [System.Drawing.PointF]::new($size * 0.75, $size * 0.50),
    [System.Drawing.PointF]::new($size * 0.37, $size * 0.72)
  ))
  $graphics.FillPath($whiteBrush, $play)

  $filePath = Join-Path $outputDirectory "icon-$size.png"
  $bitmap.Save($filePath, [System.Drawing.Imaging.ImageFormat]::Png)

  $play.Dispose()
  $whiteBrush.Dispose()
  $path.Dispose()
  $gradient.Dispose()
  $graphics.Dispose()
  $bitmap.Dispose()
}

Write-Output 'Generated extension icons.'
