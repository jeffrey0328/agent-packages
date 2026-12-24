$ErrorActionPreference = 'Stop'
$name = 'Blackbean Feishu Slash'
$dir = Join-Path $env:LOCALAPPDATA 'Blackbean\Slash\app'
$exe = Join-Path $dir 'Blackbean.exe'
$previous = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
if ($previous -and $previous.Actions.Execute -ne $exe) { throw 'Unexpected task path.' }
dotnet build "$PSScriptRoot\Blackbean.csproj" -c Release
if ($LASTEXITCODE) { throw 'Build failed.' }
if ($previous.State -eq 'Running') {
    Stop-ScheduledTask -TaskName $name
    Get-Process Blackbean -ErrorAction SilentlyContinue | Where-Object Path -eq $exe | Wait-Process -Timeout 10
}
New-Item -ItemType Directory -Path $dir -Force | Out-Null
Copy-Item "$PSScriptRoot\bin\Release\net9.0-windows\Blackbean.*" $dir -Force
$user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$action = New-ScheduledTaskAction -Execute $exe -WorkingDirectory $dir
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName $name
