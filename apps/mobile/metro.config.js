// Metro config. SDK 58 detects npm workspaces automatically, so @khata/core resolves from the repo root.
// If it ever fails to resolve, add watchFolders: [repoRoot] and resolver.nodeModulesPaths (docs/LIBRARY_NOTES.md).
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
