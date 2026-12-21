<#
.SYNOPSIS
  Runs RFF on your machine.

.EXAMPLE
  ./dev.ps1 -Setup     # once: install packages and tools, create api/src/Rff.Api/local.settings.json
  ./dev.ps1 -Sql       # start a local SQL Server in Docker (made on first run)
  ./dev.ps1 -Seed      # import the workbooks in apps/web/public/data and store them in local SQL
  ./dev.ps1            # the site and API together at http://localhost:4280 (SWA CLI + Functions)
  ./dev.ps1 -Preview   # the web app alone, in memory on the exported seasons (no API, no SQL)
  ./dev.ps1 -Check     # every check the pipeline runs

.NOTES
  Needs Node 22 (with corepack), the .NET 10 SDK and Docker. Running the API also needs Azure
  Functions Core Tools v4 (`func`). League data (workbooks, exports, people.json) stays in
  apps/web/public/data, which git ignores. The local SQL password is made once and kept in
  ~/.rff/sql-password, outside the repo.
#>
[CmdletBinding(DefaultParameterSetName = 'Run')]
param(
    [Parameter(ParameterSetName = 'Setup')] [switch] $Setup,
    [Parameter(ParameterSetName = 'Sql')] [switch] $Sql,
    [Parameter(ParameterSetName = 'Seed')] [switch] $Seed,
    [Parameter(ParameterSetName = 'Preview')] [switch] $Preview,
    [Parameter(ParameterSetName = 'Check')] [switch] $Check,

    # The sign-in that is admin when you run the API locally. Type it into the SWA sign-in emulator.
    [Parameter(ParameterSetName = 'Run')] [string] $AdminEmail = 'admin@localhost',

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

function SqlPassword {
    $folder = Join-Path ([Environment]::GetFolderPath('UserProfile')) '.rff'
    $file = Join-Path $folder 'sql-password'
    if (-not (Test-Path $file)) {
        New-Item -ItemType Directory -Force $folder | Out-Null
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
    'Seed' { StartSql; SeedSql }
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
            # The SQL store tests run when the local SQL Server is up, and skip otherwise.
            $running = (Get-Command docker -ErrorAction SilentlyContinue) -and (docker ps --filter "name=^$SqlContainer$" --format '{{.Names}}')
            if ($running) { $env:RFF_SQL_TESTS = SqlServer '' }
            dotnet test
        }
        finally {
            Remove-Item Env:RFF_SQL_TESTS -ErrorAction SilentlyContinue
            Pop-Location
        }
    }
    'Run' {
        Require func 'Install Azure Functions Core Tools v4: https://aka.ms/func-core-tools'
        StartSql
        $settings = Join-Path $functions 'local.settings.json'
        if (-not (Test-Path $settings)) { Copy-Item (Join-Path $functions 'local.settings.sample.json') $settings }

        # The Functions host passes these on to the API (they override local.settings.json).
        $env:ConnectionStrings__Rff = SqlServer $Database
        $env:League__AdminEmails__0 = $AdminEmail
        Write-Host "Open http://localhost:4280 and sign in as $AdminEmail in the sign-in emulator to be admin."
        Push-Location $web
        try {
            pnpm dlx '@azure/static-web-apps-cli@2' start http://localhost:5173 `
                --run 'pnpm exec vite --mode swa' `
                --api-location $functions
        }
        finally {
            Remove-Item Env:ConnectionStrings__Rff, Env:League__AdminEmails__0 -ErrorAction SilentlyContinue
            Pop-Location
        }
    }
}
