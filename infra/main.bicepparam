using 'main.bicep'

// Secrets come from the GitHub `production` environment (see docs/deploy.md), never from git.
param adminEmails = filter(split(readEnvironmentVariable('RFF_ADMIN_EMAILS', ''), ','), e => !empty(trim(e)))

// Set RFF_LIVE_UPDATES to false if the subscription already has its one Free SignalR Service.
param liveUpdates = toLower(readEnvironmentVariable('RFF_LIVE_UPDATES', 'true')) != 'false'

// The site's own domain, if it has one: see docs/deploy.md, A domain of your own.
param customDomain = toLower(trim(readEnvironmentVariable('RFF_CUSTOM_DOMAIN', '')))

// Only 64-character entries, so a stray or truncated value never becomes a hash.
param agentTokenHashes = map(
  filter(split(readEnvironmentVariable('RFF_AGENT_TOKEN_HASHES', ''), ','), h => length(trim(h)) == 64),
  h => toLower(trim(h))
)
