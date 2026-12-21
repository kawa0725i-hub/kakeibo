# setup.ps1
# Installs the tools needed for this project on Windows.
#   - Amazon Corretto 21 (JDK)
#   - AWS CLI v2
#   - AWS SAM CLI
#   - Apache Maven
# It also sets JAVA_HOME, adds Java and Maven to PATH,
# and enables long paths (needed by "sam init").
#
# Usage (open PowerShell as Administrator, then move to this folder):
#   powershell -ExecutionPolicy Bypass -File .\setup.ps1

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$MavenVersion = "3.10.3"
$ToolsDir = "C:\tools"
$CorrettoRoot = "C:\Program Files\Amazon Corretto"

# --- Administrator check ---
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Host "Please run this script in PowerShell opened as Administrator."
    exit 1
}

# Adds a folder to the system PATH.
# Reads and writes the registry directly so that entries like %SystemRoot% are kept as they are.
function Add-MachinePath {
    param(
        [string]$Dir,
        [switch]$Prepend
    )
    $regPath = "SYSTEM\CurrentControlSet\Control\Session Manager\Environment"
    $key = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey($regPath, $true)
    try {
        $current = $key.GetValue("Path", "", [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
        $items = @($current -split ";" | Where-Object { $_ -ne "" })
        if ($items -contains $Dir) {
            Write-Host "PATH already contains $Dir"
            return
        }
        if ($Prepend) {
            $items = @($Dir) + $items
        }
        else {
            $items = $items + @($Dir)
        }
        $key.SetValue("Path", ($items -join ";"), [Microsoft.Win32.RegistryValueKind]::ExpandString)
        Write-Host "Added to PATH: $Dir"
    }
    finally {
        $key.Close()
    }
}

# --- 1. Packages from winget ---
$packages = @(
    "Amazon.Corretto.21.JDK",
    "Amazon.AWSCLI",
    "Amazon.SAM-CLI"
)
foreach ($id in $packages) {
    Write-Host ""
    Write-Host "=== Installing $id ==="
    winget install -e --id $id --source winget --accept-package-agreements --accept-source-agreements
}

# --- 2. Maven (not available on winget) ---
Write-Host ""
Write-Host "=== Installing Maven $MavenVersion ==="
$mavenHome = Join-Path $ToolsDir "apache-maven-$MavenVersion"
if (Test-Path $mavenHome) {
    Write-Host "Maven $MavenVersion is already in $mavenHome"
}
else {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    New-Item -ItemType Directory -Force -Path $ToolsDir | Out-Null

    $zipName = "apache-maven-$MavenVersion-bin.zip"
    $zipUrl = "https://archive.apache.org/dist/maven/maven-3/$MavenVersion/binaries/$zipName"
    $zipPath = Join-Path $env:TEMP $zipName
    $shaPath = "$zipPath.sha512"

    Invoke-WebRequest -Uri $zipUrl -OutFile $zipPath -UseBasicParsing
    Invoke-WebRequest -Uri "$zipUrl.sha512" -OutFile $shaPath -UseBasicParsing

    # Make sure the downloaded file is not broken.
    $expected = ((Get-Content $shaPath -Raw).Trim() -split "\s+")[0]
    $actual = (Get-FileHash $zipPath -Algorithm SHA512).Hash
    if ($actual -ne $expected) {
        throw "Checksum of $zipName does not match. The download may be broken."
    }

    Expand-Archive -Path $zipPath -DestinationPath $ToolsDir -Force
    Remove-Item $zipPath, $shaPath
    Write-Host "Maven installed to $mavenHome"
}

# --- 3. JAVA_HOME and PATH ---
Write-Host ""
Write-Host "=== Setting JAVA_HOME and PATH ==="
if (-not (Test-Path $CorrettoRoot)) {
    throw "Amazon Corretto was not found in $CorrettoRoot"
}
$jdk = Get-ChildItem $CorrettoRoot -Directory -Filter "jdk21*" |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1
if (-not $jdk) {
    throw "Corretto 21 was not found in $CorrettoRoot"
}

# Put Java 21 first so that an older Java on this PC is not used by mistake.
Add-MachinePath -Dir "%JAVA_HOME%\bin" -Prepend
Add-MachinePath -Dir (Join-Path $mavenHome "bin")

# Setting JAVA_HOME last also tells Windows that environment variables have changed.
[Environment]::SetEnvironmentVariable("JAVA_HOME", $jdk.FullName, "Machine")
Write-Host "JAVA_HOME = $($jdk.FullName)"

# --- 4. Long paths ---
Write-Host ""
Write-Host "=== Enabling long paths ==="
New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name "LongPathsEnabled" -Value 1 -PropertyType DWORD -Force | Out-Null
Write-Host "LongPathsEnabled = 1"

Write-Host ""
Write-Host "Done. Close this window, open a new PowerShell, and check:"
Write-Host "  java -version"
Write-Host "  mvn -v"
Write-Host "  aws --version"
Write-Host "  sam --version"
