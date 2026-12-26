import type { StorybookConfig } from '@storybook/react-vite'

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  // The folders follow the app's own menu.
  storySorts: [
    {
      order: [
        'App',
        'Sign in',
        'Season',
        ['Ladder', 'Rounds', 'Enter scores', 'Finals', 'Draft'],
        'Coaches',
        ['My team', 'Lists', 'Money'],
        'League',
        ['History', 'Rules'],
        'Admin',
        ['Season setup', 'Coaches', 'Fixture', 'AFL players', 'Activity log'],
        'Components',
      ],
    },
  ],
  addons: ['@storybook/addon-themes', '@storybook/addon-a11y'],
  framework: {
    name: '@storybook/react-vite',
    // Without public/ (see vite.config.ts here): no league data in a Storybook build.
    options: { builder: { viteConfigPath: '.storybook/vite.config.ts' } },
  },
  core: { disableTelemetry: true },
  staticDirs: [{ from: '../public/images', to: '/images' }],
  async viteFinal(config) {
    // The TanStack Router file-route generator isn't needed for stories.
    config.plugins = (config.plugins ?? []).filter(
      (p) => !(p && typeof p === 'object' && 'name' in p && String(p.name).includes('tanstack'))
    )
    return config
  },
}
export default config
