param(
    [Parameter(Mandatory = $true)]
    [string]$PiIp,

    [string]$PiUser = "autobin",

    [Parameter(Mandatory = $true)]
    [string]$PiPassword,

    [string]$SyncServer = "http://192.168.137.1:8000"
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path "$PSScriptRoot\..\..").Path
$BundleDir = $PSScriptRoot
$StageDir = Join-Path $env:TEMP "datk_pi5_stage"
$ArchivePath = Join-Path $env:TEMP "datk_pi5_bundle.tar.gz"

Write-Host "=== 1. Chuan bi goi cai dat tu $RepoRoot ===" -ForegroundColor Cyan
if (Test-Path $StageDir) { Remove-Item $StageDir -Recurse -Force }
if (Test-Path $ArchivePath) { Remove-Item $ArchivePath -Force }
New-Item -ItemType Directory -Force -Path "$StageDir\app" | Out-Null

Copy-Item -Recurse -Force "$BundleDir\files" "$StageDir\files"
Copy-Item -Force "$BundleDir\install_pi5_ar.sh" "$StageDir\install_pi5_ar.sh"

# Chuan hoa LF cho install_pi5_ar.sh
$shText = (Get-Content "$StageDir\install_pi5_ar.sh" -Raw) -replace "`r`n", "`n"
[System.IO.File]::WriteAllText("$StageDir\install_pi5_ar.sh", $shText, (New-Object System.Text.UTF8Encoding($false)))

Copy-Item -Recurse -Force "$RepoRoot\public" "$StageDir\app\public"
Copy-Item -Recurse -Force "$RepoRoot\devices" "$StageDir\app\devices"

tar -czf $ArchivePath -C $StageDir .
Write-Host "Da dong goi: $ArchivePath ($([Math]::Round((Get-Item $ArchivePath).Length / 1MB, 2)) MB)" -ForegroundColor Green

Write-Host "=== 2. Copy goi sang Pi 5 ($PiUser@$PiIp) ===" -ForegroundColor Cyan
Write-Host "Neu lan dau SSH Pi moi, hay chap nhan host key (y)." -ForegroundColor Yellow
pscp -pw $PiPassword $ArchivePath "${PiUser}@${PiIp}:/tmp/datk_pi5_bundle.tar.gz"

Write-Host "=== 3. Chay install_pi5_ar.sh tren Pi 5 ===" -ForegroundColor Cyan
$remoteCmd = "mkdir -p /tmp/datk_install && tar -xzf /tmp/datk_pi5_bundle.tar.gz -C /tmp/datk_install && echo $PiPassword | sudo -S bash /tmp/datk_install/install_pi5_ar.sh $PiUser $SyncServer && rm -rf /tmp/datk_install /tmp/datk_pi5_bundle.tar.gz"
plink -pw $PiPassword "${PiUser}@${PiIp}" $remoteCmd

Remove-Item $StageDir -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item $ArchivePath -Force -ErrorAction SilentlyContinue

Write-Host "=== 4. Hoan tat! Dang khoi dong lai Pi 5 ===" -ForegroundColor Green
plink -batch -pw $PiPassword "${PiUser}@${PiIp}" "sync; nohup sh -c 'sleep 1; echo $PiPassword | sudo -S reboot' >/dev/null 2>&1 &"
