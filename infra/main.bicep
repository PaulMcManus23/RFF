// RFF in Azure, as cheaply as it goes:
//  - Static Web Apps Free: the PWA, sign-in, and the API as managed .NET isolated Functions
//  - Azure Cosmos DB free tier: 1,000 request units a second and 25 GB, free for good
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

@description('Sign-ins that are admins in every season (needed to link the first coaches). Kept out of git: pass them from the pipeline.')
param adminEmails array = []

@description('SHA-256 hashes (hex) of the API tokens Claude uses through rff-mcp. Make one with `rff agent-token`; the token itself is never stored.')
param agentTokenHashes array = []

@description('Live updates through Azure SignalR Service Free. A subscription can have only one Free SignalR Service: set false if yours already has one, and the app polls instead.')
param liveUpdates bool = true

@description('A domain of your own for the site, such as rff.example.com. Its CNAME record must already point at the site: Azure checks it on every deploy. Empty: only the azurestaticapps.net address.')
param customDomain string = ''

@description('API requests and errors in Application Insights. False: no monitoring resources.')
param monitoring bool = true

var suffix = uniqueString(resourceGroup().id)

// The free tier is chosen when the account is made, and a subscription can have only one. The limit on
// throughput means it can't grow past what's free. Strong consistency: an app that hears a season has
// changed must read the change, whichever copy of the API answers.
resource cosmos 'Microsoft.DocumentDB/databaseAccounts@2024-11-15' = {
  name: '${name}-cosmos-${suffix}'
  location: location
  kind: 'GlobalDocumentDB'
  properties: {
    databaseAccountOfferType: 'Standard'
    enableFreeTier: true
    capacity: {
      totalThroughputLimit: 1000
    }
    locations: [
      { locationName: location, failoverPriority: 0, isZoneRedundant: false }
    ]
    consistencyPolicy: {
      defaultConsistencyLevel: 'Strong'
    }
    // Restores to any second of the last 7 days. This tier has no storage charge (a restore does).
    backupPolicy: {
      type: 'Continuous'
      continuousModeProperties: {
        tier: 'Continuous7Days'
      }
    }
    minimalTlsVersion: 'Tls12'
    // Unused allowance from quiet minutes covers a busy one.
    enableBurstCapacity: true
    // The API's key reads and writes items. It can't delete the container.
    disableKeyBasedMetadataWriteAccess: true
  }

  resource database 'sqlDatabases' = {
    name: name
    properties: {
      resource: {
        id: name
      }
    }

    resource league 'containers' = {
      name: 'league'
      properties: {
        resource: {
          id: 'league'
          partitionKey: {
            kind: 'Hash'
            paths: ['/pk']
          }
          // Only what queries filter on, the same as CosmosServices.cs: indexing the rest would make every save dearer.
          indexingPolicy: {
            indexingMode: 'consistent'
            includedPaths: [
              { path: '/pk/?' }
              { path: '/type/?' }
            ]
            excludedPaths: [
              { path: '/*' }
            ]
          }
        }
        options: {
          throughput: 1000
        }
      }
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
    // Browsers connect from the site only, at either of its addresses.
    cors: {
      allowedOrigins: concat(
        ['https://${web.properties.defaultHostname}'],
        empty(customDomain) ? [] : ['https://${customDomain}']
      )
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

  // Azure makes and renews the certificate. The azurestaticapps.net address keeps working.
  resource domain 'customDomains' = if (!empty(customDomain)) {
    name: empty(customDomain) ? 'none' : customDomain
    properties: {
      validationMethod: 'cname-delegation'
    }
  }

  resource settings 'config' = {
    name: 'appsettings'
    properties: union(
      {
        ConnectionStrings__Cosmos: 'AccountEndpoint=${cosmos.properties.documentEndpoint};AccountKey=${cosmos.listKeys().primaryMasterKey};'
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
output webUrl string = 'https://${empty(customDomain) ? web.properties.defaultHostname : customDomain}'
output cosmosName string = cosmos.name
