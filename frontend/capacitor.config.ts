import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.antonio.bodydashboard',
  appName: 'Body Dashboard',
  webDir: 'dist-app',
  // Logged plugin calls would put the sync token and health data in the phone's log.
  loggingBehavior: 'none',
  plugins: { CapacitorSQLite: { androidIsEncryption: false } },
}

export default config
