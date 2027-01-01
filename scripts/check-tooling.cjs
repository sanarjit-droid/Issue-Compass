// Check the installed package seen by each Forge consumer, including after npm ci.
const fs = require('node:fs');
const path = require('node:path');
const {createRequire} = require('node:module');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const cli = 'node_modules/@forge/cli';
const key = cli + '/node_modules/cross-spawn';
const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const lock = read('package-lock.json').packages;
const cacheKey = cli + '/node_modules/http-cache-semantics';
const cacheConsumer = createRequire(path.join(root, cli, 'node_modules/cacheable-request/package.json'));
assert.equal(lock[cacheKey].version, '4.3.0');
assert.equal(cacheConsumer('http-cache-semantics/package.json').version,'4.3.0','Check CLI shrinkwrap after reinstall');
assert.equal(cacheConsumer.resolve('http-cache-semantics/package.json'),path.join(root,cacheKey,'package.json'));
const target = '7.1.2';
const digest = 'sha512-8BPK2r+sKWC8sDinRwLwrFMq2lXTBBwzYYEB9LiCznfMurOi4FOvQflq3XOLGG+HPdMSVpe+k/s96+AtDEOgPg==';
assert.equal(lock[key].integrity, digest, 'Check cross-spawn integrity in the project lock');
assert.equal(lock[key].version, target);
assert.equal(read(cli+'/package.json').version,'16.2.0');
const checks = Object.keys(lock).filter(k => lock[k].dependencies?.['cross-spawn']);
assert.equal(checks.length, 3, 'Review changed dependency tree');
const semver = createRequire(path.join(root,cli,'package.json'))('semver');
for(const consumer of checks) {
  const req = createRequire(path.join(root, consumer, 'package.json'));
  const actual = req.resolve('cross-spawn/package.json');
  const version = req('cross-spawn/package.json').version;
  console.log(consumer,'resolves',version);
  assert.equal(actual, path.join(root,key,'package.json'));
  assert.equal(version,target,'Unexpected installed version. Stop before running Forge.');
  assert(semver.satisfies(version, read(consumer+'/package.json').dependencies['cross-spawn']));
}
const spawn = createRequire(path.join(root,cli,'package.json'))('cross-spawn');
const probe = spawn.sync(process.execPath,['--version'],{encoding:'utf8'});
assert.equal(probe.status,0);
assert.equal(probe.stdout.trim(),process.version);
console.log('Forge tool dependencies and local Node process check passed.');
