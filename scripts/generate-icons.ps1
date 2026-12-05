Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$images = Join-Path $root 'assets\images'
New-Item -ItemType Directory -Force -Path $images | Out-Null

function New-RoundedPath {
    param([float]$X, [float]$Y, [float]$W, [float]$H, [float]$R)

    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $diameter = [Math]::Min($R * 2, [Math]::Min($W, $H))
    $path.AddArc($X, $Y, $diameter, $diameter, 180, 90)
    $path.AddArc($X + $W - $diameter, $Y, $diameter, $diameter, 270, 90)
    $path.AddArc($X + $W - $diameter, $Y + $H - $diameter, $diameter, $diameter, 0, 90)
    $path.AddArc($X, $Y + $H - $diameter, $diameter, $diameter, 90, 90)
    $path.CloseFigure()
    return $path
}

function Draw-PageGlyph {
    param(
        [System.Drawing.Graphics]$Graphics,
        [float]$X,
        [float]$Y,
        [float]$W,
        [float]$H
    )

    $radius = $W * 0.075
    $fold = $W * 0.26

    $shadowPath = New-RoundedPath ($X + $W * 0.035) ($Y + $H * 0.04) $W $H $radius
    $shadowBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(62, 0, 0, 0))
    $Graphics.FillPath($shadowBrush, $shadowPath)
    $shadowBrush.Dispose()
    $shadowPath.Dispose()

    $pagePath = New-RoundedPath $X $Y $W $H $radius
    $pageBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#F2EFE6'))
    $Graphics.FillPath($pageBrush, $pagePath)
    $pageBrush.Dispose()

    $foldPoints = @(
        (New-Object System.Drawing.PointF(($X + $W - $fold), $Y)),
        (New-Object System.Drawing.PointF(($X + $W), ($Y + $fold))),
        (New-Object System.Drawing.PointF(($X + $W - $fold), ($Y + $fold)))
    )
    $foldBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#D9D4C7'))
    $Graphics.FillPolygon($foldBrush, $foldPoints)
    $foldBrush.Dispose()

    $ink = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(165, 32, 38, 34))
    $lineX = $X + $W * 0.18
    $lineHeight = $H * 0.026
    $lineGap = $H * 0.062
    $lineY = $Y + $H * 0.35

    foreach ($factor in @(0.44, 0.38, 0.29)) {
        $linePath = New-RoundedPath $lineX $lineY ($W * $factor) $lineHeight ($lineHeight / 2)
        $Graphics.FillPath($ink, $linePath)
        $linePath.Dispose()
        $lineY += $lineGap
    }
    $ink.Dispose()

    $accentBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#2D5A4B'))
    $accentPath = New-RoundedPath $lineX ($lineY + $H * 0.012) ($W * 0.30) $lineHeight ($lineHeight / 2)
    $Graphics.FillPath($accentBrush, $accentPath)
    $accentBrush.Dispose()
    $accentPath.Dispose()

    $font = New-Object System.Drawing.Font('Segoe UI', ($W * 0.19), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
    $textBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#232A26'))
    $format = New-Object System.Drawing.StringFormat
    $format.Alignment = [System.Drawing.StringAlignment]::Center
    $textRect = New-Object System.Drawing.RectangleF($X, ($Y + $H * 0.66), $W, ($H * 0.2))
    $Graphics.DrawString('PDF', $font, $textBrush, $textRect, $format)
    $font.Dispose()
    $textBrush.Dispose()
    $format.Dispose()
    $pagePath.Dispose()
}

function New-Canvas {
    param([int]$Size, [bool]$WithBackground)

    $bitmap = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $graphics.Clear([System.Drawing.Color]::Transparent)

    if ($WithBackground) {
        $rect = New-Object System.Drawing.Rectangle(0, 0, $Size, $Size)
        $background = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#101412'))
        $graphics.FillRectangle($background, $rect)
        $background.Dispose()
    }

    return @($bitmap, $graphics)
}

function Save-Canvas {
    param($Bitmap, [string]$FileName)

    $path = Join-Path $images $FileName
    $Bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $Bitmap.Dispose()
    Write-Host "Wrote $path"
}

# Full launcher icon
$canvas = New-Canvas -Size 1024 -WithBackground $true
Draw-PageGlyph -Graphics $canvas[1] -X 242 -Y 152 -W 540 -H 720
$canvas[1].Dispose()
Save-Canvas -Bitmap $canvas[0] -FileName 'icon.png'

# Android adaptive icon foreground (transparent, inside the safe zone)
$foreground = New-Canvas -Size 1024 -WithBackground $false
Draw-PageGlyph -Graphics $foreground[1] -X 267 -Y 187 -W 490 -H 650
$foreground[1].Dispose()
Save-Canvas -Bitmap $foreground[0] -FileName 'android-icon-foreground.png'

# Splash screen mark
$splash = New-Canvas -Size 1024 -WithBackground $false
Draw-PageGlyph -Graphics $splash[1] -X 242 -Y 152 -W 540 -H 720
$splash[1].Dispose()
Save-Canvas -Bitmap $splash[0] -FileName 'splash-icon.png'

# Monochrome icon: page silhouette with erased details
$mono = New-Canvas -Size 1024 -WithBackground $false
$monoGraphics = $mono[1]
$monoRadius = 490 * 0.075
$monoFold = 490 * 0.26
$monoPath = New-RoundedPath 267 187 490 650 $monoRadius
$monoBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
$monoGraphics.FillPath($monoBrush, $monoPath)
$monoBrush.Dispose()

$monoGraphics.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
$clearBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(0, 255, 255, 255))
$monoFoldPoints = @(
    (New-Object System.Drawing.PointF((267 + 490 - $monoFold), 187)),
    (New-Object System.Drawing.PointF((267 + 490), (187 + $monoFold))),
    (New-Object System.Drawing.PointF((267 + 490 - $monoFold), (187 + $monoFold)))
)
$monoGraphics.FillPolygon($clearBrush, $monoFoldPoints)

$monoLineY = 187 + 650 * 0.35
$monoLineH = 650 * 0.026
foreach ($factor in @(0.44, 0.38, 0.29)) {
    $monoLine = New-RoundedPath (267 + 490 * 0.18) $monoLineY (490 * $factor) $monoLineH ($monoLineH / 2)
    $monoGraphics.FillPath($clearBrush, $monoLine)
    $monoLine.Dispose()
    $monoLineY += 650 * 0.062
}
$monoAccent = New-RoundedPath (267 + 490 * 0.18) ($monoLineY + 650 * 0.012) (490 * 0.30) $monoLineH ($monoLineH / 2)
$monoGraphics.FillPath($clearBrush, $monoAccent)
$monoAccent.Dispose()
$clearBrush.Dispose()
$monoGraphics.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceOver
$monoPath.Dispose()
$monoGraphics.Dispose()
Save-Canvas -Bitmap $mono[0] -FileName 'android-icon-monochrome.png'

# Favicon downscaled from the launcher icon
$iconPath = Join-Path $images 'icon.png'
$iconImage = [System.Drawing.Image]::FromFile($iconPath)
$favicon = New-Object System.Drawing.Bitmap(64, 64, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$faviconGraphics = [System.Drawing.Graphics]::FromImage($favicon)
$faviconGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$faviconGraphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$faviconGraphics.Clear([System.Drawing.Color]::Transparent)
$faviconGraphics.DrawImage($iconImage, 0, 0, 64, 64)
$faviconGraphics.Dispose()
$iconImage.Dispose()
$favicon.Save((Join-Path $images 'favicon.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$favicon.Dispose()
Write-Host "Wrote $(Join-Path $images 'favicon.png')"

Remove-Item -Force (Join-Path $images 'android-icon-background.png') -ErrorAction SilentlyContinue
