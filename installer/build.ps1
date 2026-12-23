# Run after git lfs pull. Supply the full ISCC.exe path if Inno Setup 7 is installed elsewhere.
param(
    [string]$Compiler = (Join-Path $PSScriptRoot '..\.tools\is-7.1.1\ISCC.exe'),
    [string]$OutputRoot = (Join-Path $PSScriptRoot '..\output\release-v1.3.0')
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..").Path
$compiler = (Resolve-Path -LiteralPath $Compiler).Path
$csc = (Resolve-Path "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe").Path
$version = '1.3.0'
$base = "TENSORA-v$version"
if ((Get-Item "$root\TENSORA.exe").VersionInfo.FileVersion -ne "$version.0") {
    throw 'Build the matching launcher with windows-launcher\build.ps1 first.'
}
$out = (New-Item -ItemType Directory -Path $OutputRoot).FullName
$setup = "$out\$base-Setup-x64.exe"
$uninstall = "$out\$base-Uninstall-x64.exe"
& $csc /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /reference:System.Windows.Forms.dll "/win32icon:$root\assets\app.ico" "/out:$uninstall" "$PSScriptRoot\Uninstall.cs"
if ($LASTEXITCODE -ne 0) { throw 'Uninstall utility compilation failed.' }
& "$root\scripts\package-solid3d.ps1" -StageOnly -Version "v$version" -OutputRoot "$out\stage"
$staging = "$out\stage\$base-windows-x64"
& $compiler -Q "--define=Payload=$staging" "--output-dir=$out" "$PSScriptRoot\Tensora.iss"
if ($LASTEXITCODE -ne 0) { throw 'Setup compilation failed.' }
$notes = "$out\$base-Release-Notes.md"
Copy-Item "$root\docs\releases\v$version.md" $notes
$checksums = foreach ($file in @($setup, $uninstall, $notes)) {
    $hash = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()
    "$hash  $([IO.Path]::GetFileName($file))"
}
Set-Content -LiteralPath "$out\SHA256SUMS.txt" -Value $checksums -Encoding ASCII
Write-Output $checksums
