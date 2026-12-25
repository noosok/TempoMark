const { app, nativeImage } = require('electron');
const { writeFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');

app.whenReady().then(() => {
  const source = nativeImage.createFromPath(join(__dirname, '..', 'ui', 'app-icon.png'));
  if (source.isEmpty()) throw new Error('App icon image could not be loaded');
  const sizes = [16, 32, 48, 64, 128, 256];
  const frames = sizes.map(size => source.resize({ width: size, height: size, quality: 'best' }).toPNG());
  const header = Buffer.alloc(6 + sizes.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((size, index) => {
    const entry = 6 + index * 16;
    header[entry] = header[entry + 1] = size === 256 ? 0 : size;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(frames[index].length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += frames[index].length;
  });
  writeFileSync(join(__dirname, '..', 'ui', 'app-icon.ico'), Buffer.concat([header, ...frames]));
  const pwa = join(__dirname, '..', 'ui', 'pwa');
  mkdirSync(pwa, { recursive: true });
  for (const size of [192, 512]) writeFileSync(join(pwa, `icon-${size}.png`), source.resize({ width: size, height: size, quality: 'best' }).toPNG());
  console.log('App icon created: 16, 32, 48, 64, 128, 256 px');
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
