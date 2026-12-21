<#
.SYNOPSIS
  Deploys RFF's Azure resources and brings the database up to date. The GitHub workflow runs this
  after azure/login; you can also run it yourself after `az login`.

.DESCRIPTION
  1. Deploys infra/main.bicep to the resource group (Static Web App, SQL server, free database).
  2. Runs `rff migrate` as the SQL admin, then `rff app-user` so the API signs in as a
     read/write user that can't change the schema.
  3. In GitHub Actions, sets the step outputs swa-token (masked) for the Static Web Apps deploy
     action, and web-url.

  Needs RFF_SQL_ADMIN_PASSWORD and RFF_SQL_APP_PASSWORD in the environment, and optionally
  RFF_ADMIN_EMAILS and RFF_AGENT_TOKEN_HASHES (both comma-separated), and RFF_LIVE_UPDATES
  (false: no SignalR Service).
#>
param(
    [Parameter(Mandatory)] [string] $ResourceGroup,
    [string] $Infra = $PSScriptRoot,
    [Parameter(Mandatory)] [string] $Tools,
    [string] $AdminLogin = 'rffadmin',
    [string] $AppLogin = 'rff_app'
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

foreach ($name in 'RFF_SQL_ADMIN_PASSWORD', 'RFF_SQL_APP_PASSWORD') {
    if (-not [Environment]::GetEnvironmentVariable($name)) { throw "$name isn't set." }
}

Write-Host 'Deploying Azure resources...'
$deployment = az deployment group create `
    --resource-group $ResourceGroup `
    --name "rff-$(Get-Date -Format yyyyMMddHHmmss)" `
    --template-file (Join-Path $Infra 'main.bicep') `
    --parameters (Join-Path $Infra 'main.bicepparam') `
    --parameters sqlAdminLogin=$AdminLogin sqlAppLogin=$AppLogin `
    --query properties.outputs --output json | ConvertFrom-Json

$server = $deployment.sqlServer.value
$database = $deployment.databaseName.value
$web = $deployment.webName.value
Write-Host "Site: $($deployment.webUrl.value)"

# A long timeout: the free database may be waking from auto-pause.
$builder = [System.Data.Common.DbConnectionStringBuilder]::new()
$builder['Server'] = "tcp:$server,1433"
$builder['Database'] = $database
$builder['User ID'] = $AdminLogin
$builder['Password'] = $env:RFF_SQL_ADMIN_PASSWORD
$builder['Encrypt'] = 'True'
$builder['Connection Timeout'] = '120'
$env:RFF_SQL = $builder.ConnectionString

$rff = Join-Path $Tools 'rff.dll'
Write-Host 'Migrating the database...'
dotnet $rff migrate
dotnet $rff app-user --name $AppLogin
Remove-Item Env:RFF_SQL

if ($env:GITHUB_OUTPUT) {
    $token = az staticwebapp secrets list --name $web --resource-group $ResourceGroup --query properties.apiKey --output tsv
    Write-Host "::add-mask::$token"
    Add-Content -Path $env:GITHUB_OUTPUT -Value "swa-token=$token", "web-url=$($deployment.webUrl.value)"
}
