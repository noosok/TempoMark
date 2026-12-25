// Preserve Linux execute permissions even when the app is packaged on Windows.
const tar = require('tar');
const path = require('node:path');
const { version } = require('../package.json');

const name = `TempoMark-${version}-linux-x64`;
const executableFiles = new Set(['tempomark', 'chrome-sandbox', 'chrome_crashpad_handler']);
tar.create({
  file: path.resolve('release', name + '.tar.gz'),
  cwd: path.resolve('release/linux-unpacked'),
  prefix: name,
  gzip: true,
  portable: true,
  onWriteEntry(entry) {
    const executable = entry.type === 'Directory' || executableFiles.has(path.basename(entry.path));
    entry.stat.mode = executable ? 0o755 : 0o644;
  },
}, ['.']).then(() => console.log(`Created release/${name}.tar.gz`)).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
