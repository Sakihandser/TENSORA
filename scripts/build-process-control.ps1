# Build the pause/continue helper used by run-control.js.
# Output: TensoraCore/x64/Release/tensora_process_control.exe (static MSVC runtime).
param(
  [string]$BuildRoot = (Join-Path $env:TEMP 'tensora-build\process-control'),
  [string]$OutputDirectory = (Join-Path $PSScriptRoot '..\TensoraCore\x64\Release')
)
$ErrorActionPreference = 'Stop'
$vcvars = (Resolve-Path 'C:\Program Files\Microsoft Visual Studio\2022\*\VC\Auxiliary\Build\vcvars64.bat' | Select-Object -First 1).Path
if (-not $vcvars) { throw 'Visual Studio 2022 C++ tools were not found.' }
New-Item -ItemType Directory -Force $BuildRoot, $OutputDirectory | Out-Null
# MSVC is most reliable with ASCII paths; the project may live in a CJK folder.
$source = Join-Path $BuildRoot 'tensora_process_control.c'
Copy-Item (Join-Path $PSScriptRoot '..\TensoraCore\ProcessControl\tensora_process_control.c') $source -Force
# vcvars may print a harmless vswhere warning on stderr, which 'Stop' would treat as fatal.
$command = "`"$vcvars`" >nul 2>nul && cd /d `"$BuildRoot`" && cl /nologo /O2 /MT /W3 tensora_process_control.c /Fe:tensora_process_control.exe"
cmd.exe /c $command
if ($LASTEXITCODE) { throw 'tensora_process_control build failed' }
$exe = Join-Path $OutputDirectory 'tensora_process_control.exe'
Copy-Item (Join-Path $BuildRoot 'tensora_process_control.exe') $exe -Force
Write-Output "Built $exe"
