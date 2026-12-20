# Install Valley Forever CLI on Windows (per-user, no admin), add to PATH.
$dest = Join-Path $env:LOCALAPPDATA "ValleyForever\cli"
New-Item -ItemType Directory -Force $dest | Out-Null
Copy-Item "$PSScriptRoot\valley.py","$PSScriptRoot\valley_tui.py","$PSScriptRoot\valley.cmd" $dest -Force
$userPath = [Environment]::GetEnvironmentVariable("Path","User")
if ($userPath -notlike "*$dest*") {
  [Environment]::SetEnvironmentVariable("Path", "$userPath;$dest", "User")
  Write-Host "Added $dest to your user PATH. Open a new terminal."
}
& "$dest\valley.cmd" version
Write-Host "Try: valley | valley resume | valley providers | valley doctor"
