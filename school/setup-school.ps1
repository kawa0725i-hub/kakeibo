# setup-school.ps1
# One-time setup for the school PC, where drive C is reset but drive D is kept.
# Puts JDK, Maven, AWS CLI, SAM CLI and GitHub CLI under D:\dev.
#
# Usage (PowerShell as Administrator):
#   powershell -ExecutionPolicy Bypass -File D:\kakeibo\school\setup-school.ps1

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$Dev = "D:\dev"
$MavenVersion = "3.10.3"

# --- Administrator check ---
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Host "Please run this script in PowerShell opened as Administrator."
    exit 1
}

New-Item -ItemType Directory -Force -Path $Dev | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $Dev "aws") | Out-Null

# --- 1. JDK (Amazon Corretto 21, zip version) ---
Write-Host ""
Write-Host "=== JDK ==="
$jdk = Get-ChildItem $Dev -Directory -Filter "jdk21*" | Select-Object -First 1
if ($jdk) {
    Write-Host "JDK is already in $($jdk.FullName)"
}
else {
    $zip = Join-Path $env:TEMP "corretto21.zip"
    Write-Host "Downloading Corretto 21. This takes a few minutes..."
    Invoke-WebRequest -Uri "https://corretto.aws/downloads/latest/amazon-corretto-21-x64-windows-jdk.zip" -OutFile $zip -UseBasicParsing
    Expand-Archive -Path $zip -DestinationPath $Dev -Force
    Remove-Item $zip
    Write-Host "JDK installed."
}

# --- 2. Maven ---
Write-Host ""
Write-Host "=== Maven $MavenVersion ==="
$mavenHome = Join-Path $Dev "apache-maven-$MavenVersion"
if (Test-Path $mavenHome) {
    Write-Host "Maven is already in $mavenHome"
}
else {
    $zipName = "apache-maven-$MavenVersion-bin.zip"
    $zipUrl = "https://archive.apache.org/dist/maven/maven-3/$MavenVersion/binaries/$zipName"
    $zipPath = Join-Path $env:TEMP $zipName
    $shaPath = "$zipPath.sha512"

    Invoke-WebRequest -Uri $zipUrl -OutFile $zipPath -UseBasicParsing
    Invoke-WebRequest -Uri "$zipUrl.sha512" -OutFile $shaPath -UseBasicParsing

    $expected = ((Get-Content $shaPath -Raw).Trim() -split "\s+")[0]
    $actual = (Get-FileHash $zipPath -Algorithm SHA512).Hash
    if ($actual -ne $expected) {
        throw "Checksum of $zipName does not match. The download may be broken."
    }

    Expand-Archive -Path $zipPath -DestinationPath $Dev -Force
    Remove-Item $zipPath, $shaPath
    Write-Host "Maven installed to $mavenHome"
}

# --- 3. AWS CLI, SAM CLI, GitHub CLI ---
# These only have installers that put files on drive C.
# Install them with winget, then copy the installed folders to drive D.
# Each app lists the folders where it may be installed (for all users or for this user only).
$apps = @(
    @{ Id = "Amazon.AWSCLI"; To = (Join-Path $Dev "awscli"); From = @(
        "C:\Program Files\Amazon\AWSCLIV2",
        (Join-Path $env:LOCALAPPDATA "Programs\Amazon\AWSCLIV2")) },
    @{ Id = "Amazon.SAM-CLI"; To = (Join-Path $Dev "samcli"); From = @(
        "C:\Program Files\Amazon\AWSSAMCLI",
        (Join-Path $env:LOCALAPPDATA "Programs\Amazon\AWSSAMCLI")) },
    @{ Id = "GitHub.cli"; To = (Join-Path $Dev "gh"); From = @(
        "C:\Program Files\GitHub CLI",
        (Join-Path $env:LOCALAPPDATA "Programs\GitHub CLI")) }
)

function Find-InstalledFolder($candidates) {
    foreach ($dir in $candidates) {
        if (Test-Path $dir) { return $dir }
    }
    return $null
}

foreach ($app in $apps) {
    Write-Host ""
    Write-Host "=== $($app.Id) ==="
    if (Test-Path $app.To) {
        Write-Host "Already in $($app.To)"
        continue
    }
    $from = Find-InstalledFolder $app.From
    if (-not $from) {
        winget install -e --id $app.Id --source winget --accept-package-agreements --accept-source-agreements
        $from = Find-InstalledFolder $app.From
    }
    if (-not $from) {
        throw "Installed folder was not found. Checked: $($app.From -join ', ')"
    }
    Copy-Item -Path $from -Destination $app.To -Recurse
    Write-Host "Copied $from to $($app.To)"
}

# --- 4. Git settings file on drive D ---
Write-Host ""
Write-Host "=== Git settings ==="
$gitconfig = Join-Path $Dev "gitconfig"
if (-not (Test-Path $gitconfig)) {
    New-Item -ItemType File -Path $gitconfig | Out-Null
}
git config --file $gitconfig init.defaultBranch main
git config --file $gitconfig --replace-all safe.directory "D:/kakeibo"
Write-Host "Git settings are saved in $gitconfig"

Write-Host ""
Write-Host "Done. Double-click D:\kakeibo\school\start.cmd and check:"
Write-Host "  java -version"
Write-Host "  mvn -v"
Write-Host "  aws --version"
Write-Host "  sam --version"
Write-Host "  gh --version"
