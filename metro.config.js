// Learn more: https://docs.expo.dev/guides/customizing-metro
const path = require('node:path');

const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const WEBCRYPTO_SHIM = path.resolve(__dirname, 'shims/webcrypto-react-native.js');

const defaultResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // See shims/webcrypto-react-native.js for why this redirect exists.
  if (moduleName === 'isomorphic-webcrypto/src/react-native') {
    return { type: 'sourceFile', filePath: WEBCRYPTO_SHIM };
  }
  if (defaultResolveRequest) {
    return defaultResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
