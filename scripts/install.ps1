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
    # ProcessStartInfo.Arguments is one command line on .NET Framework.
    $escaped = [regex]::Replace($Value, '(\\*)"', '$1$1\"')
    $escaped = [regex]::Replace($escaped, '(\\+)$', '$1$1')
    return '"' + $escaped + '"'
}
$runtime = Find-DshExecutable
$temporary = Join-Path ([IO.Path]::GetTempPath()) ('purge-bootstrap-' + [guid]::NewGuid().ToString('N'))
$previousProtocol = [Net.ServicePointManager]::SecurityProtocol
try {
    [void](New-Item -ItemType Directory -Path $temporary)
    $bootstrap = Join-Path $temporary 'bootstrap-install.mjs'
    # A checkout carries the reviewed bootstrap next to this script: use that copy, so an
    # offline machine never has to fetch the installer itself (same rule as install.sh).
    # Only a script that was downloaded on its own falls back to the fork's pinned bootstrap and verifies its SHA-256.
    $siblingBootstrap = Join-Path $PSScriptRoot 'bootstrap-install.mjs'
    if (Test-Path -LiteralPath $siblingBootstrap -PathType Leaf) {
        Copy-Item -LiteralPath $siblingBootstrap -Destination $bootstrap -Force
        Write-Output "Using the reviewed bootstrap next to this script: $siblingBootstrap"
    } else {
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
        $bootstrapRef = '7535e334c159f90495b4ec5f984385a712a55983'
        $bootstrapSha256 = '1af58cdc80bdd15ea77e93b4ae49fa78c6483abd9f6cc0b75dbf87b0172a12c7'
        Invoke-WebRequest -UseBasicParsing -TimeoutSec 90 -Uri "https://raw.githubusercontent.com/testpurpose001/my-dsh-purge/$bootstrapRef/scripts/bootstrap-install.mjs" -OutFile $bootstrap
        if ((Get-FileHash -LiteralPath $bootstrap -Algorithm SHA256).Hash.ToLowerInvariant() -ne $bootstrapSha256) {
            throw 'bootstrap-install.mjs SHA256 mismatch'
        }
    }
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
    # Keep the original process handle even if the bootstrap exits immediately.
    # The GUI runtime itself awaits migration before returning its exit code.
    $start = [Diagnostics.ProcessStartInfo]::new()
    $start.FileName = $runtime
    $start.Arguments = ($arguments | ForEach-Object { ConvertTo-NativeArgument $_ }) -join ' '
    if ($PWD.Provider.Name -eq 'FileSystem') { $start.WorkingDirectory = $PWD.ProviderPath }
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.EnvironmentVariables['ELECTRON_RUN_AS_NODE'] = '1'
    if ($DshHome) { $start.EnvironmentVariables['DSH_HOME'] = $DshHome }
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $start.StandardOutputEncoding = [Text.Encoding]::UTF8
    $start.StandardErrorEncoding = [Text.Encoding]::UTF8
    $process = [Diagnostics.Process]::Start($start)
    try {
        # Drain both pipes before waiting so a full error pipe cannot block exit.
        $stdout = $process.StandardOutput.ReadToEndAsync()
        $stderr = $process.StandardError.ReadToEndAsync()
        $process.WaitForExit()
        $code = $process.ExitCode
        foreach ($stream in @($stdout, $stderr)) {
            $text = $stream.GetAwaiter().GetResult()
            if ($text) { Write-Output $text.TrimEnd("`r", "`n") }
        }
    } finally {
        $process.Dispose()
    }
    if ($code -ne 0) { throw "Installer failed (exit $code). Keep the reported backup; do not clear lockfiles or disable verification." }
} finally {
    [Net.ServicePointManager]::SecurityProtocol = $previousProtocol
    # This folder owns only the bootstrap. Never recursively remove reparse targets.
    if (Test-Path -LiteralPath $temporary) {
        try {
            if (Test-Path -LiteralPath $bootstrap) { Remove-Item -LiteralPath $bootstrap -Force -ErrorAction Stop }
            [IO.Directory]::Delete($temporary, $false)
        } catch { Write-Warning "Bootstrap cleanup incomplete; temporary files retained." }
    }
}
