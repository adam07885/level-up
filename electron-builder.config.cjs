// Windows installer. The product name and identifiers come from branding.json.
const branding = require('./branding.json')

/** @type {import('electron-builder').Configuration} */
module.exports = {
  appId: branding.appId,
  productName: branding.productName,
  directories: { output: 'release', buildResources: 'build' },
  // Every library is bundled into dist/ at build time, so no node_modules folder is shipped.
  files: ['dist/**/*', 'build/icon.ico', 'package.json'],
  asar: true,
  npmRebuild: false,
  electronLanguages: ['fr', 'en-US', 'en-GB'],
  win: {
    target: [{ target: 'nsis', arch: ['x64'] }],
    icon: 'build/icon.ico',
    executableName: branding.executableName,
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: branding.productName,
    uninstallDisplayName: `${branding.productName} \${version}`,
    // Updating or uninstalling never deletes the user's data folder.
    deleteAppDataOnUninstall: false,
    installerLanguages: ['fr_FR', 'en_US'],
    artifactName: `${branding.executableName}-Setup-\${version}.\${ext}`,
  },
}
