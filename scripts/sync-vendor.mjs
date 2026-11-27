import { copyFile, mkdir } from 'node:fs/promises';

const files = {
  'three/build/three.module.js': 'three.module.js',
  'three/examples/jsm/controls/OrbitControls.js': 'OrbitControls.js',
  'three/examples/jsm/loaders/STLLoader.js': 'STLLoader.js',
  'three/LICENSE': 'THREE-LICENSE.txt',
  'gsap/dist/gsap.min.js': 'gsap.min.js',
  'gsap/README.md': 'GSAP-README.md',
};
await mkdir('public/vendor', { recursive: true });
for (const [source, target] of Object.entries(files)) {
  await copyFile(`node_modules/${source}`, `public/vendor/${target}`);
}
console.log('Local Three.js and GSAP assets ready.');
