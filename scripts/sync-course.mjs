// Copies the built Caretaker course (its dist/ folder) into public/learn/cedar/.
// Usage: node scripts/sync-course.mjs path/to/course/dist
import { cp, rm, stat } from 'node:fs/promises';

const source = process.argv[2];
if (!source || !(await stat(`${source}/index.html`).catch(() => null))) throw new Error('Pass the built course folder (it must contain index.html)');
const target = new URL('../public/learn/cedar/', import.meta.url);
await rm(target, { recursive: true, force: true });
await cp(source, target, { recursive: true, filter: path => !path.endsWith('.DS_Store') && !path.endsWith('build-info.json') });
console.log('Copied the course into public/learn/cedar/');
