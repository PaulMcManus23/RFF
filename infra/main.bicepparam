using 'main.bicep'

// Secrets come from the pipeline's variable group (see docs/deploy.md), never from git.
param sqlAdminPassword = readEnvironmentVariable('RFF_SQL_ADMIN_PASSWORD')
param sqlAppPassword = readEnvironmentVariable('RFF_SQL_APP_PASSWORD')
param adminEmails = filter(split(readEnvironmentVariable('RFF_ADMIN_EMAILS', ''), ','), e => !empty(trim(e)))

// Only 64-character entries: an unset pipeline variable arrives as the literal '$(NAME)'.
param agentTokenHashes = map(
  filter(split(readEnvironmentVariable('RFF_AGENT_TOKEN_HASHES', ''), ','), h => length(trim(h)) == 64),
  h => toLower(trim(h))
)
