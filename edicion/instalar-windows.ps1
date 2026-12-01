# instalar-windows.ps1 - instala (o pone al dia) la app de edicion de video de 6 Grados en Windows.
#
#   irm https://raw.githubusercontent.com/6grados-es/6g-skills/main/edicion/instalar-windows.ps1 | iex
#   powershell -ExecutionPolicy Bypass -File instalar-windows.ps1 [-Destino <carpeta>] [-SinAbrir]
#   (tambien: $env:EDICION_DESTINO = "<carpeta>" antes de lanzarlo; por defecto, 6g-edicion en tu carpeta de usuario)
#   $env:EDICION_PRUEBA = 1 deja lanzarlo fuera de Windows (solo para probarlo con PowerShell en Mac o Linux).
#
# Pone con winget lo que necesita la app (Node.js, ffmpeg y GitHub CLI), whisper (para transcribir) y su modelo, baja la app
# con tu cuenta de GitHub (es privada: 6 Grados te tiene que haber dado acceso) y la abre en el navegador.
# Al poner al dia cambia solo la app: tus videos (datos), tu cerebro (cerebro) y lo que hayas anadido a la biblioteca no se tocan.
# En Windows la app hace corte y edicion. Lo que necesita el entorno de vision (texto detras de la persona, juez de la cara)
# y los formatos de Pablo son, por ahora, solo de Mac: la app lo dice y sigue sin ello.
param([string]$Destino = $env:EDICION_DESTINO, [switch]$SinAbrir)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch {}

$Repo = '6grados-es/6g-edicion'
$Puerto = if ($env:EDICION_PUERTO) { $env:EDICION_PUERTO } else { '4710' }
function Ok($m)    { Write-Host "  [ok] $m" -ForegroundColor Green }
function Mal($m)   { Write-Host "  [x]  $m" -ForegroundColor Red }
function Aviso($m) { Write-Host "  [!]  $m" -ForegroundColor Yellow }
function Hay($c)   { [bool](Get-Command $c -ErrorAction SilentlyContinue) }

# Tras instalar con winget, el PATH nuevo no llega a esta ventana: se vuelve a leer del registro.
function Refrescar-Path {
  $m = [Environment]::GetEnvironmentVariable('Path', 'Machine'); $u = [Environment]::GetEnvironmentVariable('Path', 'User')
  $env:Path = (@($m, $u) | Where-Object { $_ }) -join ';'
}

# Instala con winget si la orden no esta.
function Poner($orden, $id, $nombre) {
  if (Hay $orden) { Ok $nombre; return $true }
  if (-not (Hay 'winget')) { Mal "Falta $nombre y no hay winget. Instala 'Instalador de aplicacion' desde la Microsoft Store y repite."; return $false }
  Write-Host "  ... instalando $nombre (puede tardar unos minutos)"
  & winget install --id $id -e --silent --accept-package-agreements --accept-source-agreements | Out-Null
  Refrescar-Path
  if (Hay $orden) { Ok $nombre; return $true }
  Mal "No he podido instalar $nombre. Cierra esta ventana, abre otra de PowerShell y repite (a veces el PATH tarda)."; return $false
}

# Baja un archivo de la API de GitHub con tu sesion de gh (la clave no se escribe en ningun sitio).
function Bajar-De-GitHub($ruta, $salida) {
  $token = (& gh auth token 2>$null | Out-String).Trim()
  if (-not $token) { throw 'sin sesion de gh' }
  Invoke-WebRequest -Uri "https://api.github.com/$ruta" -Headers @{ Authorization = "Bearer $token"; 'User-Agent' = '6g-edicion-instalador' } -OutFile $salida -UseBasicParsing
}

# Baja una rama del repo como zip y devuelve la carpeta descomprimida.
function Bajar-Rama($rama, $tmp) {
  $zip = Join-Path $tmp "$rama.zip"; $dir = Join-Path $tmp $rama
  Bajar-De-GitHub "repos/$Repo/zipball/$rama" $zip
  Expand-Archive -LiteralPath $zip -DestinationPath $dir -Force
  return (Get-ChildItem -LiteralPath $dir -Directory | Select-Object -First 1).FullName
}

# Copia solo lo que no exista ya (para la biblioteca: lo tuyo no se pisa).
function Copiar-Sin-Pisar($desde, $hasta) {
  Get-ChildItem -LiteralPath $desde -Recurse -Force -File | ForEach-Object {
    $rel = $_.FullName.Substring($desde.Length).TrimStart('\', '/')
    $dest = Join-Path $hasta $rel
    if (-not (Test-Path -LiteralPath $dest)) {
      New-Item -ItemType Directory -Path (Split-Path $dest -Parent) -Force | Out-Null
      Copy-Item -LiteralPath $_.FullName -Destination $dest
    }
  }
}

function Instalar-Edicion {
  Write-Host '==> App de edicion de 6 Grados - instalador de Windows'
  $esWindows = ($env:OS -eq 'Windows_NT') -or ($PSVersionTable.PSVersion.Major -ge 6 -and $IsWindows)
  if (-not $esWindows -and -not $env:EDICION_PRUEBA) {
    Mal 'Este instalador es para Windows. En Mac abre Terminal y pega:'
    Write-Host '      curl -fsSL https://raw.githubusercontent.com/6grados-es/6g-skills/main/edicion/instalar-mac.sh | bash'
    return 1
  }
  if (-not $Destino) { $Destino = Join-Path $env:USERPROFILE '6g-edicion' }

  # 1. Lo que necesita la app.
  if (-not (Poner 'node' 'OpenJS.NodeJS.LTS' 'Node.js')) { return 1 }
  if (-not (Poner 'ffmpeg' 'Gyan.FFmpeg' 'ffmpeg')) { return 1 }
  if (-not (Poner 'gh' 'GitHub.cli' 'GitHub CLI (gh)')) { return 1 }

  # 2. GitHub: la app es privada y se baja con tu cuenta.
  & gh auth status *> $null
  if ($LASTEXITCODE -ne 0) {
    Mal 'Falta entrar en GitHub con tu cuenta. En esta ventana escribe:  gh auth login'
    Write-Host '      (elige GitHub.com, HTTPS y "Login with a web browser"; el codigo y la contrasena los pones tu). Luego repite este instalador.'
    return 1
  }
  $usuario = (& gh api user --jq .login 2>$null | Out-String).Trim()
  & gh api "repos/$Repo" --jq .name *> $null
  if ($LASTEXITCODE -ne 0) {
    Mal "Tu cuenta de GitHub ($usuario) todavia no tiene acceso a la app."
    Write-Host "      Pide a 6 Grados (hola@6grados.es) que te den acceso con tu usuario '$usuario', acepta la invitacion que te llega por correo y repite."
    return 1
  }
  Ok "GitHub ($usuario) con acceso a la app"

  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('6g-edicion-' + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  try {
    # 3. La app, copiada encima; datos, cerebro y biblioteca no vienen en ella y no se tocan.
    Write-Host '  Bajando la app...'
    try { $app = Bajar-Rama 'main' $tmp } catch { Mal 'No he podido bajar la app. Mira si tienes internet y repite.'; return 1 }
    if (-not (Test-Path -LiteralPath (Join-Path $app 'servidor.mjs'))) { Mal 'La descarga no trae la app. Avisa a 6 Grados (hola@6grados.es).'; return 1 }
    $actualiza = Test-Path -LiteralPath $Destino
    New-Item -ItemType Directory -Path $Destino -Force | Out-Null
    Get-ChildItem -LiteralPath $app -Force | Where-Object { $_.Name -notin 'datos', 'cerebro', 'biblioteca' } |
      Copy-Item -Destination $Destino -Recurse -Force
    if ($actualiza) { Ok "app puesta al dia en $Destino (tus videos y tu cerebro, intactos)" } else { Ok "app en $Destino" }

    # 4. Cerebro (solo la primera vez: luego es tuyo) y biblioteca (solo lo nuevo).
    $cerebro = Join-Path $Destino 'cerebro'
    if (Test-Path -LiteralPath $cerebro) { Ok 'cerebro (el tuyo, no se toca)' }
    else { try { Copy-Item -LiteralPath (Bajar-Rama 'cerebro' $tmp) -Destination $cerebro -Recurse; Ok 'cerebro' } catch { Aviso 'no he podido bajar el cerebro; repite el instalador mas tarde' } }
    try { Copiar-Sin-Pisar (Bajar-Rama 'biblioteca' $tmp) (Join-Path $Destino 'biblioteca'); Ok 'biblioteca' } catch { Aviso 'no he podido bajar la biblioteca; repite el instalador mas tarde' }

    # 5. whisper (transcribir): el binario oficial de whisper.cpp para Windows, en tu carpeta de programas.
    if ((Hay 'whisper-cli') -or (Hay 'whisper-cpp')) { Ok 'whisper' }
    else {
      Write-Host '  ... instalando whisper (para transcribir)'
      $rels = Invoke-RestMethod -Uri 'https://api.github.com/repos/ggml-org/whisper.cpp/releases?per_page=10' -Headers @{ 'User-Agent' = '6g-edicion-instalador' }
      $asset = $rels | ForEach-Object { $_.assets } | Where-Object { $_.name -eq 'whisper-bin-x64.zip' } | Select-Object -First 1
      if (-not $asset) { Mal 'No encuentro whisper para Windows. Avisa a 6 Grados (hola@6grados.es).'; return 1 }
      $zw = Join-Path $tmp 'whisper.zip'; $dw = Join-Path $env:LOCALAPPDATA '6g-edicion\whisper'
      Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $zw -UseBasicParsing
      if (Test-Path -LiteralPath $dw) { Remove-Item -LiteralPath $dw -Recurse -Force }
      Expand-Archive -LiteralPath $zw -DestinationPath $dw -Force
      $exe = Get-ChildItem -LiteralPath $dw -Recurse -Filter 'whisper-cli.exe' | Select-Object -First 1
      if (-not $exe) { Mal 'El zip de whisper no trae whisper-cli.exe. Avisa a 6 Grados (hola@6grados.es).'; return 1 }
      $u = [Environment]::GetEnvironmentVariable('Path', 'User')
      if (-not $u -or ($u -split ';') -notcontains $exe.DirectoryName) { [Environment]::SetEnvironmentVariable('Path', ((@($u, $exe.DirectoryName) | Where-Object { $_ }) -join ';'), 'User') }
      Refrescar-Path
      Ok 'whisper'
    }

    # 6. El modelo para transcribir (~470 MB), una sola vez.
    $modelo = if ($env:EDICION_MODELO) { $env:EDICION_MODELO } else { 'small' }
    $cache = Join-Path $env:USERPROFILE '.cache\6g-edicion'; New-Item -ItemType Directory -Path $cache -Force | Out-Null
    $bin = Join-Path $cache "ggml-$modelo.bin"
    if (-not ((Test-Path -LiteralPath $bin) -and ((Get-Item -LiteralPath $bin).Length -gt 10MB))) {
      Write-Host "  ... bajando el modelo de transcripcion ($modelo, solo esta vez)"
      Invoke-WebRequest -Uri "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-$modelo.bin" -OutFile "$bin.tmp" -UseBasicParsing
      Move-Item -LiteralPath "$bin.tmp" -Destination $bin -Force
    }
    Ok 'modelo de transcripcion'
  } finally {
    Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }

  # 7. Chrome o Edge (la app los usa sin ventana para dibujar las capas; Edge viene con Windows).
  $navs = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
            "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe")
  if ($navs | Where-Object { $_ -and (Test-Path -LiteralPath $_) }) { Ok 'Chrome o Edge' } else { Aviso 'No encuentro Chrome ni Edge: sin ellos no se dibujan las capas. Instala Chrome.' }

  # 8. Comprobar y abrir.
  New-Item -ItemType Directory -Path (Join-Path $Destino 'datos\videos') -Force | Out-Null
  Push-Location $Destino
  try { & node --check servidor.mjs; if ($LASTEXITCODE -ne 0) { Mal 'La app no arranca. Avisa a 6 Grados (hola@6grados.es).'; return 1 } } finally { Pop-Location }
  Ok 'app lista'
  if (-not $SinAbrir) {
    Start-Process -FilePath 'node' -ArgumentList 'servidor.mjs' -WorkingDirectory $Destino -WindowStyle Minimized
    Start-Sleep -Seconds 2
    Start-Process "http://localhost:$Puerto"
  }

  Write-Host ''
  Write-Host 'Siguientes pasos:'
  Write-Host "  1. En la app de Claude, pestana Code, abre la carpeta $Destino como carpeta de trabajo."
  Write-Host '  2. Pidele: "Lee CLAUDE.md y dime como empiezo un video".'
  Write-Host "  3. La proxima vez, la app se abre con doble clic en 'Abrir edicion.bat', dentro de esa carpeta."
  return 0
}

$codigo = Instalar-Edicion
if ($MyInvocation.MyCommand.Path) { exit $codigo }
