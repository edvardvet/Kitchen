import { build } from 'esbuild';
import { copyFile } from 'node:fs/promises';

await build({
  stdin: {
    contents: "export * from 'three'; export { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';",
    resolveDir: process.cwd(),
  },
  bundle: true, minify: true, format: 'iife', globalName: 'THREE',
  outfile: 'dist/assets/three.min.js',
});
await copyFile('node_modules/three/LICENSE', 'dist/assets/three-LICENSE.txt');
