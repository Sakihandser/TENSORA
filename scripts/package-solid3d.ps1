param(
    [string]$BrowserSource = '',
    [string]$OutputRoot = '',
    [string]$LauncherSource = '',
    [string]$Version = '',
    [switch]$StageOnly,
    [ValidateSet('Optimal','Fastest')][string]$CompressionLevel = 'Optimal'
)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$outputDefault = Join-Path $root 'output'
if (-not $BrowserSource) { $BrowserSource = Join-Path $root 'browser/chrome-win64' }
if (-not $OutputRoot) { $OutputRoot = $outputDefault }
if (-not $LauncherSource) { $LauncherSource = Join-Path $root 'TENSORA.exe' }
$browser = [IO.Path]::GetFullPath($BrowserSource)
if (-not (Test-Path -LiteralPath (Join-Path $browser 'chrome.exe'))) { throw 'Missing portable Chromium runtime.' }
if (-not (Test-Path -LiteralPath $LauncherSource)) { throw 'Build windows-launcher first.' }
$output = [IO.Path]::GetFullPath($OutputRoot)
New-Item -ItemType Directory -Force -Path $output | Out-Null
if ($Version -and $Version -notmatch '^v\d+\.\d+\.\d+$') { throw 'Use a version such as v1.2.1.' }
$name = if ($Version) { "TENSORA-$Version-windows-x64" } else { 'TENSORA-3D-portable-' + (Get-Date -Format 'yyyyMMdd-HHmmss') }
$dest = Join-Path $output $name
$zip = Join-Path $output ($name + '.zip')
if ((Test-Path -LiteralPath $dest) -or (Test-Path -LiteralPath $zip)) { throw "Release output already exists: $name" }
New-Item -ItemType Directory -Path $dest | Out-Null
function Copy-Tree([string]$source, [string]$relative) {
    $target = Join-Path $dest $relative
    New-Item -ItemType Directory -Force -Path (Split-Path $target -Parent) | Out-Null
    $from = Join-Path $root $source
    if (Test-Path -LiteralPath $from -PathType Container) {
        # Copy the many small runtime files in parallel and leave interpreter caches behind.
        & robocopy.exe $from $target /E /MT:8 /XJ /R:2 /W:1 /NFL /NDL /NJH /NJS /NP /XD __pycache__ conda-meta /XF *.pyc *.pdb
        if ($LASTEXITCODE -ge 8) { throw "Failed to copy $source (robocopy $LASTEXITCODE)" }
        $global:LASTEXITCODE = 0
    } else {
        Copy-Item -LiteralPath $from -Destination $target -Force
    }
}
Get-ChildItem -LiteralPath $root -File -Filter '*.js' | ForEach-Object { Copy-Tree $_.Name $_.Name }
foreach ($file in @('index.html','styles.css','README.md','LICENSE','CHANGELOG.md','start.bat')) { Copy-Tree $file $file }
foreach ($dir in @('assets','materials','explosives','gases','fluids','thermals','dynamics','studies','src','docs','examples','cad')) { Copy-Tree $dir $dir }
Copy-Tree 'calculation-data/README.md' 'calculation-data/README.md'
foreach ($script in @('phast-bridge.py','setup-fracture.ps1','aster-mazars.comm','aster-buckling.comm','build-mfem-fsi.ps1','build-mfem-thermo.ps1','build-mfem-prestress.ps1')) { Copy-Tree "scripts/$script" "scripts/$script" }
Copy-Tree 'TensoraCore/x64/Release' 'TensoraCore/x64/Release'
Copy-Tree 'TensoraCore/MfemFsi' 'TensoraCore/MfemFsi'
Copy-Tree 'TensoraCore/MfemPrestress' 'TensoraCore/MfemPrestress'
Copy-Tree 'TensoraCore/MfemThermo' 'TensoraCore/MfemThermo'
Copy-Tree 'third_party/calculix' 'third_party/calculix'
Copy-Tree 'third_party/phast' 'third_party/phast'
Copy-Tree 'third_party/code-aster' 'third_party/code-aster'
Copy-Tree 'third_party/oofem' 'third_party/oofem'
Copy-Tree 'third_party/opencourant' 'third_party/opencourant'
Copy-Tree 'third_party/mfem' 'third_party/mfem'
Copy-Tree 'third_party/su2' 'third_party/su2'
foreach ($solver in @('elmer','opengeosys','pylife','beso','ezdxf','libredwg')) { Copy-Tree "third_party/$solver" "third_party/$solver" }
Copy-Tree 'third_party/SOURCES.json' 'third_party/SOURCES.json'
Copy-Tree 'third_party/gmsh/manifest.json' 'third_party/gmsh/manifest.json'
Copy-Tree 'third_party/gmsh/gmsh-4.15.0-source.tgz' 'third_party/gmsh/gmsh-4.15.0-source.tgz'
Copy-Tree 'third_party/chromium' 'third_party/chromium'
$gmshDir = Join-Path $dest 'third_party/gmsh/gmsh-4.15.0-Windows64'
New-Item -ItemType Directory -Force -Path $gmshDir | Out-Null
Get-ChildItem -LiteralPath (Join-Path $root 'third_party/gmsh/gmsh-4.15.0-Windows64') -File | Copy-Item -Destination $gmshDir
Copy-Tree 'node-v24.21.0-win-x64/node.exe' 'node-v24.21.0-win-x64/node.exe'
Copy-Tree 'node-v24.21.0-win-x64/LICENSE' 'node-v24.21.0-win-x64/LICENSE'
Copy-Item -LiteralPath $LauncherSource -Destination (Join-Path $dest 'TENSORA.exe')
$browserDest = Join-Path $dest 'browser/chrome-win64'
New-Item -ItemType Directory -Force -Path $browserDest | Out-Null
Get-ChildItem -LiteralPath $browser -Force | Where-Object { $_.Name -notin @('setup.exe','Dictionaries') } | ForEach-Object {
    Copy-Item -LiteralPath $_.FullName -Destination $browserDest -Recurse
}
if ($StageOnly) {
    Write-Output "Portable directory: $dest"
    return
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::CreateFromDirectory($dest,$zip,[IO.Compression.CompressionLevel]$CompressionLevel,$true)
$hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath ($zip+'.sha256') -Value "$hash  $name.zip" -Encoding ascii
Write-Output "Portable directory: $dest"
Write-Output "Portable ZIP: $zip"
