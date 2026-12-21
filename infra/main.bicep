// RFF in Azure, as cheaply as it goes:
//  - Static Web Apps Free: the PWA, sign-in, and the API as managed .NET isolated Functions
//  - Azure SQL Database free offer: serverless, pauses when idle, and pauses for the rest of the
//    month instead of billing if the free allowance runs out
//  - Azure SignalR Service Free (Serverless mode): live updates, such as draft picks
//  - Application Insights: API requests and errors, capped well inside the free 5 GB a month
// Deploy to a resource group: az deployment group create -g <rg> -f infra/main.bicep -p infra/main.bicepparam

@description('Region for the database. Pick the one nearest the league.')
param location string = resourceGroup().location

@description('Static Web Apps runs in a few regions only; eastasia is the nearest to Australia.')
@allowed(['eastasia', 'centralus', 'eastus2', 'westus2', 'westeurope'])
param webLocation string = 'eastasia'

@description('Prefix for resource names.')
param name string = 'rff'

@description('SQL administrator. Used by the pipeline for migrations only.')
param sqlAdminLogin string = 'rffadmin'

@secure()
param sqlAdminPassword string

@description('The database user the API signs in as: read and write, no schema changes.')
param sqlAppLogin string = 'rff_app'

@secure()
param sqlAppPassword string

@description('Sign-ins that are admins in every season (needed to link the first coaches). Kept out of git: pass them from the pipeline.')
param adminEmails array = []

@description('SHA-256 hashes (hex) of the API tokens Claude uses through rff-mcp. Make one with `rff agent-token`; the token itself is never stored.')
param agentTokenHashes array = []

@description('Live updates through Azure SignalR Service Free. A subscription can have only one Free SignalR Service: set false if yours already has one, and the app polls instead.')
param liveUpdates bool = true

@description('API requests and errors in Application Insights. False: no monitoring resources.')
param monitoring bool = true

var suffix = uniqueString(resourceGroup().id)

resource sql 'Microsoft.Sql/servers@2023-08-01' = {
  name: '${name}-sql-${suffix}'
  location: location
  properties: {
    administratorLogin: sqlAdminLogin
    administratorLoginPassword: sqlAdminPassword
    minimalTlsVersion: '1.2'
    publicNetworkAccess: 'Enabled'
  }

  // Managed Functions have no fixed outbound address or managed identity, so the server lets in
  // Azure services. Sign-in still needs a password. GitHub runners aren't always on Azure IPs:
  // deploy.ps1 adds a rule for the runner's own IP while it migrates.
  resource azure 'firewallRules' = {
    name: 'AllowAllWindowsAzureIps'
    properties: {
      startIpAddress: '0.0.0.0'
      endIpAddress: '0.0.0.0'
    }
  }

  resource database 'databases' = {
    name: name
    location: location
    sku: {
      name: 'GP_S_Gen5'
      tier: 'GeneralPurpose'
      family: 'Gen5'
      capacity: 2
    }
    properties: {
      useFreeLimit: true
      freeLimitExhaustionBehavior: 'AutoPause'
      autoPauseDelay: 60
      minCapacity: json('0.5')
      zoneRedundant: false
      requestedBackupStorageRedundancy: 'Local'
    }
  }
}

// Serverless mode: the API's HTTP functions hand out client tokens and broadcast over the REST API
// (managed Functions can't use SignalR bindings). Free: 20 connections, 20,000 messages a day.
resource live 'Microsoft.SignalRService/signalR@2024-03-01' = if (liveUpdates) {
  name: '${name}-live-${suffix}'
  location: location
  kind: 'SignalR'
  sku: {
    name: 'Free_F1'
    tier: 'Free'
    capacity: 1
  }
  properties: {
    features: [
      { flag: 'ServiceMode', value: 'Serverless' }
    ]
    // Browsers connect from the site only.
    cors: {
      allowedOrigins: ['https://${web.properties.defaultHostname}']
    }
  }
}

// The first 5 GB a month is free for each billing account. The cap stops collection for the day at
// 0.1 GB (about 3 GB a month); it isn't exact, but the API sends far less.
resource logs 'Microsoft.OperationalInsights/workspaces@2023-09-01' = if (monitoring) {
  name: '${name}-logs-${suffix}'
  location: location
  properties: {
    sku: {
      name: 'PerGB2018'
    }
    retentionInDays: 30
    workspaceCapping: {
      dailyQuotaGb: json('0.1')
    }
  }
}

resource insights 'Microsoft.Insights/components@2020-02-02' = if (monitoring) {
  name: '${name}-insights-${suffix}'
  location: location
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: logs.id
  }
}

resource web 'Microsoft.Web/staticSites@2024-04-01' = {
  name: '${name}-web-${suffix}'
  location: webLocation
  sku: {
    name: 'Free'
    tier: 'Free'
  }
  properties: {
    // Preview environments would share the one database: deploy from main only.
    stagingEnvironmentPolicy: 'Disabled'
    allowConfigFileUpdates: true
  }

  resource settings 'config' = {
    name: 'appsettings'
    properties: union(
      {
        // Connection Timeout is long because the database may be waking from auto-pause.
        // The password is double-quoted (inner quotes doubled), so ; ' and " in it can't break the string.
        ConnectionStrings__Rff: 'Server=tcp:${sql.properties.fullyQualifiedDomainName},1433;Database=${name};User ID=${sqlAppLogin};Password="${replace(sqlAppPassword, '"', '""')}";Encrypt=True;Connection Timeout=60'
      },
      reduce(range(0, length(adminEmails)), {}, (all, i) => union(all, { 'League__AdminEmails__${i}': adminEmails[i] })),
      reduce(range(0, length(agentTokenHashes)), {}, (all, i) => union(all, { 'League__AgentTokenHashes__${i}': agentTokenHashes[i] })),
      liveUpdates ? { ConnectionStrings__SignalR: live!.listKeys().primaryConnectionString } : {},
      // The Functions host sends requests, errors and warnings to Application Insights when this is set.
      monitoring ? { APPLICATIONINSIGHTS_CONNECTION_STRING: insights!.properties.ConnectionString } : {}
    )
  }
}

output webName string = web.name
output webUrl string = 'https://${web.properties.defaultHostname}'
output sqlServer string = sql.properties.fullyQualifiedDomainName
output databaseName string = name
