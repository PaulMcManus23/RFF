using 'main.bicep'

// Secrets come from the GitHub `production` environment (see docs/deploy.md), never from git.
param sqlAdminPassword = readEnvironmentVariable('RFF_SQL_ADMIN_PASSWORD', '')
param sqlAppPassword = readEnvironmentVariable('RFF_SQL_APP_PASSWORD', '')
param adminEmails = filter(split(readEnvironmentVariable('RFF_ADMIN_EMAILS', ''), ','), e => !empty(trim(e)))

// Set RFF_LIVE_UPDATES to false if the subscription already has its one Free SignalR Service.
param liveUpdates = toLower(readEnvironmentVariable('RFF_LIVE_UPDATES', 'true')) != 'false'

// cosmos unless it says otherwise, so a missing setting can't point RFF at a new, empty SQL database.
// sql and copying are the way back: see docs/deploy.md, Moving to Cosmos DB.
param store = empty(readEnvironmentVariable('RFF_STORE', '')) ? 'cosmos' : readEnvironmentVariable('RFF_STORE', '')

// Only 64-character entries, so a stray or truncated value never becomes a hash.
param agentTokenHashes = map(
  filter(split(readEnvironmentVariable('RFF_AGENT_TOKEN_HASHES', ''), ','), h => length(trim(h)) == 64),
  h => toLower(trim(h))
)
