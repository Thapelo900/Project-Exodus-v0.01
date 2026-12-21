$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Join-Path $PSScriptRoot '../..')
if ((Get-Content scene.json -Raw | ConvertFrom-Json).worldConfiguration.name -ne 'projectexodus.dcl.eth') { throw 'Unexpected world' }
$file=Join-Path "$HOME/AppData/Local" 'project-exodus-SAVE_KEY.dpapi'
# Pass through stdin, keeping the key out of shell history and process arguments.
[Net.NetworkCredential]::new('',(Get-Content -LiteralPath $file | ConvertTo-SecureString)).Password |
 node -e "const cli=require.resolve('./node_modules/@dcl/sdk-commands/dist/index.js');process.argv=[process.execPath,cli,'storage','env','set','PROJECT_EXODUS_SAVE_KEY','--value',require('fs').readFileSync(0,'utf8').trim()];require(cli)"
exit $LASTEXITCODE