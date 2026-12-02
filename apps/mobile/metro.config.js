const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Watch monorepo workspace packages
config.watchFolders = [monorepoRoot];

// Let Metro resolve packages within the monorepo
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

const WORKSPACE_SUBPATH_MAP = {
  '@finvault/ui/theme': path.resolve(monorepoRoot, 'packages/ui/src/theme/tokens.ts'),
  '@finvault/ui/motion': path.resolve(monorepoRoot, 'packages/ui/src/motion/tokens.ts'),
  '@finvault/ui/tokens': path.resolve(monorepoRoot, 'packages/ui/src/tokens.ts'),
  '@finvault/ui/currency': path.resolve(monorepoRoot, 'packages/ui/src/utils/currency.ts'),
  '@finvault/ui/money': path.resolve(monorepoRoot, 'packages/ui/src/utils/money.ts'),
  '@finvault/ui/geometry': path.resolve(monorepoRoot, 'packages/ui/src/primitives/geometry.ts'),
  '@finvault/sync-engine/liquidity': path.resolve(
    monorepoRoot,
    'packages/sync-engine/src/calculators/liquidity.ts'
  ),
  '@finvault/sync-engine/splits': path.resolve(
    monorepoRoot,
    'packages/sync-engine/src/calculators/splits.ts'
  ),
};

// Intercept Node.js built-ins and workspace subpath exports cleanly in React Native bundle
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'node:sqlite' || moduleName === 'sqlite') {
    return {
      filePath: path.resolve(projectRoot, 'src/shims/node-sqlite-shim.js'),
      type: 'sourceFile',
    };
  }
  if (WORKSPACE_SUBPATH_MAP[moduleName]) {
    return {
      filePath: WORKSPACE_SUBPATH_MAP[moduleName],
      type: 'sourceFile',
    };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
