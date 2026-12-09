#!/usr/bin/env node
/*
 * Cross-platform Jest launcher.
 *
 * Node.js >= 22 exposes a `localStorage` global, but jest-environment-node
 * (Jest 29) tries to initialize it and throws
 *   SecurityError: Cannot initialize local storage without a `--localstorage-file` path
 * unless the process is started with that flag. The flag does not exist on
 * Node.js 20 (the version used in CI), so it cannot be added unconditionally.
 *
 * This wrapper only injects the flag when the running Node.js supports it,
 * keeping `npm test` portable between local (Node 25) and CI (Node 20).
 */
const { spawnSync } = require('child_process');
const os = require('os');
const path = require('path');

const nodeArgs = [];
if (process.allowedNodeEnvironmentFlags.has('--localstorage-file')) {
  nodeArgs.push(`--localstorage-file=${path.join(os.tmpdir(), 'flexy-hrms-jest-localstorage')}`);
}

const jestBin = require.resolve('jest/bin/jest');
const result = spawnSync(process.execPath, [...nodeArgs, jestBin, ...process.argv.slice(2)], {
  stdio: 'inherit',
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}

process.exit(result.status === null ? 1 : result.status);
