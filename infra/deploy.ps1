<#
.SYNOPSIS
  Deploys RFF's Azure resources and brings the database up to date. The GitHub workflow runs this
  after azure/login; you can also run it yourself after `az login`.

.DESCRIPTION
  1. Deploys infra/main.bicep to the resource group (Static Web App, database, live updates).
  2. Opens the SQL firewall to this machine's IP, runs `rff migrate` as the SQL admin, then
     `rff app-user` so the API signs in as a read/write user that can't change the schema, and
     closes the firewall again. Skipped when the league is in Cosmos DB (RFF_STORE is cosmos, or not set).
  3. In GitHub Actions, sets the step outputs swa-token (masked) for the Static Web Apps deploy
     action, and web-url.

  Reads these from the environment, all optional: RFF_ADMIN_EMAILS and RFF_AGENT_TOKEN_HASHES (both
  comma-separated), RFF_LIVE_UPDATES (false: no SignalR Service) and RFF_STORE (cosmos, or copying or
  sql to go back; see docs/deploy.md). Going back also needs RFF_SQL_ADMIN_PASSWORD and
  RFF_SQL_APP_PASSWORD.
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

$onCosmos = $env:RFF_STORE -in $null, '', 'cosmos'
if (-not $onCosmos) {
    foreach ($name in 'RFF_SQL_ADMIN_PASSWORD', 'RFF_SQL_APP_PASSWORD') {
        if (-not [Environment]::GetEnvironmentVariable($name)) { throw "$name isn't set." }
    }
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

if ($onCosmos) {
    Write-Host "The league is in Cosmos DB ($($deployment.cosmosName.value)). No SQL database to update."
}
else {
    # A long timeout: a runner's first connection can be slow.
    $builder = [System.Data.Common.DbConnectionStringBuilder]::new()
    $builder['Server'] = "tcp:$server,1433"
    $builder['Database'] = $database
    $builder['User ID'] = $AdminLogin
    $builder['Password'] = $env:RFF_SQL_ADMIN_PASSWORD
    $builder['Encrypt'] = 'True'
    $builder['Connection Timeout'] = '120'
    $env:RFF_SQL = $builder.ConnectionString

    # AllowAllWindowsAzureIps lets the API in, but not every GitHub-hosted runner has an Azure IP
    # (SQL error 40615). Let this machine's IP in for the migration only.
    $sqlName = $server.Split('.')[0]
    $ruleName = "deploy-$(Get-Date -Format yyyyMMddHHmmss)"
    $ip = (Invoke-RestMethod -Uri 'https://api.ipify.org').ToString().Trim()
    Write-Host "Letting $ip through the SQL firewall for the migration..."
    az sql server firewall-rule create --resource-group $ResourceGroup --server $sqlName --name $ruleName `
        --start-ip-address $ip --end-ip-address $ip --output none
    try {
        $rff = Join-Path $Tools 'rff.dll'
        Write-Host 'Migrating the database...'
        dotnet $rff migrate
        dotnet $rff app-user --name $AppLogin
    }
    finally {
        Remove-Item Env:RFF_SQL -ErrorAction SilentlyContinue
        az sql server firewall-rule delete --resource-group $ResourceGroup --server $sqlName --name $ruleName --output none
    }
}

if ($env:GITHUB_OUTPUT) {
    $token = az staticwebapp secrets list --name $web --resource-group $ResourceGroup --query properties.apiKey --output tsv
    Write-Host "::add-mask::$token"
    Add-Content -Path $env:GITHUB_OUTPUT -Value "swa-token=$token", "web-url=$($deployment.webUrl.value)"
}
