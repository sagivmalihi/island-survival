// The four-legged family: one file per species in species/ (lowercase name, the spec as
// its default export), found by listing that folder, so adding a species is adding a
// file. `--wolf` writes IslandWolf.glb, `--all` (the default) writes every species, and
// `--out <dir>` picks the folder (default: the current directory, so without it run this in
// an empty one). Each GLB carries its own skeleton and clips (ANIMALS.md). This file is the
// only writer: preview.js and verify.js call write() below. The upright cast comes from
// dragon.js.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { animal } from './quadruped.js';

const folder = new URL('./species/', import.meta.url);

// File name (without .js) to spec, sorted by name. A spec's name is its file name with a
// capital first letter: species/wolf.js exports { name: 'Wolf', ... } -> IslandWolf.glb.
export const files = fs
  .readdirSync(folder)
  .filter((f) => f.endsWith('.js'))
  .map((f) => f.slice(0, -3))
  .sort();

// Load species on demand, so one half-built file does not stop the others.
export async function species(file) {
  if (!files.includes(file)) throw new Error(`No species/${file}.js. Species: ${files.join(', ')}`);
  const spec = (await import(new URL(file + '.js', folder).href)).default;
  if (!spec || spec.name?.toLowerCase() !== file)
    throw new Error(
      `species/${file}.js must export default a spec named '${file[0].toUpperCase()}${file.slice(1)}'`,
    );
  return spec;
}

globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};

// Build one species and write Island<Name>.glb into `dir`. Returns the file and a report.
export async function write(file, dir = '.') {
  const { skin, clips } = animal(await species(file));
  const out = await new GLTFExporter().parseAsync(skin, { binary: true, animations: clips });
  const path = `${dir}/${skin.name}.glb`;
  fs.writeFileSync(path, Buffer.from(out));
  const reach = clips
    .map((c) => `${c.name} ${c.stretch.toFixed(2)} (down ${c.ground.toFixed(2)})`)
    .join(', ');
  return {
    path,
    text:
      `${skin.name}.glb: ${skin.geometry.index.count / 3} triangles; leg reach ${reach}\n` +
      (process.env.REACH ? clips.map((c) => `  ${c.name}: ${c.reach.join(' ')}\n`).join('') : ''),
  };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const asked = process.argv.slice(2);
  const at = asked.indexOf('--out');
  const dir = at < 0 ? '.' : asked[at + 1];
  if (!dir || dir.startsWith('--')) throw new Error('--out needs a folder: --out <dir>');
  if (at >= 0) {
    asked.splice(at, 2);
    fs.mkdirSync(dir, { recursive: true });
  }
  const selected = !asked.length || asked.includes('--all') ? files : asked.map((a) => a.replace(/^--/, ''));
  for (const file of selected) process.stdout.write((await write(file, dir)).text);
}
