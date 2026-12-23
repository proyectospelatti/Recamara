#requires -Version 5.1
# Compila y firma una versión de prueba. La clave local de build/ nunca se distribuye.
[CmdletBinding()]
param(
  [Parameter(Position=0,Mandatory=$true)][string]$Html,
  [Parameter(Position=1,Mandatory=$true)][string]$Apk,
  [string]$Sdk = "$env:LOCALAPPDATA\Android\Sdk",
  [string]$Jdk = "$env:ProgramFiles\Android\Android Studio\jbr",
  [string]$BuildTools = '36.0.0',
  [string]$Platform = 'android-34'
)
$ErrorActionPreference = 'Stop'
function Invoke-AndroidBuildTool {
  param([string]$Executable)
  & $Executable @args
  if ($LASTEXITCODE -ne 0) { throw "Error en $Executable ($LASTEXITCODE)" }
}

$source = (Resolve-Path -LiteralPath $Html).ProviderPath
$target = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Apk)
if ([IO.Path]::GetExtension($target) -ne '.apk') { throw 'La salida debe terminar en .apk' }
$tools = Join-Path $Sdk "build-tools\$BuildTools"
$api = Join-Path $Sdk "platforms\$Platform\android.jar"
$java = Join-Path $Jdk 'bin\java.exe'
$javac = Join-Path $Jdk 'bin\javac.exe'
$keytool = Join-Path $Jdk 'bin\keytool.exe'
$jar = Join-Path $Jdk 'bin\jar.exe'
$aapt = Join-Path $tools 'aapt2.exe'
$d8 = Join-Path $tools 'lib\d8.jar'
$signer = Join-Path $tools 'lib\apksigner.jar'
$align = Join-Path $tools 'zipalign.exe'
foreach ($file in $api,$java,$javac,$keytool,$jar,$aapt,$d8,$signer,$align) {
  if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "No se encontró $file" }
}
$build = Join-Path $PSScriptRoot 'build'
$stage = Join-Path $build ([Guid]::NewGuid().ToString('N'))
$store = Join-Path $build 'test.p12'
$secret = Join-Path $build 'test.pass'
foreach ($path in "$stage\classes","$stage\assets","$stage\dex",([IO.Path]::GetDirectoryName($target))) {
  [IO.Directory]::CreateDirectory($path) | Out-Null
}
Copy-Item -LiteralPath $source -Destination "$stage\assets\index.html"

Invoke-AndroidBuildTool $aapt compile --dir "$PSScriptRoot\res" -o "$stage\res.zip"
Invoke-AndroidBuildTool $aapt link -I $api --version-code 1 --version-name "0.2.local" --manifest "$PSScriptRoot\AndroidManifest.xml" -A "$stage\assets" -o "$stage\base.apk" "$stage\res.zip"
Invoke-AndroidBuildTool $javac -encoding UTF-8 '-Xlint:-options' -source 8 -target 8 -bootclasspath $api -d "$stage\classes" "$PSScriptRoot\src\GameActivity.java" "$PSScriptRoot\src\Red.java"
Invoke-AndroidBuildTool $jar cf "$stage\classes.jar" -C "$stage\classes" .
Invoke-AndroidBuildTool $java -cp $d8 com.android.tools.r8.D8 --lib $api --min-api 24 --release --output "$stage\dex" "$stage\classes.jar"

# Insertar el DEX sin modificar resources.arsc ni el manifiesto binario.
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::Open("$stage\base.apk",[IO.Compression.ZipArchiveMode]::Update)
try {
  [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,"$stage\dex\classes.dex","classes.dex",[IO.Compression.CompressionLevel]::NoCompression) | Out-Null
} finally { $zip.Dispose() }
Invoke-AndroidBuildTool $align -f 4 "$stage\base.apk" "$stage\aligned.apk"

if (-not (Test-Path -LiteralPath $store)) {
  $bytes = New-Object byte[] 24
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  [IO.File]::WriteAllText($secret,[Convert]::ToBase64String($bytes),[Text.Encoding]::ASCII)
  Invoke-AndroidBuildTool $keytool -genkeypair -storetype PKCS12 -keystore $store '-storepass:file' $secret -alias cota17test -keyalg RSA -keysize 2048 -validity 3650 -dname 'CN=Cota 17 Test,O=Valle Norte,C=AR'
}
Invoke-AndroidBuildTool $java -jar $signer sign --ks $store --ks-key-alias cota17test --ks-pass "file:$secret" --v4-signing-enabled false --out "$stage\signed.apk" "$stage\aligned.apk"
Invoke-AndroidBuildTool $java -jar $signer verify --verbose "$stage\signed.apk"
Invoke-AndroidBuildTool $align -c 4 "$stage\signed.apk"
Invoke-AndroidBuildTool $aapt dump badging "$stage\signed.apk"

# Verificación del activo y del DEX. Sólo se copia el APK pasado por todas las pruebas.
$check = [IO.Compression.ZipFile]::OpenRead("$stage\signed.apk")
try {
  if (-not $check.GetEntry('classes.dex') -or -not $check.GetEntry('AndroidManifest.xml')) {
    throw 'El APK no contiene las clases o el manifiesto.'
  }
  [IO.Compression.ZipFileExtensions]::ExtractToFile($check.GetEntry('assets/index.html'),"$stage\verify.html")
  if ((Get-FileHash -LiteralPath "$stage\verify.html").Hash -ne (Get-FileHash -LiteralPath $source).Hash) {
    throw 'El HTML del APK difiere de la entrada.'
  }
} finally { $check.Dispose() }
Copy-Item -LiteralPath "$stage\signed.apk" -Destination $target -Force
Get-FileHash -LiteralPath $target -Algorithm SHA256


