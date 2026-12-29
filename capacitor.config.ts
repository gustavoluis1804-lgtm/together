// Together — preparação para Android/iOS via Capacitor.
// Para gerar os projetos nativos:
//   npm install @capacitor/core @capacitor/cli
//   npm run build
//   npx cap add android
//   npx cap add ios
//   npx cap sync

const config = {
  appId: 'app.together',
  appName: 'Together',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 800,
      backgroundColor: '#080B12',
    },
  },
}

export default config
