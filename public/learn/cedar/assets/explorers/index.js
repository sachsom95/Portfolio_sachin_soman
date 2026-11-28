// Explorer loader: finds [data-explorer] elements and loads the matching module lazily.
const base = new URL('.', import.meta.url);
const els = document.querySelectorAll('.explorer[data-explorer]');
for (const el of els) {
  const name = el.dataset.explorer;
  import(new URL(`${name}.js`, base).href)
    .then((mod) => mod.mount(el, { preset: el.dataset.preset || '', assets: new URL('../', base).href }))
    .catch((err) => {
      console.error(err);
      el.innerHTML = `<div class="explorer-loading">This explorer could not load (${String(err.message || err).replace(/</g, '&lt;')}). If you opened the building from a file, run <code>npm run serve</code> in <code>course/</code> instead.</div>`;
    });
}
