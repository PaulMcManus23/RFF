<#
.SYNOPSIS
  Deploys RFF's Azure resources. The GitHub workflow runs this after azure/login; you can also run it
  yourself after `az login`.

.DESCRIPTION
  1. Deploys infra/main.bicep to the resource group (Static Web App, database, live updates).
  2. In GitHub Actions, sets the step outputs swa-token (masked) for the Static Web Apps deploy
     action, and web-url.

  Reads these from the environment, all optional: RFF_ADMIN_EMAILS and RFF_AGENT_TOKEN_HASHES (both
  comma-separated), RFF_LIVE_UPDATES (false: no SignalR Service) and RFF_CUSTOM_DOMAIN (the site's
  own domain; see docs/deploy.md).
#>
param(
    [Parameter(Mandatory)] [string] $ResourceGroup,
    [string] $Infra = $PSScriptRoot
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

Write-Host 'Deploying Azure resources...'
$deployment = az deployment group create `
    --resource-group $ResourceGroup `
    --name "rff-$(Get-Date -Format yyyyMMddHHmmss)" `
    --template-file (Join-Path $Infra 'main.bicep') `
    --parameters (Join-Path $Infra 'main.bicepparam') `
    --query properties.outputs --output json | ConvertFrom-Json

$web = $deployment.webName.value
Write-Host "Site: $($deployment.webUrl.value)"
Write-Host "The league is in Cosmos DB ($($deployment.cosmosName.value))."

if ($env:GITHUB_OUTPUT) {
    $token = az staticwebapp secrets list --name $web --resource-group $ResourceGroup --query properties.apiKey --output tsv
    Write-Host "::add-mask::$token"
    Add-Content -Path $env:GITHUB_OUTPUT -Value "swa-token=$token", "web-url=$($deployment.webUrl.value)"
}
