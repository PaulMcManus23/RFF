<#
.SYNOPSIS
  Runs RFF on your machine.

.EXAMPLE
  ./dev.ps1 -Setup     # once: install packages and tools, create api/src/Rff.Api/local.settings.json
  ./dev.ps1 -Sql       # start a local SQL Server in Docker (made on first run)
  ./dev.ps1 -Cosmos    # start a local Cosmos DB emulator in Docker (made on first run)
  ./dev.ps1 -Seed      # import the workbooks in apps/web/public/data and store them in local SQL
  ./dev.ps1            # the site and API together at http://localhost:4280 (SWA CLI + Functions)
  ./dev.ps1 -Store cosmos          # the same, on the Cosmos DB emulator (-Seed -Store cosmos fills it)
  ./dev.ps1 -Preview   # the web app alone, in memory on the exported seasons (no API, no SQL)
  ./dev.ps1 -Check     # every check the pipeline runs
  ./dev.ps1 -Mcp       # install rff-mcp (Claude's tools for the league) and print the Claude config
  ./dev.ps1 -Mcp -ApiUrl https://<site>.azurestaticapps.net   # the same, for the live site

.NOTES
  Needs Node 22 (with corepack), the .NET 10 SDK and Docker. Running the API also needs Azure
  Functions Core Tools v4 (`func`). League data (workbooks, exports, people.json) stays in
  apps/web/public/data, which git ignores. The local SQL password is made once and kept in
  ~/.rff/sql-password, outside the repo. The local API token for rff-mcp is kept in
  ~/.rff/agent-token.json; the live site's token is yours to keep (see docs/claude.md).
#>
[CmdletBinding(DefaultParameterSetName = 'Run')]
param(
    [Parameter(ParameterSetName = 'Setup')] [switch] $Setup,
    [Parameter(ParameterSetName = 'Sql')] [switch] $Sql,
    [Parameter(ParameterSetName = 'Cosmos')] [switch] $Cosmos,
    [Parameter(ParameterSetName = 'Seed', Mandatory)] [switch] $Seed,
    [Parameter(ParameterSetName = 'Preview')] [switch] $Preview,
    [Parameter(ParameterSetName = 'Check')] [switch] $Check,
    [Parameter(ParameterSetName = 'Mcp')] [switch] $Mcp,

    # The RFF site rff-mcp talks to. Anything but localhost needs a token from `rff agent-token`.
    [Parameter(ParameterSetName = 'Mcp')] [string] $ApiUrl = 'http://localhost:4280',

    # The sign-in that is admin when you run the API locally. Type it into the SWA sign-in emulator.
    [Parameter(ParameterSetName = 'Run')] [string] $AdminEmail = 'admin@localhost',

    # Where the league is kept when you run the site or seed it.
    [Parameter(ParameterSetName = 'Run')] [Parameter(ParameterSetName = 'Seed')]
    [ValidateSet('sql', 'cosmos')] [string] $Store = 'sql',

    [string] $CosmosContainer = 'rff-cosmos',
    [string] $SqlContainer = 'rff-sql',
    [int] $SqlPort = 14333,
    [string] $Database = 'Rff'
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$root = $PSScriptRoot
$web = Join-Path $root 'apps/web'
$api = Join-Path $root 'api'
$functions = Join-Path $api 'src/Rff.Api'
$data = Join-Path $web 'public/data'
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:TESTINGPLATFORM_TELEMETRY_OPTOUT = '1'
$env:DOTNET_NOLOGO = '1'
$env:STORYBOOK_DISABLE_TELEMETRY = '1'

function Require([string] $command, [string] $hint) {
    if (-not (Get-Command $command -ErrorAction SilentlyContinue)) { throw "$command isn't installed. $hint" }
}

$rffHome = Join-Path ([Environment]::GetFolderPath('UserProfile')) '.rff'

function SqlPassword {
    $file = Join-Path $rffHome 'sql-password'
    if (-not (Test-Path $file)) {
        New-Item -ItemType Directory -Force $rffHome | Out-Null
        $bytes = [System.Security.Cryptography.RandomNumberGenerator]::GetBytes(18)
        # SQL Server wants upper, lower, digits and a symbol.
        "Rff-$([Convert]::ToBase64String($bytes).Replace('/', 'x').Replace('+', 'y'))-1a" | Set-Content -NoNewline $file
    }
    (Get-Content -Raw $file).Trim()
}

function SqlServer([string] $database) {
    $builder = [System.Data.Common.DbConnectionStringBuilder]::new()
    $builder['Server'] = "localhost,$SqlPort"
    if ($database) { $builder['Database'] = $database }
    $builder['User Id'] = 'sa'
    $builder['Password'] = SqlPassword
    $builder['TrustServerCertificate'] = 'true'
    $builder.ConnectionString
}

function Rff {
    dotnet run --project (Join-Path $api 'src/Rff.Tools') -- @args
}

# The API token rff-mcp uses against the local API. The local API accepts its hash.
function LocalAgentToken {
    $file = Join-Path $rffHome 'agent-token.json'
    if (-not (Test-Path $file)) {
        New-Item -ItemType Directory -Force $rffHome | Out-Null
        Rff agent-token --json | Where-Object { $_ -like '{*' } | Select-Object -Last 1 | Set-Content -NoNewline $file
    }
    Get-Content -Raw $file | ConvertFrom-Json
}

function StartSql {
    Require docker 'Install Docker Desktop (or Docker Engine) and start it.'
    $state = docker ps -a --filter "name=^$SqlContainer$" --format '{{.State}}'
    if (-not $state) {
        Write-Host "Creating SQL Server container $SqlContainer on port $SqlPort..."
        docker run -d --name $SqlContainer -p "${SqlPort}:1433" `
            -e ACCEPT_EULA=Y -e "MSSQL_SA_PASSWORD=$(SqlPassword)" `
            mcr.microsoft.com/mssql/server:2022-latest | Out-Null
    }
    elseif ($state -ne 'running') {
        docker start $SqlContainer | Out-Null
    }

    Write-Host 'Waiting for SQL Server...'
    for ($i = 0; $i -lt 60; $i++) {
        $ready = docker logs $SqlContainer 2>&1 | Select-String -Quiet 'Recovery is complete'
        if ($ready) { break }
        Start-Sleep -Seconds 2
    }
    if (-not $ready) { throw "SQL Server didn't start. See: docker logs $SqlContainer" }
    Write-Host "SQL Server is up on localhost,$SqlPort."
}

# The emulator's own address and key, the same for everyone.
$cosmosEmulator = 'AccountEndpoint=https://localhost:8081/;AccountKey=C2y6yDjf5/R+ob0N8A7Cgv30VRDJIWEHLM+4QDU5DE2nQ9nDuVTqobD4b8mGGyPMbIZnqyMsEcaGQy67XIw/Jw==;DisableServerCertificateValidation=true'

function StartCosmos {
    Require docker 'Install Docker Desktop (or Docker Engine) and start it.'
    $state = docker ps -a --filter "name=^$CosmosContainer$" --format '{{.State}}'
    if (-not $state) {
        Write-Host "Creating Cosmos DB emulator container $CosmosContainer on port 8081..."
        docker run -d --name $CosmosContainer -p 127.0.0.1:8081:8081 -p 127.0.0.1:8080:8080 `
            -e PROTOCOL=https -e ENABLE_EXPLORER=false -e ENABLE_TELEMETRY=false `
            mcr.microsoft.com/cosmosdb/linux/azure-cosmos-emulator:vnext-latest | Out-Null
    }
    elseif ($state -ne 'running') {
        docker start $CosmosContainer | Out-Null
    }

    Write-Host 'Waiting for the Cosmos DB emulator...'
    Invoke-RestMethod http://localhost:8080/ready -MaximumRetryCount 30 -RetryIntervalSec 2 | Out-Null
    $env:RFF_COSMOS = $cosmosEmulator
    try { Rff cosmos-setup } finally { Remove-Item Env:RFF_COSMOS }
}

# Seasons are loaded into SQL, then copied: a store takes a whole league at once.
function CopySqlToCosmos {
    $copy = Join-Path $rffHome 'local-copy.json'
    $env:RFF_SQL = SqlServer $Database
    $env:RFF_COSMOS = $cosmosEmulator
    try {
        Rff backup $copy --store sql
        Rff restore $copy --store cosmos --replace
    }
    finally { Remove-Item Env:RFF_SQL, Env:RFF_COSMOS; Remove-Item $copy -ErrorAction SilentlyContinue }
}

function SeedSql {
    $people = Join-Path $data 'people.json'
    $workbooks = Get-ChildItem $data -Filter 'RFF_*.xlsx' -ErrorAction SilentlyContinue
    foreach ($book in $workbooks) {
        if ($book.BaseName -notmatch '(\d{4})$') { continue }
        $import = @('import-workbook', $book.FullName, '--year', $Matches[1], '--out', $data)
        if (Test-Path $people) { $import += @('--people', $people) }
        Rff @import
    }

    $seasons = Get-ChildItem $data -Filter 'season-*.json' -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -notlike '*.expected.json' }
    if (-not $seasons) { throw "No workbooks (RFF_<year>.xlsx) or season exports in $data." }

    $env:RFF_SQL = SqlServer $Database
    try {
        Rff migrate
        Rff load @($seasons.FullName) --replace
    }
    finally { Remove-Item Env:RFF_SQL }
}

switch ($PSCmdlet.ParameterSetName) {
    'Setup' {
        Push-Location $web
        try { corepack enable; pnpm install } finally { Pop-Location }
        Push-Location $api
        try { dotnet tool restore; dotnet restore } finally { Pop-Location }
        $settings = Join-Path $functions 'local.settings.json'
        if (-not (Test-Path $settings)) {
            Copy-Item (Join-Path $functions 'local.settings.sample.json') $settings
            Write-Host "Made $settings (git ignores it)."
        }
        if (-not (Get-Command func -ErrorAction SilentlyContinue)) {
            Write-Host 'To run the API, also install Azure Functions Core Tools v4: https://aka.ms/func-core-tools'
        }
    }
    'Sql' { StartSql }
    'Cosmos' { StartCosmos }
    'Seed' {
        StartSql
        SeedSql
        if ($Store -eq 'cosmos') { StartCosmos; CopySqlToCosmos }
    }
    'Preview' {
        Push-Location $web
        try { pnpm dev } finally { Pop-Location }
    }
    'Check' {
        Push-Location $web
        try {
            pnpm exec tsc -b
            pnpm lint
            pnpm test
            pnpm build
        }
        finally { Pop-Location }
        Push-Location $api
        try {
            dotnet format --verify-no-changes
            # The storage tests run when the local SQL Server or Cosmos DB emulator is up, and skip otherwise.
            $running = if (Get-Command docker -ErrorAction SilentlyContinue) { @(docker ps --format '{{.Names}}') }
            if ($running -contains $SqlContainer) { $env:RFF_SQL_TESTS = SqlServer '' }
            if ($running -contains $CosmosContainer) { $env:RFF_COSMOS_TESTS = $cosmosEmulator }
            dotnet test
        }
        finally {
            Remove-Item Env:RFF_SQL_TESTS, Env:RFF_COSMOS_TESTS -ErrorAction SilentlyContinue
            Pop-Location
        }
    }
    'Mcp' {
        $out = Join-Path $rffHome 'mcp'
        dotnet publish (Join-Path $api 'src/Rff.Mcp') -c Release -o $out --nologo -v q
        $dll = Join-Path $out 'rff-mcp.dll'
        $local = ([Uri] $ApiUrl).IsLoopback
        $token = if ($local) { (LocalAgentToken).token } else { '<the token from rff agent-token>' }
        $server = [ordered] @{ command = 'dotnet'; args = @($dll); env = [ordered] @{ RFF_API_URL = $ApiUrl; RFF_AGENT_TOKEN = $token } }

        Write-Host "Installed rff-mcp in $out."
        Write-Host ''
        Write-Host 'Claude Desktop: Settings, Developer, Edit Config, and add this under "mcpServers", then restart Claude:'
        Write-Host (@{ rff = $server } | ConvertTo-Json -Depth 4)
        Write-Host ''
        Write-Host 'Claude Code:'
        Write-Host "  claude mcp add rff --env RFF_API_URL=$ApiUrl --env RFF_AGENT_TOKEN=$token -- dotnet `"$dll`""
        if ($local) { Write-Host ''; Write-Host 'Start the local site first: ./dev.ps1' }
        else { Write-Host ''; Write-Host "Put the hash from the same 'rff agent-token' run in RFF_AGENT_TOKEN_HASHES and deploy (docs/claude.md)." }
    }
    'Run' {
        Require func 'Install Azure Functions Core Tools v4: https://aka.ms/func-core-tools'
        if ($Store -eq 'cosmos') { StartCosmos } else { StartSql }
        $settings = Join-Path $functions 'local.settings.json'
        if (-not (Test-Path $settings)) { Copy-Item (Join-Path $functions 'local.settings.sample.json') $settings }

        # The Functions host passes these on to the API (they override local.settings.json).
        if ($Store -eq 'cosmos') { $env:ConnectionStrings__Cosmos = $cosmosEmulator }
        else { $env:ConnectionStrings__Rff = SqlServer $Database }
        $env:League__AdminEmails__0 = $AdminEmail
        $env:League__AgentTokenHashes__0 = (LocalAgentToken).hash
        Write-Host "Open http://localhost:4280 and sign in as $AdminEmail in the sign-in emulator to be admin."
        Push-Location $web
        try {
            pnpm dlx '@azure/static-web-apps-cli@2' start http://localhost:5173 `
                --run 'pnpm exec vite --mode swa' `
                --api-location $functions
        }
        finally {
            Remove-Item Env:ConnectionStrings__Rff, Env:ConnectionStrings__Cosmos, Env:League__AdminEmails__0, Env:League__AgentTokenHashes__0 -ErrorAction SilentlyContinue
            Pop-Location
        }
    }
}
