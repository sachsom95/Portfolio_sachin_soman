// Copies the Cedar engine (wasm-bindgen "web" build) into public/cedar/ so the access lab can load it on demand.
import { copyFile, mkdir } from 'node:fs/promises';

const from = new URL('../node_modules/@cedar-policy/cedar-wasm/web/', import.meta.url);
const to = new URL('../public/cedar/', import.meta.url);
await mkdir(to, { recursive: true });
for (const file of ['cedar_wasm.js', 'cedar_wasm_bg.wasm']) await copyFile(new URL(file, from), new URL(file, to));
