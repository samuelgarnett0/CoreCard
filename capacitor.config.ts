import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.corecard.app',
  appName: 'CoreCard',
  webDir: 'dist',
  backgroundColor: '#070914',
  android: {
    backgroundColor: '#070914',
  },
  plugins: {
    SystemBars: {
      // edge-to-edge with correct safe-area values injected as CSS variables
      insetsHandling: 'css',
      style: 'DARK',
    },
  },
}

export default config
