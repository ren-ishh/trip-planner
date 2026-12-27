const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
// Browser SQLite needs the SDK's WebAssembly binary and SharedArrayBuffer.
// Native bundles keep their existing resolver and runtime.
if (!config.resolver.assetExts.includes('wasm')) config.resolver.assetExts.push('wasm');
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  return middleware(req, res, next);
};
module.exports = config;
