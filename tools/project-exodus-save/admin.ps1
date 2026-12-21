param(
 [Parameter(Mandatory)][ValidateSet('inspect','restore','reset')][string]$Action,
 [Parameter(Mandatory)][ValidatePattern('^0x[0-9a-fA-F]{40}$')][string]$Wallet,
 [int]$Source=0, [string]$Reason=''
)
$ErrorActionPreference='Stop'
$Wallet=$Wallet.ToLowerInvariant()
$Action=$Action.ToLowerInvariant()
$file=Join-Path "$HOME/AppData/Local" 'project-exodus-ADMIN_KEY.dpapi'
$token=[Net.NetworkCredential]::new('',(Get-Content -LiteralPath $file | ConvertTo-SecureString)).Password
function Invoke-ExodusAdmin([string]$Operation,[hashtable]$Data){
 Invoke-RestMethod "https://project-exodus-save.hq-standings.workers.dev/admin/$Operation" -Headers @{Authorization="Bearer $token"} -Method Post -ContentType 'application/json' -Body ($Data|ConvertTo-Json -Compress)
}
$record=Invoke-ExodusAdmin inspect @{wallet=$Wallet}
if($Action -eq 'inspect'){ $record|ConvertTo-Json -Depth 20; return }
if(!$Reason.Trim()){throw 'Specify -Reason'}
if($Action -eq 'restore' -and $Source -notin $record.versions.rev){throw 'Inspect available versions first'}
$rev=$record.rev
$expected="$Action $Wallet $rev"
if((Read-Host "Target revision $rev, backup $Source. Type $expected to confirm") -cne $expected){throw 'Cancelled'}
Invoke-ExodusAdmin $Action @{wallet=$Wallet;rev=$rev;source=$Source;confirm=$expected;reason=$Reason}
