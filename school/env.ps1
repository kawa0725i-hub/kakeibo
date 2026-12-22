# env.ps1
# Makes the tools under D:\dev usable in this PowerShell window.
# Settings are for this window only, so nothing is written to drive C.
# Normally started from start.cmd.

$Dev = "D:\dev"

$jdk = Get-ChildItem $Dev -Directory -Filter "jdk21*" -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1
$maven = Get-ChildItem $Dev -Directory -Filter "apache-maven-*" -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1

if (-not $jdk -or -not $maven) {
    Write-Host "Tools were not found in $Dev. Run setup-school.ps1 first."
    return
}

$env:JAVA_HOME = $jdk.FullName
$env:Path = @(
    (Join-Path $jdk.FullName "bin"),
    (Join-Path $maven.FullName "bin"),
    (Join-Path $Dev "awscli"),
    (Join-Path $Dev "samcli\bin"),
    (Join-Path $Dev "gh"),
    $env:Path
) -join ";"

# Keep Maven downloads, Git settings and AWS settings on drive D.
$env:MAVEN_OPTS = "-Dmaven.repo.local=$Dev\m2"
$env:GIT_CONFIG_GLOBAL = Join-Path $Dev "gitconfig"
$env:AWS_CONFIG_FILE = Join-Path $Dev "aws\config"

# Long paths are needed by "sam init". This setting is lost when drive C is reset.
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name "LongPathsEnabled" -Value 1 -PropertyType DWORD -Force | Out-Null
}

if (Test-Path "D:\kakeibo") {
    Set-Location "D:\kakeibo"
}

Write-Host "Ready. Log in if you have not yet:"
Write-Host "  gh auth login"
Write-Host "  aws login"
Write-Host "Then get the latest code:"
Write-Host "  git pull"
