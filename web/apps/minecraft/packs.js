// Resource Packs (Minecraft): ▣ Build: single-feature packs made on this phone from Mojang's own vanilla textures
// (coloured netherite, vivid ores, ore outlines, lush nature colours, clear glass, a clear pumpkin view, no Nether
// fog on Bedrock), alone or together in one pack, ★ Favourites in one tap; a Java .zip or a Bedrock .mcpack.
// ★ Popular (Java): well-known packs from Modrinth, for your game version, downloaded from Modrinth itself;
// Bedrock: where to find its packs. packs-core.js has the rules.
import { css, el, fill, store } from '../../lib/dom.js';
import { createZip } from '../../lib/zip.js';
import { icon } from '../../lib/icon.js';
import { downloadBlob, canShareFiles, shareFiles } from '../../lib/files.js';
import { sample, texture, png, bytes, enc, packIcon } from './packs-io.js';
import { makerView } from './maker.js';
import { JAVA_ROOT, JAVA_RANGE, FEATURES, FAVOURITES, EXTRAS, POPULAR, BEDROCK_LINKS, NETHERITE_COLORS, NETHER_BIOMES, jobs, apply, javaMeta, bedrockManifest, noFogFiles, packName, fileName, pickVersion } from './packs-core.js';

css(new URL('./packs.css', import.meta.url));
const KEY = 'cc.mcpacks'; const MR = 'https://api.modrinth.com/v2';
const FALLBACK_VERSIONS = ['26.3', '26.2', '26.1.2', '1.21.11', '1.21.10', '1.21.9', '1.21.8', '1.21.7', '1.21.6', '1.21.5', '1.21.4', '1.21.3', '1.21.2', '1.21.1', '1.21'];

export function mount(host) {
  const st = { edition: 'java', version: '', features: [...FAVOURITES], hue: 'blue', together: true, ...(store.json(KEY, null) ?? {}) };
  const save = () => store.set(KEY, JSON.stringify(st));
  let tab = 'build'; let busy = ''; let err = ''; let built = []; let versions = store.json('cc.mcpacks.versions', null)?.list ?? FALLBACK_VERSIONS; let alive = true; let maker = null;
  const projects = new Map(); const asked = new Set(); const fits = new Map(); const icons = new Map(); let search = ''; let found = null;
  const root = el('div', { class: 'mp' }); host.append(root);
  if (!st.version) st.version = versions[0];
  const avail = () => FEATURES.filter((f) => f.editions.includes(st.edition));

  // ---- ▣ Build ----
  async function build(list) {
    const feats = list.filter((f) => avail().some((x) => x.id === f)); if (!feats.length) return;
    busy = 'Fetching Mojang\'s textures…'; err = ''; built = []; draw();
    try {
      const hue = NETHERITE_COLORS.find((c) => c[0] === st.hue) ?? NETHERITE_COLORS[0];
      const groups = st.together ? [feats] : feats.map((f) => [f]);
      for (const g of groups) {
        const name = packName(g, hue[1]); const files = []; const java = st.edition === 'java';
        const todo = jobs(g, { netheriteHue: hue[2] }); let n = 0;
        for (const j of todo) {
          const bmp = await texture(j.src); const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(bmp, 0, 0); const img = ctx.getImageData(0, 0, c.width, c.height); apply(img, j.job); ctx.putImageData(img, 0, 0);
          const data = await bytes(await png(c));
          for (const out of java ? j.java.map((p) => `${JAVA_ROOT}${p}.png`) : [`textures/${j.src}.png`]) files.push({ name: out, bytes: data });
          n++; busy = `Building ${name}… ${Math.round((n / todo.length) * 100)}%`; const b = root.querySelector('.mp-busy'); if (b) b.textContent = busy;
        }
        if (g.includes('nofog') && !java) {
          const vanilla = {}; for (const [id] of NETHER_BIOMES) { try { vanilla[id] = await (await sample(`biomes/${id}.client_biome.json`)).json(); } catch { /* older files only */ } }
          for (const f of noFogFiles(vanilla)) files.push({ name: f.name, bytes: enc(f.text) });
        }
        const desc = `${g.map((f) => FEATURES.find((x) => x.id === f)?.name).join(', ')}. Made with Command from Mojang's textures.`;
        const color = g.includes('netherite') ? `hsl(${hue[2]} 60% 45%)` : g.includes('lush') ? '#2f9e44' : g.includes('vivid') || g.includes('outline') ? '#22b8cf' : '#868e96';
        files.push(java ? { name: 'pack.mcmeta', bytes: enc(javaMeta(desc)) } : { name: 'manifest.json', bytes: enc(bedrockManifest(name, desc)) });
        files.push({ name: java ? 'pack.png' : 'pack_icon.png', bytes: await packIcon(color) });
        const blob = new Blob([createZip(files)], { type: java ? 'application/zip' : 'application/octet-stream' });
        built.push({ name, file: fileName(name, st.edition), blob, count: todo.length });
      }
      busy = '';
    } catch (e) { busy = ''; err = navigator.onLine === false ? 'You\'re offline: the first build of a pack needs a connection, to fetch Mojang\'s textures.' : `Couldn't build it: ${e.message}`; }
    if (alive) draw();
  }
  const asFile = (b) => new File([b.blob], b.file, { type: b.blob.type });
  const open = async (b) => { try { await shareFiles([asFile(b)], b.name); } catch { /* cancelled */ } };

  function buildTab() {
    const list = avail(); const java = st.edition === 'java';
    return [
      el('section', { class: 'card mp-build', 'aria-label': 'Build a pack' },
        el('div', { class: 'mp-fav' }, el('div', {}, el('strong', { text: '★ Favourites' }), el('p', { class: 'small muted', text: java ? 'Vivid ores, lush nature colours, clear glass and a clear pumpkin view in one pack, plus brighter caves and no fog from Modrinth beside it.' : 'Vivid ores, lush nature colours, clear glass, a clear pumpkin view and no Nether fog, in one pack.' })),
          el('button', { type: 'button', class: 'btn primary', disabled: !!busy, onclick: () => { st.features = [...FAVOURITES]; st.together = true; save(); build(FAVOURITES); } }, icon('download', { size: 16 }), ' Build Favourites')),
        el('h3', { text: 'Or choose' }),
        el('ul', { class: 'mp-feats' }, list.map((f) => el('li', {}, el('label', { class: 'mp-feat' },
          el('input', { type: 'checkbox', checked: st.features.includes(f.id) ? true : null, 'aria-label': f.name, onchange: (e) => { st.features = e.target.checked ? [...new Set([...st.features, f.id])] : st.features.filter((x) => x !== f.id); save(); draw(); } }),
          el('span', {}, el('strong', { text: f.name }), el('span', { class: 'small muted', text: f.what }))),
          f.id === 'netherite' && st.features.includes('netherite') ? el('div', { class: 'mp-hues', role: 'radiogroup', 'aria-label': 'Netherite colour' }, NETHERITE_COLORS.map(([id, label, h]) => { const b = el('button', { type: 'button', role: 'radio', 'aria-checked': String(st.hue === id), class: `mp-hue${st.hue === id ? ' on' : ''}`, 'aria-label': label, title: label, onclick: () => { st.hue = id; save(); draw(); } }); b.style.setProperty('--h', String(h)); return b; })) : null))),
        el('label', { class: 'mp-together' }, el('input', { type: 'checkbox', checked: st.together ? true : null, 'aria-label': 'All in one pack', onchange: (e) => { st.together = e.target.checked; save(); } }), ' All in one pack (else one pack each)'),
        el('button', { type: 'button', class: 'btn primary', disabled: !!busy || !st.features.some((f) => list.some((x) => x.id === f)), onclick: () => build(st.features) }, icon('download', { size: 16 }), ` Build ${java ? 'Java' : 'Bedrock'} pack${st.together || st.features.length < 2 ? '' : 's'}`),
        busy ? el('p', { class: 'small mp-busy', role: 'status', text: busy }) : null,
        err ? el('p', { class: 'small warn-text', role: 'alert', text: err }) : null,
        built.length ? el('div', { class: 'mp-built', role: 'status' }, built.map((b) => el('div', { class: 'mp-file' }, el('span', {}, el('strong', { text: b.file }), el('span', { class: 'small muted', text: `${b.count} textures · ${Math.round(b.blob.size / 1024)} KB` })),
          el('span', { class: 'mp-filebtns' }, el('button', { type: 'button', class: 'btn small-btn', onclick: () => downloadBlob(b.blob, b.file) }, icon('download', { size: 14 }), ' Save'),
            !java && canShareFiles([asFile(b)]) ? el('button', { type: 'button', class: 'btn small-btn primary', onclick: () => open(b) }, 'Open in Minecraft') : null))),
          el('p', { class: 'small muted', text: java ? `Put it in your resourcepacks folder (Options → Resource Packs → Open Pack Folder), then move it to Selected. Made for ${JAVA_RANGE}.` : 'Open the .mcpack with Minecraft to import it, then turn it on in Settings → Global Resources (or a world\'s Resource Packs).' })) : null,
        java && built.length ? extrasCard() : null),
      el('p', { class: 'small muted mp-note', text: 'Packs are made on this phone from Mojang\'s own vanilla textures (their public bedrock-samples), fetched the first time and kept here for building offline after. Nothing of anyone else\'s is copied.' }),
      !java ? el('p', { class: 'small muted mp-note', text: 'Brighter caves on Bedrock: a resource pack can\'t really change the light (Bedrock has no lightmap texture to change), so turn Brightness up to 100% in Settings → Video; Vivid ores and Ore outlines help most in the dark.' }) : null,
    ];
  }
  function extrasCard() {
    return el('div', { class: 'mp-extras' }, el('strong', { text: 'Also for Java (from Modrinth)' }), el('p', { class: 'small muted', text: `Brightness and fog need the game's shaders changed, version by version, so these come from their makers on Modrinth, for ${st.version}.` }),
      Object.values(EXTRAS).map(([slug, label]) => modrinthRow(slug, label)));
  }

  // ---- ★ Popular (Modrinth, Java) ----
  async function loadVersions() {
    const c = store.json('cc.mcpacks.versions', null); if (c && Date.now() - c.at < 86400000) return;
    try { const r = await (await fetch(`${MR}/tag/game_version`)).json(); versions = r.filter((v) => v.version_type === 'release').map((v) => v.version).slice(0, 30); store.set('cc.mcpacks.versions', JSON.stringify({ at: Date.now(), list: versions })); if (!versions.includes(st.version)) st.version = versions[0]; if (alive) draw(); } catch { /* the list we had */ }
  }
  async function loadProjects(slugs) {
    // (Each asked for once: one Modrinth doesn't have isn't asked for again on every redraw.)
    const want = slugs.filter((s) => !asked.has(s)); if (!want.length) return; for (const s2 of want) asked.add(s2);
    // (Icons straight from Modrinth's image server, the one outside image source the app allows.)
    try { const r = await (await fetch(`${MR}/projects?ids=${encodeURIComponent(JSON.stringify(want))}`)).json(); for (const p of r) { projects.set(p.slug, p); if (/^https:\/\/cdn\.modrinth\.com\//.test(p.icon_url ?? '')) icons.set(p.slug, p.icon_url); } } catch (e) { err = `Couldn't reach Modrinth: ${e.message}`; }
    if (alive) draw();
  }
  async function fit(slug) {
    const k = `${slug}@${st.version}`; if (fits.has(k)) return; fits.set(k, 'loading');
    try { const r = await (await fetch(`${MR}/project/${slug}/version?game_versions=${encodeURIComponent(JSON.stringify([st.version]))}`)).json(); fits.set(k, pickVersion(r, st.version)); } catch { fits.set(k, 'error'); }
    if (alive) draw();
  }
  function modrinthRow(slug, label = '', needs = '') {
    const p = projects.get(slug); const f = fits.get(`${slug}@${st.version}`); if (f === undefined) fit(slug); if (!p) loadProjects([slug]);
    const pic = icons.get(slug) ? el('img', { class: 'mp-pic', src: icons.get(slug), alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : el('span', { class: 'mp-pic', 'aria-hidden': 'true' });
    return el('div', { class: 'mp-row' }, pic,
      el('span', { class: 'mp-rowtext' }, el('strong', { text: p?.title || label || slug }), el('span', { class: 'small muted', text: p?.description ?? '' }),
        el('span', { class: 'small muted mp-meta', text: [p ? `${(p.downloads / 1e6 >= 1 ? `${(p.downloads / 1e6).toFixed(1)}M` : `${Math.round(p.downloads / 1000)}k`)} downloads` : '', needs ? `Needs ${needs}` : ''].filter(Boolean).join(' · ') })),
      f && typeof f === 'object' ? el('a', { class: 'btn small-btn', href: f.url, download: f.file, rel: 'noopener', 'aria-label': `Download ${p?.title ?? slug} for ${st.version}` }, icon('download', { size: 14 }), ` ${Math.max(1, Math.round(f.size / 1024 / 1024))} MB`)
        : el('span', { class: 'small muted mp-nofit', text: f === 'loading' ? '…' : f === 'error' ? 'Offline' : `Not for ${st.version}` }),
      el('a', { class: 'mp-link small', href: `https://modrinth.com/resourcepack/${slug}`, target: '_blank', rel: 'noopener noreferrer', text: 'Page' }));
  }
  function popularTab() {
    if (st.edition === 'bedrock') return [el('section', { class: 'card', 'aria-label': 'Bedrock packs' }, el('h3', { text: 'Bedrock packs' }), el('p', { class: 'small muted', text: 'Modrinth, where most popular packs live, is Java only. For Bedrock:' }),
      el('ul', { class: 'mp-links' }, BEDROCK_LINKS.map(([n, url, what]) => el('li', {}, el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', text: n }), el('span', { class: 'small muted', text: what })))),
      el('p', { class: 'small muted', text: 'And ▣ Build makes the single-feature packs for Bedrock here.' }))];
    loadProjects(POPULAR.map(([s]) => s));
    const q = el('input', { type: 'search', class: 'mp-search', value: search, placeholder: 'Search Modrinth\'s resource packs', 'aria-label': 'Search resource packs' });
    q.addEventListener('keydown', async (e) => { if (e.key !== 'Enter') return; search = q.value.trim(); if (!search) { found = null; draw(); return; }
      found = 'loading'; draw(); try { const r = await (await fetch(`${MR}/search?query=${encodeURIComponent(search)}&limit=12&facets=${encodeURIComponent(JSON.stringify([['project_type:resourcepack'], [`versions:${st.version}`]]))}`)).json(); found = r.hits.map((h) => h.slug); await loadProjects(found); } catch { found = []; } draw(); });
    const groups = [...new Set(POPULAR.map((p) => p[1]))];
    return [
      el('section', { class: 'card mp-pop', 'aria-label': 'Popular packs' }, q,
        found ? el('div', {}, el('h3', { text: `Found for ${st.version}` }), found === 'loading' ? el('p', { class: 'small muted', text: 'Searching…' }) : found.length ? found.map((s) => modrinthRow(s)) : el('p', { class: 'small muted', text: 'Nothing found.' })) : null,
        groups.map((g) => el('div', { class: 'mp-group' }, el('h3', { text: g }), POPULAR.filter((p) => p[1] === g).map(([s, , needs]) => modrinthRow(s, '', needs ?? ''))))),
      el('p', { class: 'small muted mp-note', text: 'From Modrinth, downloaded from Modrinth itself (each pack is its maker\'s; their licences apply). Put a pack in your resourcepacks folder, then turn it on in Options → Resource Packs.' }),
    ];
  }

  function draw() {
    fill(root,
      el('div', { class: 'mp-top' },
        el('div', { class: 'segmented mp-ed', role: 'tablist', 'aria-label': 'Edition' }, [['java', 'Java'], ['bedrock', 'Bedrock']].map(([id, label]) => el('button', { type: 'button', role: 'tab', class: `seg${st.edition === id ? ' active' : ''}`, 'aria-selected': String(st.edition === id), text: label, onclick: () => { st.edition = id; built = []; save(); draw(); maker?.redraw?.(); } }))),
        st.edition === 'java' ? el('label', { class: 'mp-ver' }, 'Version ', el('select', { 'aria-label': 'Game version', onchange: (e) => { st.version = e.target.value; save(); draw(); } }, versions.map((v) => el('option', { value: v, selected: v === st.version }, v)))) : null),
      el('div', { class: 'segmented mp-tabs', role: 'tablist', 'aria-label': 'Packs' }, [['build', 'Build a pack'], ['make', 'Make your own'], ['popular', st.edition === 'java' ? 'Popular' : 'Find packs']].map(([id, label]) => el('button', { type: 'button', role: 'tab', class: `seg${tab === id ? ' active' : ''}`, 'aria-selected': String(tab === id), text: label, onclick: () => { tab = id; draw(); } }))),
      ...(tab === 'build' ? buildTab() : tab === 'make' ? [maker ??= makerView({ edition: () => st.edition })] : popularTab()));
  }
  draw(); loadVersions();
  return () => { alive = false; maker?.cleanup?.(); };
}
