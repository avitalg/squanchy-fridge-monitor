import fs from 'node:fs';
import path from 'node:path';
import { sampleUploads } from '../src/server/seed/sampleFiles.ts';

const outDir = path.join(import.meta.dirname, '..', 'sample-data');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir);
sampleUploads().forEach((file) => {
  fs.writeFileSync(path.join(outDir, file.name), file.content);
});
console.log(`Wrote ${fs.readdirSync(outDir).length} logger files to ${outDir}`);
