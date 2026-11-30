# Crea la «llave de subida» de Mercaboot para Google Play (Windows, PowerShell).
#
# Cómo usarlo: doble clic en «crear-llave-de-subida.bat» (está junto a este archivo).
#
# Qué hace, en orden:
#   1) Busca «keytool» (viene con Java / Android Studio). Si no lo encuentra te explica cómo instalarlo.
#   2) Te pide una clave (dos veces, sin mostrarla). Esa clave la inventas tú y NO se la das a nadie.
#   3) Crea el archivo de la llave en  Documentos\Mercaboot-llave\mercaboot-llave-de-subida.jks
#   4) Copia al portapapeles el archivo convertido a texto, para que lo pegues como secreto en GitHub
#      (ANDROID_KEYSTORE_BASE64). La clave la escribes tú en el segundo secreto (ANDROID_KEYSTORE_PASSWORD).
#
# Nunca sobrescribe una llave que ya exista (si ya subiste una app a Google Play con esa llave, perderla o cambiarla da muchos problemas).
# La clave no viaja por la línea de comandos ni se guarda en ningún archivo: solo la ve el programa keytool, por una variable temporal.
# Autor: José David Pérez Miguel

# «Continue» a propósito: en Windows PowerShell 5.1, 'Stop' + 2>&1 detiene el programa por cualquier aviso que keytool escriba (aunque no sea un error).
$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

$Carpeta = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Mercaboot-llave'
$Archivo = Join-Path $Carpeta 'mercaboot-llave-de-subida.jks'
$Alias = 'mercaboot-upload'
$UrlSecretos = 'https://github.com/perezmigueljosedavid-eng/MercaBoot/settings/secrets/actions/new'

function Titulo($texto) { Write-Host ''; Write-Host $texto -ForegroundColor Cyan }
function Bien($texto) { Write-Host ('  ✓ ' + $texto) -ForegroundColor Green }
function Aviso($texto) { Write-Host ('  ! ' + $texto) -ForegroundColor Yellow }
function Terminar($codigo) {
  Write-Host ''
  Read-Host 'Presiona Enter para cerrar esta ventana' | Out-Null
  exit $codigo
}
function Fallar($texto) {
  Write-Host ''
  Write-Host ('  ✗ ' + $texto) -ForegroundColor Red
  Terminar 1
}

function LeerClaveOculta($pregunta) {
  $segura = Read-Host $pregunta -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($segura)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

# ─────────────────────────── 1) keytool ───────────────────────────
function BuscarKeytool {
  $enRuta = Get-Command keytool -ErrorAction SilentlyContinue
  if ($enRuta) { return $enRuta.Source }
  $candidatos = @()
  if ($env:JAVA_HOME) { $candidatos += (Join-Path $env:JAVA_HOME 'bin\keytool.exe') }
  foreach ($base in @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA)) {
    if (-not $base) { continue }
    $candidatos += (Join-Path $base 'Android\Android Studio\jbr\bin\keytool.exe')
    $candidatos += (Join-Path $base 'Android\Android Studio\jre\bin\keytool.exe')
    foreach ($patron in @('Java\*\bin\keytool.exe', 'Eclipse Adoptium\*\bin\keytool.exe', 'Microsoft\jdk-*\bin\keytool.exe', 'Zulu\*\bin\keytool.exe', 'Programs\Android Studio\jbr\bin\keytool.exe')) {
      $candidatos += @(Get-ChildItem -Path (Join-Path $base $patron) -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
    }
  }
  foreach ($c in $candidatos) { if ($c -and (Test-Path $c)) { return $c } }
  return $null
}

Titulo 'Llave de subida de Mercaboot para Google Play'
Write-Host '  Vamos a crear un archivo de llaves. Es como el «sello» con el que subes tu app a Google Play.'

$keytool = BuscarKeytool
if (-not $keytool) {
  Write-Host ''
  Aviso 'No encontré «keytool» (es parte de Java). Se instala una vez y ya:'
  $winget = Get-Command winget -ErrorAction SilentlyContinue
  if ($winget) {
    $r = Read-Host '  ¿Quieres que lo instale ahora con winget (Java Temurin 21, gratis)? Escribe S para sí o N para no'
    if ($r -match '^[sS]') {
      & winget install -e --id EclipseAdoptium.Temurin.21.JDK --accept-package-agreements --accept-source-agreements
      Write-Host ''
      Aviso 'Cierra esta ventana y vuelve a abrir «crear-llave-de-subida.bat» para que Windows reconozca Java.'
      Terminar 0
    }
  }
  Write-Host '  Instálalo desde https://adoptium.net (elige «Temurin 21», Windows, .msi) y vuelve a abrir este programa.'
  Terminar 1
}
Bien ('keytool encontrado: ' + $keytool)

# ─────────────────────────── 2) ¿ya existe una llave? ───────────────────────────
$yaExiste = Test-Path $Archivo
if ($yaExiste) {
  Titulo 'Ya tienes una llave'
  Write-Host ('  ' + $Archivo)
  Aviso 'No voy a reemplazarla. Solo voy a volver a copiar su texto para GitHub (necesito tu clave para comprobar que abre).'
}

# ─────────────────────────── 3) la clave ───────────────────────────
function ClaveValida($c) {
  if ($c.Length -lt 12) { return 'Debe tener al menos 12 caracteres.' }
  if ($c -notmatch '^[A-Za-z0-9._@#%+=-]+$') { return 'Usa solo letras (sin acentos ni ñ), números y estos signos: . _ @ # % + = -   (sin espacios).' }
  if ($c -notmatch '[A-Za-z]' -or $c -notmatch '[0-9]') { return 'Mezcla letras y números.' }
  return $null
}

Titulo 'Inventa una clave'
Write-Host '  Mínimo 12 caracteres, con letras y números (puedes usar . _ @ # % + = -, sin espacios ni acentos).'
Write-Host '  Anótala en un lugar seguro (por ejemplo, un administrador de contraseñas). No se la des a nadie, ni a Claude.'
if ($yaExiste) {
  $clave = LeerClaveOculta '  Escribe la clave de tu llave'
} else {
  while ($true) {
    $clave = LeerClaveOculta '  Escribe la clave nueva'
    $problema = ClaveValida $clave
    if ($problema) { Aviso $problema; continue }
    $otra = LeerClaveOculta '  Escríbela otra vez'
    if ($otra -ne $clave) { Aviso 'No coinciden. Inténtalo de nuevo.'; continue }
    break
  }
}

# ─────────────────────────── 4) crear (o abrir) la llave ───────────────────────────
$env:MERCABOOT_CLAVE_TEMPORAL = $clave
try {
  if (-not $yaExiste) {
    New-Item -ItemType Directory -Force -Path $Carpeta | Out-Null
    & $keytool -genkeypair -keystore $Archivo -storetype PKCS12 -storepass:env MERCABOOT_CLAVE_TEMPORAL -keypass:env MERCABOOT_CLAVE_TEMPORAL `
      -alias $Alias -keyalg RSA -keysize 2048 -validity 10000 `
      -dname 'CN=Mercaboot, O=Jose David Perez Miguel, L=Oaxaca, ST=Oaxaca, C=MX' 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $Archivo)) { Fallar 'No se pudo crear la llave. Vuelve a intentarlo.' }
    Bien ('Llave creada: ' + $Archivo)
  }
  $detalle = & $keytool -list -v -keystore $Archivo -storepass:env MERCABOOT_CLAVE_TEMPORAL -alias $Alias 2>&1
  if ($LASTEXITCODE -ne 0) { Fallar 'Esa clave no abre la llave (o la llave no tiene el alias esperado). Revisa la clave e inténtalo otra vez.' }
} finally {
  Remove-Item Env:\MERCABOOT_CLAVE_TEMPORAL -ErrorAction SilentlyContinue
  $clave = $null
}

Titulo 'Datos de tu llave (no son secretos)'
$detalle | Select-String -Pattern 'Alias name|Valid from|until|SHA256:' | ForEach-Object { Write-Host ('  ' + $_.Line.Trim()) }

# ─────────────────────────── 5) texto para GitHub ───────────────────────────
Titulo 'Ahora pásalo a GitHub (secreto 1 de 2)'
$bytes = [IO.File]::ReadAllBytes($Archivo)
Set-Clipboard -Value ([Convert]::ToBase64String($bytes))
Bien 'Ya copié al portapapeles el texto de tu llave.'
Write-Host '  1. Abre esta página (se abre sola ahora):'
Write-Host ('     ' + $UrlSecretos)
Write-Host '  2. En «Name» escribe exactamente:   ANDROID_KEYSTORE_BASE64'
Write-Host '  3. En «Secret» pega con Ctrl+V (es un texto larguísimo, es normal) y toca «Add secret».'
try { Start-Process $UrlSecretos } catch { Aviso 'No pude abrir el navegador solo; copia la dirección de arriba.' }
Write-Host ''
Read-Host '  Cuando lo hayas guardado, presiona Enter para seguir' | Out-Null

Titulo 'Secreto 2 de 2'
Set-Clipboard -Value ' '
Write-Host '  Crea otro secreto en la misma página:'
Write-Host '  1. En «Name» escribe exactamente:   ANDROID_KEYSTORE_PASSWORD'
Write-Host '  2. En «Secret» escribe TU CLAVE (la que inventaste hace un momento) y toca «Add secret».'
Write-Host ''
Read-Host '  Cuando lo hayas guardado, presiona Enter para seguir' | Out-Null

# ─────────────────────────── 6) respaldo ───────────────────────────
Titulo 'Último paso: respaldo'
Write-Host ('  Copia este archivo a una memoria USB o a tu Google Drive personal (y guarda aparte tu clave):')
Write-Host ('  ' + $Archivo)
Write-Host '  No lo subas a GitHub ni lo mandes por chat. Si algún día lo pierdes, Google puede reponerte la llave de subida (tarda unos días).'
Start-Process explorer.exe -ArgumentList ('/select,"' + $Archivo + '"') -ErrorAction SilentlyContinue
Write-Host ''
Bien 'Listo. Avísale a Claude que ya guardaste los dos secretos y arma el AAB firmado.'
Terminar 0
