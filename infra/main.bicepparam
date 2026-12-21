using 'main.bicep'

// Secrets come from the pipeline's variable group (see docs/deploy.md), never from git.
param sqlAdminPassword = readEnvironmentVariable('RFF_SQL_ADMIN_PASSWORD')
param sqlAppPassword = readEnvironmentVariable('RFF_SQL_APP_PASSWORD')
param adminEmails = filter(split(readEnvironmentVariable('RFF_ADMIN_EMAILS', ''), ','), e => !empty(trim(e)))
