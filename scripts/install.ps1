# Windows PowerShell 5.1+ / PowerShell 7. No admin, global PATH edits, or restart.
# Usage: powershell -File scripts\install.ps1 [-Profile NAME] [-Version X.Y.Z] [-DryRun]
#        powershell -File scripts\install.ps1 -Archive <path.tgz> -Sha256 <64 hex> [-Profile NAME] [-DryRun]
# The -Archive form installs a local .tgz and fetches nothing from GitHub (same as install.sh).
[CmdletBinding()]
param(
    [string]$DshExe = $env:DSH_EXE,
    [string]$DshHome = $env:DSH_HOME,
    [string]$Profile = $env:DSH_PROFILE,
    [string]$Version = $env:PURGE_VERSION,
    # Install from a local .tgz instead of downloading a release. Requires -Sha256 so the
    # archive is still verified; nothing is fetched from GitHub in this mode.
    [string]$Archive = $env:PURGE_ARCHIVE,
    [string]$Sha256 = $env:PURGE_SHA256,
    [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
function Find-DshExecutable {
    if ($DshExe) {
        if (-not (Test-Path -LiteralPath $DshExe -PathType Leaf)) { throw 'DshExe does not exist.' }
        return (Resolve-Path -LiteralPath $DshExe).Path
    }
    $candidates = @()
    $candidates += @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -in @('DeepSeek Harness', 'DSH Desktop') } | ForEach-Object { $_.Path })
    foreach ($key in @('HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*')) {
        foreach ($entry in @(Get-ItemProperty $key -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -in @('DeepSeek Harness', 'DSH Desktop') })) {
            if ($entry.InstallLocation) { foreach ($name in @('DeepSeek Harness.exe', 'DSH Desktop.exe')) { $candidates += Join-Path $entry.InstallLocation $name } }
        }
    }
    foreach ($base in @($env:LOCALAPPDATA, $env:ProgramFiles)) {
        if ($base) {
            foreach ($suffix in @('Programs\DSH Desktop\DSH Desktop.exe', 'DSH Desktop\DSH Desktop.exe', 'Programs\DeepSeek Harness\DeepSeek Harness.exe', 'Programs\deepseek-harness\DeepSeek Harness.exe', 'DeepSeek Harness\DeepSeek Harness.exe')) {
                $candidates += Join-Path $base $suffix
            }
        }
    }
    $found = @($candidates | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) } | ForEach-Object { (Resolve-Path -LiteralPath $_).Path } | Sort-Object -Unique)
    if ($found.Count -ne 1) { throw 'Cannot uniquely locate DSH Desktop. Run again with -DshExe "C:\path\DeepSeek Harness.exe".' }
    return $found[0]
}
function ConvertTo-NativeArgument([string]$Value) {
    # Start-Process joins ArgumentList on Windows; quote using CommandLineToArgvW rules.
    $escaped = [regex]::Replace($Value, '(\\*)"', '$1$1\"')
    $escaped = [regex]::Replace($escaped, '(\\+)$', '$1$1')
    return '"' + $escaped + '"'
}
$runtime = Find-DshExecutable
$temporary = Join-Path ([IO.Path]::GetTempPath()) ('purge-bootstrap-' + [guid]::NewGuid().ToString('N'))
$names = @('ELECTRON_RUN_AS_NODE', 'DSH_HOME')
$previous = @{}
$previousProtocol = [Net.ServicePointManager]::SecurityProtocol
foreach ($name in $names) { $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
try {
    [void](New-Item -ItemType Directory -Path $temporary)
    $bootstrap = Join-Path $temporary 'bootstrap-install.mjs'
    # A checkout carries the reviewed bootstrap next to this script: use that copy, so an
    # offline machine never has to fetch the installer itself (same rule as install.sh).
    # Only a script that was downloaded on its own falls back to GitHub.
    $siblingBootstrap = Join-Path $PSScriptRoot 'bootstrap-install.mjs'
    if (Test-Path -LiteralPath $siblingBootstrap -PathType Leaf) {
        Copy-Item -LiteralPath $siblingBootstrap -Destination $bootstrap -Force
        Write-Output "Using the reviewed bootstrap next to this script: $siblingBootstrap"
    } else {
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
        Invoke-WebRequest -UseBasicParsing -TimeoutSec 90 -Uri 'https://raw.githubusercontent.com/kingcharleslzy-ai/dsh-purge/master/scripts/bootstrap-install.mjs' -OutFile $bootstrap
    }
    $env:ELECTRON_RUN_AS_NODE = '1'
    if ($DshHome) { $env:DSH_HOME = $DshHome }
    $arguments = @($bootstrap)
    if ($Archive -or $Sha256) {
        if (-not $Archive -or $Sha256 -notmatch '^[a-fA-F0-9]{64}$') {
            throw 'Pass -Archive with the .tgz path and -Sha256 with its 64-character SHA-256.'
        }
        if (-not (Test-Path -LiteralPath $Archive -PathType Leaf)) { throw 'Archive does not exist.' }
        $resolvedArchive = (Resolve-Path -LiteralPath $Archive).Path
        $actual = (Get-FileHash -LiteralPath $resolvedArchive -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($actual -cne $Sha256.ToLowerInvariant()) { throw "Archive SHA256 does not match. Expected $($Sha256.ToLowerInvariant()), got $actual." }
        $arguments += "--archive=$resolvedArchive"
        $arguments += "--sha256=$actual"
        Write-Output ("Local archive verified: {0} (sha256 {1})" -f $resolvedArchive, $actual)
    }
    if ($Profile) { $arguments += "--profile=$Profile" }
    if ($Version) { $arguments += "--version=$Version" }
    if ($DryRun) { $arguments += '--dry-run' }
    $standardOutput = Join-Path $temporary 'stdout.log'
    $standardError = Join-Path $temporary 'stderr.log'
    $quoted = ($arguments | ForEach-Object { ConvertTo-NativeArgument $_ }) -join ' '
    # Electron is a GUI-subsystem exe: call operator may return before it finishes.
    # Wait on that exact process before reading its status or deleting bootstrap files.
    $process = Start-Process -FilePath $runtime -ArgumentList $quoted -Wait -PassThru -NoNewWindow -RedirectStandardOutput $standardOutput -RedirectStandardError $standardError
    foreach ($log in @($standardOutput, $standardError)) {
        if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log -Encoding UTF8 | Write-Output }
    }
    if ($process.ExitCode -ne 0) { throw "Installer failed (exit $($process.ExitCode)). Keep the reported backup; do not clear lockfiles or disable verification." }
} finally {
    [Net.ServicePointManager]::SecurityProtocol = $previousProtocol
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process') }
    # This folder owns only these files. Never recursively remove reparse targets.
    if (Test-Path -LiteralPath $temporary) {
        try {
            foreach ($name in @('bootstrap-install.mjs', 'stdout.log', 'stderr.log')) {
                $file = Join-Path $temporary $name
                if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file -Force -ErrorAction Stop }
            }
            [IO.Directory]::Delete($temporary, $false)
        } catch { Write-Warning "Bootstrap cleanup incomplete; temporary files retained." }
    }
}
