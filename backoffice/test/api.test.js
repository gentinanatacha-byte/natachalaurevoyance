import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifierAcces, _viderCache } from '../src/acces.js';
import { routerApi, aujourdhuiParis } from '../src/index.js';
import { versBase64, depuisBase64 } from '../src/github.js';

// ── Jetons Cloudflare Access fabriqués pour le test ───────────────────
const paire = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
  true, ['sign', 'verify'],
);
const jwkPublic = { ...(await crypto.subtle.exportKey('jwk', paire.publicKey)), kid: 'cle1' };
const env = { ACCESS_EQUIPE: 'essai.cloudflareaccess.com', ACCESS_AUD: 'aud123', EMAILS_AUTORISES: 'natacha@exemple.fr', GITHUB_JETON: 'x' };
const fetchCles = async () => new Response(JSON.stringify({ keys: [jwkPublic] }));

const b64url = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
async function jeton(contenu, cle = paire.privateKey) {
  const corps = `${b64url({ alg: 'RS256', kid: 'cle1' })}.${b64url(contenu)}`;
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cle, new TextEncoder().encode(corps));
  return `${corps}.${Buffer.from(sig).toString('base64url')}`;
}
const dans1h = () => Math.floor(Date.now() / 1000) + 3600;
const req = (j) => new Request('https://x/api/moi', { headers: j ? { 'Cf-Access-Jwt-Assertion': j } : {} });

test('accès accordé avec un jeton valide', async () => {
  _viderCache();
  const j = await jeton({ aud: ['aud123'], exp: dans1h(), email: 'Natacha@exemple.fr', iss: 'https://essai.cloudflareaccess.com' });
  assert.deepEqual(await verifierAcces(req(j), env, fetchCles), { email: 'natacha@exemple.fr' });
});

test('accès refusé : sans jeton, expiré, mauvais destinataire, autre e-mail, fausse signature', async () => {
  _viderCache();
  assert.equal(await verifierAcces(req(null), env, fetchCles), null);
  assert.equal(await verifierAcces(req(await jeton({ aud: 'aud123', exp: 10, email: 'natacha@exemple.fr' })), env, fetchCles), null);
  assert.equal(await verifierAcces(req(await jeton({ aud: 'autre', exp: dans1h(), email: 'natacha@exemple.fr' })), env, fetchCles), null);
  assert.equal(await verifierAcces(req(await jeton({ aud: 'aud123', exp: dans1h(), email: 'pirate@exemple.fr' })), env, fetchCles), null);
  const autre = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign'],
  );
  assert.equal(await verifierAcces(req(await jeton({ aud: 'aud123', exp: dans1h(), email: 'natacha@exemple.fr' }, autre.privateKey)), env, fetchCles), null);
  assert.equal(await verifierAcces(req('pas.un.jeton'), env, fetchCles), null);
});

// ── API avec un faux GitHub ───────────────────────────────────────────
function fauxGitHub(fichiers) {
  const ecrits = [];
  const fetchImpl = async (url, opts = {}) => {
    const u = new URL(url);
    if (u.pathname === '/graphql') {
      const { variables } = JSON.parse(opts.body);
      const dossier = variables.expr.split(':')[1];
      const entries = Object.entries(fichiers)
        .filter(([p]) => p.startsWith(dossier + '/'))
        .map(([p, t]) => ({ name: p.slice(dossier.length + 1), type: 'blob', object: { text: t, isBinary: false } }));
      return new Response(JSON.stringify({ data: { repository: { object: { entries } } } }));
    }
    const chemin = decodeURIComponent(u.pathname.replace(/^\/repos\/[^/]+\/[^/]+\/contents\//, ''));
    if (opts.method === 'PUT') {
      const corps = JSON.parse(opts.body);
      if (fichiers[chemin] !== undefined && corps.sha !== `sha-${chemin}`) return new Response('{"message":"conflit"}', { status: 409 });
      fichiers[chemin] = depuisBase64(corps.content);
      ecrits.push({ chemin, message: corps.message });
      return new Response(JSON.stringify({ content: { sha: 'nouveau' } }));
    }
    const liste = Object.keys(fichiers).filter((p) => p.startsWith(chemin + '/'));
    if (liste.length) return new Response(JSON.stringify(liste.map((p) => ({ name: p.split('/').pop(), path: p, type: 'file' }))));
    if (fichiers[chemin] === undefined) return new Response('{"message":"Not Found"}', { status: 404 });
    return new Response(JSON.stringify({ content: versBase64(fichiers[chemin]), sha: `sha-${chemin}` }));
  };
  return { fetchImpl, ecrits, fichiers };
}
const moi = { email: 'natacha@exemple.fr' };
const appeler = (gh, methode, chemin, corps) => routerApi(
  new Request(`https://x${chemin}`, { method: methode, body: corps ? JSON.stringify(corps) : undefined }),
  new URL(`https://x${chemin}`), env, moi, gh.fetchImpl,
).then(async (r) => ({ statut: r.status, donnees: await r.json() })).catch((e) => ({ erreur: e }));

const ARTICLE = '---\ntitle: "Essai"\nlead: "Chapeau"\nmeta_desc: "d"\ndate: 2026-12-01\nhero_alt: "alt"\n---\n\nTexte avec [lien](/reserver/).\n';
const entete = (extra = {}) => ({ title: 'Nouvel article', lead: 'Chapeau', meta_desc: 'Description', date: aujourdhuiParis(), hero_alt: 'Une image', ...extra });

test('liste des articles en un seul appel', async () => {
  const gh = fauxGitHub({ '_posts/2026-12-01-essai.md': ARTICLE });
  const r = await appeler(gh, 'GET', '/api/voyance/articles');
  assert.equal(r.statut, 200);
  assert.equal(r.donnees[0].slug, 'essai');
  assert.equal(r.donnees[0].liens, 1);
});

test('création d\'un article, refus du doublon et de la date future', async () => {
  const gh = fauxGitHub({ '_posts/2026-12-01-essai.md': ARTICLE });
  const ok = await appeler(gh, 'POST', '/api/voyance/article', { entete: entete(), corps: 'Bonjour' });
  assert.equal(ok.statut, 200);
  assert.match(ok.donnees.chemin, /^_posts\/\d{4}-\d{2}-\d{2}-nouvel-article\.md$/);
  assert.match(gh.ecrits[0].message, /natacha@exemple\.fr/);

  const doublon = await appeler(gh, 'POST', '/api/voyance/article', { entete: entete({ title: 'Essai' }), corps: 'x' });
  assert.match(doublon.erreur.message, /déjà l'adresse/);

  const futur = await appeler(gh, 'POST', '/api/voyance/article', { entete: entete({ title: 'Futur', date: '2099-01-01' }), corps: 'x' });
  assert.match(futur.erreur.message, /futur/);
});

test('champ obligatoire et longueur maximale contrôlés', async () => {
  const gh = fauxGitHub({ '_posts/2026-12-01-essai.md': ARTICLE });
  const sansAlt = await appeler(gh, 'POST', '/api/voyance/article', { entete: entete({ hero_alt: '' }), corps: 'x' });
  assert.match(sansAlt.erreur.message, /obligatoire/);
  const long = await appeler(gh, 'POST', '/api/voyance/article', { entete: entete({ seo_title: 'x'.repeat(71) }), corps: 'x' });
  assert.match(long.erreur.message, /70 caractères/);
});

test('enregistrement : la version périmée est refusée (conflit)', async () => {
  const gh = fauxGitHub({ '_posts/2026-12-01-essai.md': ARTICLE });
  const lu = await appeler(gh, 'GET', '/api/voyance/article?chemin=_posts/2026-12-01-essai.md');
  assert.equal(lu.donnees.entete.title, 'Essai');
  const bon = await appeler(gh, 'PUT', '/api/voyance/article', { ...lu.donnees, entete: { ...lu.donnees.entete, title: 'Essai 2' } });
  assert.equal(bon.statut, 200);
  const perime = await appeler(gh, 'PUT', '/api/voyance/article', { ...lu.donnees, sha: 'ancien' });
  assert.equal(perime.erreur.statut, 409);
});

test('on ne peut ni lire ni écrire hors des dossiers prévus', async () => {
  const gh = fauxGitHub({ '_config.yml': 'x' });
  const r = await appeler(gh, 'GET', '/api/voyance/article?chemin=_config.yml');
  assert.match(r.erreur.message, /non autorisé/);
  const w = await appeler(gh, 'PUT', '/api/voyance/article', { chemin: 'index.html', sha: 's', entete: entete(), corps: '' });
  assert.match(w.erreur.message, /non autorisé/);
});

test('pile de sujets : lecture, réordonnancement, statut inconnu refusé', async () => {
  const yml = '# PILE DE SUJETS\n# Statuts : a_ecrire · ecrit · pause\n\n- slug: a\n  titre: "A"\n  statut: a_ecrire\n\n- slug: b\n  titre: "B"\n  statut: pause\n';
  const gh = fauxGitHub({ '_data/sujets-blog.yml': yml });
  const lu = await appeler(gh, 'GET', '/api/voyance/sujets');
  const inverse = [...lu.donnees.sujets].reverse();
  const ok = await appeler(gh, 'PUT', '/api/voyance/sujets', { sha: lu.donnees.sha, sujets: inverse });
  assert.equal(ok.statut, 200);
  assert.match(gh.fichiers['_data/sujets-blog.yml'], /^# PILE DE SUJETS/);
  assert.ok(gh.fichiers['_data/sujets-blog.yml'].indexOf('slug: b') < gh.fichiers['_data/sujets-blog.yml'].indexOf('slug: a'));
  const ko = await appeler(gh, 'PUT', '/api/voyance/sujets', { sha: 'nouveau', sujets: [{ slug: 'a', titre: 'A', statut: 'publie' }] });
  assert.match(ko.erreur.message, /Statut inconnu/);
});

test('image tarot-events : trois tailles écrites et déclarées dans images.yml', async () => {
  const gh = fauxGitHub({ 'assets/images/natacha-1000.webp': 'x', '_data/images.yml': 'natacha:\n  w: 1000\n  h: 667\n  widths: [480, 768, 1000]\n' });
  const fichiers = [1000, 768, 480].map((largeur) => ({ largeur, base64: 'AAAA' }));
  const r = await appeler(gh, 'POST', '/api/events/images', { nom: 'Soirée Genève', fichiers });
  assert.equal(r.statut, 200);
  assert.ok(gh.fichiers['assets/images/soiree-geneve-480.webp'] !== undefined);
  assert.match(gh.fichiers['_data/images.yml'], /soiree-geneve:\n {2}w: 1000\n {2}h: 667\n {2}widths: \[480, 768, 1000\]/);
  const doublon = await appeler(gh, 'POST', '/api/events/images', { nom: 'natacha', fichiers });
  assert.match(doublon.erreur.message, /déjà/);
});

test('date du jour calculée à Paris', () => {
  // 23 h 30 UTC le 11 décembre = 00 h 30 le 12 à Paris.
  assert.equal(aujourdhuiParis(new Date('2026-12-11T23:30:00Z')), '2026-12-12');
});
