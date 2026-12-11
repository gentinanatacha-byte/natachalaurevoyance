// Serveur d'essai : sert l'interface et l'API, avec un FAUX GitHub alimenté par une
// copie en mémoire des deux dépôts locaux. Rien n'est jamais envoyé à GitHub.
// Usage : node test/serveur-local.mjs   puis ouvrir http://localhost:8787
import { createServer } from 'node:http';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { routerApi } from '../src/index.js';
import { versBase64, depuisBase64 } from '../src/github.js';
import { SITES } from '../src/sites.js';

const RACINE = join(import.meta.dirname, '..');
const DEPOTS = {
  [SITES.voyance.depot]: join(RACINE, '..'),
  [SITES.events.depot]: join(RACINE, '..', '..', 'tarot-events'),
};
const memoire = {}; // "depot:chemin" -> contenu (texte ou base64 pour les images)
const ecritures = [];

// Réglages d'essai : REGLAGES_VOYANCE=/chemin/reglages.yml (idem REGLAGES_EVENTS),
// pour tester l'écran Réglages avant que le fichier n'existe sur le site.
for (const [variable, site] of [['REGLAGES_VOYANCE', SITES.voyance], ['REGLAGES_EVENTS', SITES.events]]) {
  if (process.env[variable]) memoire[`${site.depot}:${site.reglages.fichier}`] = readFileSync(process.env[variable], 'utf8');
}

function lireLocal(depot, chemin) {
  const cle = `${depot}:${chemin}`;
  if (cle in memoire) return memoire[cle];
  const p = join(DEPOTS[depot], chemin);
  return existsSync(p) && statSync(p).isFile() ? readFileSync(p, 'utf8') : undefined;
}
function listerLocal(depot, dossier) {
  const p = join(DEPOTS[depot], dossier);
  const noms = new Set(existsSync(p) ? readdirSync(p) : []);
  for (const cle of Object.keys(memoire)) {
    const [d, c] = cle.split(/:(.*)/s);
    if (d === depot && c.startsWith(dossier + '/') && !c.slice(dossier.length + 1).includes('/')) noms.add(c.slice(dossier.length + 1));
  }
  return [...noms].map((name) => ({ name, path: `${dossier}/${name}`, type: existsSync(join(p, name)) && statSync(join(p, name)).isDirectory() ? 'dir' : 'file' }));
}

const fauxFetch = async (url, opts = {}) => {
  const u = new URL(url);
  if (u.pathname === '/graphql') {
    const { variables: v } = JSON.parse(opts.body);
    const depot = `${v.proprio}/${v.nom}`;
    const dossier = v.expr.split(':')[1];
    const entries = listerLocal(depot, dossier).filter((f) => f.type === 'file').map((f) => ({
      name: f.name, type: 'blob', object: { text: lireLocal(depot, f.path), isBinary: false },
    }));
    return new Response(JSON.stringify({ data: { repository: { object: { entries } } } }));
  }
  const m = /^\/repos\/([^/]+\/[^/]+)\/contents\/(.*)$/.exec(decodeURIComponent(u.pathname));
  const [, depot, chemin] = m;
  if (opts.method === 'PUT') {
    const corps = JSON.parse(opts.body);
    const actuel = lireLocal(depot, chemin);
    if (actuel !== undefined && corps.sha !== empreinte(actuel)) return new Response('{"message":"conflit"}', { status: 409 });
    const texte = chemin.endsWith('.webp') ? corps.content : depuisBase64(corps.content);
    memoire[`${depot}:${chemin}`] = texte;
    ecritures.push({ depot, chemin, message: corps.message.split('\n')[0] });
    console.log('ÉCRITURE (simulée) :', depot, chemin, '—', corps.message.split('\n')[0]);
    return new Response(JSON.stringify({ content: { sha: empreinte(texte) } }));
  }
  const contenu = lireLocal(depot, chemin);
  if (contenu !== undefined) return new Response(JSON.stringify({ content: versBase64(contenu), sha: empreinte(contenu) }));
  const dossier = join(DEPOTS[depot], chemin);
  if (!existsSync(dossier)) return new Response('{"message":"Not Found"}', { status: 404 });
  return new Response(JSON.stringify(listerLocal(depot, chemin)));
};
function empreinte(t) { let h = 0; for (const c of t) h = (h * 31 + c.codePointAt(0)) | 0; return `s${h}`; }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const env = { GITHUB_JETON: 'faux' };

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/_ecritures') { res.end(JSON.stringify(ecritures)); return; }
  if (url.pathname.startsWith('/api/')) {
    const corps = await new Promise((ok) => { let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => ok(d)); });
    const requete = new Request(url, { method: req.method, body: ['GET', 'HEAD'].includes(req.method) ? undefined : corps });
    let r;
    try { r = await routerApi(requete, url, env, { email: 'natacha@essai.local' }, fauxFetch); } catch (e) {
      r = new Response(JSON.stringify({ erreur: e.message }), { status: e.statut || 400 });
    }
    res.writeHead(r.status, { 'Content-Type': 'application/json' });
    res.end(await r.text());
    return;
  }
  const fichier = join(RACINE, 'public', url.pathname === '/' ? 'index.html' : url.pathname);
  if (existsSync(fichier) && statSync(fichier).isFile()) {
    res.writeHead(200, { 'Content-Type': TYPES[extname(fichier)] || 'application/octet-stream' });
    res.end(readFileSync(fichier));
  } else {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(readFileSync(join(RACINE, 'public', 'index.html')));
  }
}).listen(8787, () => console.log('http://localhost:8787'));
