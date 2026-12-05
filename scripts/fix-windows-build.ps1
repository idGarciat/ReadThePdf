# Prepares the Windows toolchain for the native Android build.
#
# react-native-gesture-handler generates CMake object paths longer than 260
# characters. The ninja bundled with the default Android SDK CMake (3.22.1)
# rejects them, so we install CMake 3.31.4 and swap its ninja for 1.12.1
# (the first release that supports long paths on Windows).
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File scripts/fix-windows-build.ps1
#
# Run it again after `npx expo prebuild` or after updating the Android SDK.

param(
  [string]$SdkRoot = "",
  [string]$CmakeVersion = "3.31.4",
  [string]$NinjaVersion = "1.12.1"
)

$ErrorActionPreference = "Stop"

if (-not $SdkRoot) {
  if ($env:ANDROID_HOME) {
    $SdkRoot = $env:ANDROID_HOME
  } elseif ($env:ANDROID_SDK_ROOT) {
    $SdkRoot = $env:ANDROID_SDK_ROOT
  } else {
    $SdkRoot = Join-Path $env:LOCALAPPDATA "Android\Sdk"
  }
}

if (-not (Test-Path $SdkRoot)) {
  throw "Android SDK not found at '$SdkRoot'. Pass -SdkRoot or set ANDROID_HOME."
}

$cmakeDir = Join-Path $SdkRoot "cmake\$CmakeVersion"

if (-not (Test-Path (Join-Path $cmakeDir "bin\ninja.exe"))) {
  Write-Host "CMake $CmakeVersion is not installed in '$SdkRoot'."
  Write-Host "Install it with:"
  Write-Host "  sdkmanager `"cmake;$CmakeVersion`""
  throw "Missing $cmakeDir"
}

$ninjaExe = Join-Path $cmakeDir "bin\ninja.exe"
$current = (& $ninjaExe --version).Trim()

if ($current -eq $NinjaVersion) {
  Write-Host "ninja $NinjaVersion already in place at $ninjaExe"
  exit 0
}

Write-Host "Replacing ninja $current with $NinjaVersion in $cmakeDir\bin"

$backup = Join-Path $cmakeDir "bin\ninja-$current.exe"
if (-not (Test-Path $backup)) {
  Copy-Item $ninjaExe $backup
}

$workDir = Join-Path $env:TEMP "readthepdf-ninja-$NinjaVersion"
New-Item -ItemType Directory -Force -Path $workDir | Out-Null
$zipPath = Join-Path $workDir "ninja-win.zip"
$url = "https://github.com/ninja-build/ninja/releases/download/v$NinjaVersion/ninja-win.zip"

Invoke-WebRequest -Uri $url -OutFile $zipPath
Expand-Archive -Path $zipPath -DestinationPath $workDir -Force
Copy-Item (Join-Path $workDir "ninja.exe") $ninjaExe -Force

$check = (& $ninjaExe --version).Trim()
if ($check -ne $NinjaVersion) {
  throw "ninja replacement failed: expected $NinjaVersion, got '$check'"
}

Write-Host "ninja is now $check"
Write-Host ""
Write-Host "Build with JDK 21, for example:"
Write-Host '  $env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"'
Write-Host "  cd android"
Write-Host "  .\gradlew.bat :app:assembleRelease -PreactNativeArchitectures=x86_64 --no-daemon"
