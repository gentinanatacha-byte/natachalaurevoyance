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

// ── Réglages ─────────────────────────────────────────────────────────
import { lireReglages, appliquerReglages, texteJours, texteHeures } from '../src/reglages.js';
import { SITES as SITES_R } from '../src/sites.js';

const REGLAGES_ESSAI = `# commentaire gardé
tarifs:
  generale_domicile: 80
  flash_telephone: 40
lecture_ecrite:
  prix: 10
  prix_barre: 29
promo:
  active: true
  titre: "Noël"
  prix: 50
  prix_barre: 70
  lien: "/carte-noel/"
  fin: "2026-12-25"
horaires:
  jours: ["lundi", "mardi"]
  ouverture: "09:00"
  fermeture: "19:00"
`;
const SCHEMA_ESSAI = { devise: '€', groupes: [{ titre: 'x', champs: [
  { cle: 'tarifs.generale_domicile', libelle: 'Générale', type: 'prix' },
  { cle: 'lecture_ecrite.prix', libelle: 'Prix', type: 'prix' },
  { cle: 'lecture_ecrite.prix_barre', libelle: 'Prix barré', type: 'prix', facultatif: true, barre: 'lecture_ecrite.prix' },
  { cle: 'promo.active', libelle: 'Afficher', type: 'case' },
  { cle: 'promo.titre', libelle: 'Titre', type: 'texte', max: 20 },
  { cle: 'promo.lien', libelle: 'Lien', type: 'lien' },
  { cle: 'promo.fin', libelle: 'Fin', type: 'date', facultatif: true },
  { cle: 'horaires.jours', libelle: 'Jours', type: 'jours' },
  { cle: 'horaires.ouverture', libelle: 'De', type: 'heure' },
  { cle: 'horaires.fermeture', libelle: 'À', type: 'heure' },
] }] };

test('réglages : lecture, écriture, commentaires gardés et phrases d\'horaires', () => {
  const v = lireReglages(REGLAGES_ESSAI, SCHEMA_ESSAI);
  assert.equal(v['tarifs.generale_domicile'], 80);
  assert.deepEqual(v['horaires.jours'], ['lundi', 'mardi']);
  const sortie = appliquerReglages(REGLAGES_ESSAI, SCHEMA_ESSAI, { ...v, 'tarifs.generale_domicile': '85,5', 'lecture_ecrite.prix_barre': '', 'horaires.jours': ['samedi', 'lundi', 'mardi', 'mercredi'] });
  assert.match(sortie, /^# commentaire gardé/);
  assert.match(sortie, /generale_domicile: 85.5/);
  assert.match(sortie, /flash_telephone: 40/, 'les tarifs non modifiés restent');
  assert.match(sortie, /prix_barre: null/);
  assert.match(sortie, /jours: \["lundi","mardi","mercredi","samedi"\]|jours: \["lundi", "mardi", "mercredi", "samedi"\]/);
  assert.match(sortie, /texte_jours: "le lundi, le mardi, le mercredi et le samedi"/);
  assert.match(sortie, /ouverture: "09:00"/, 'les heures restent entre guillemets pour Jekyll');
});

test('réglages : refus des valeurs dangereuses ou incohérentes', () => {
  const v = lireReglages(REGLAGES_ESSAI, SCHEMA_ESSAI);
  assert.throws(() => appliquerReglages(REGLAGES_ESSAI, SCHEMA_ESSAI, { ...v, 'lecture_ecrite.prix_barre': '5' }), /plus élevé/);
  assert.throws(() => appliquerReglages(REGLAGES_ESSAI, SCHEMA_ESSAI, { ...v, 'tarifs.generale_domicile': 'abc' }), /prix invalide/);
  assert.throws(() => appliquerReglages(REGLAGES_ESSAI, SCHEMA_ESSAI, { ...v, 'promo.titre': '{{ site }}' }), /ne sont pas acceptés/);
  assert.throws(() => appliquerReglages(REGLAGES_ESSAI, SCHEMA_ESSAI, { ...v, 'promo.lien': 'javascript:alert(1)' }), /adresse/);
  assert.throws(() => appliquerReglages(REGLAGES_ESSAI, SCHEMA_ESSAI, { ...v, 'horaires.jours': [] }), /au moins un jour/);
  assert.throws(() => appliquerReglages(REGLAGES_ESSAI, SCHEMA_ESSAI, { ...v, 'horaires.ouverture': '25:00' }), /heure invalide/);
  assert.throws(() => appliquerReglages(REGLAGES_ESSAI, SCHEMA_ESSAI, { ...v, 'promo.titre': 'x'.repeat(21) }), /20 caractères/);
});

test('réglages : phrases en français', () => {
  assert.equal(texteJours(['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']), 'du lundi au samedi');
  assert.equal(texteJours(['mercredi']), 'le mercredi');
  assert.equal(texteHeures('09:00', '18:30'), 'de 9h à 18h30');
});

test('réglages : les vrais fichiers des deux sites se relisent sans rien changer', async () => {
  const { execSync } = await import('node:child_process');
  let verifies = 0;
  for (const [dossier, id] of [['..', 'voyance'], ['../../../tarot-events', 'events']]) {
    let texte;
    try { texte = execSync('git show cloudflare:_data/reglages.yml', { cwd: new URL(dossier, import.meta.url + '/../').pathname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { continue; }
    const schema = SITES_R[id].reglages;
    assert.equal(appliquerReglages(texte, schema, lireReglages(texte, schema)), texte, id);
    verifies += 1;
  }
  assert.equal(verifies, 2, 'les deux fichiers de réglages ont été relus');
});

test('réglages : horaires par plages (semaine et samedi)', async () => {
  const { textePlages } = await import('../src/reglages.js');
  const schema = { groupes: [{ champs: [{ cle: 'horaires.plages', libelle: 'Horaires', type: 'plages' }] }] };
  const texte = 'horaires:\n  plages:\n    - jours: ["lundi"]\n      ouverture: "09:00"\n      fermeture: "19:00"\n';
  const sortie = appliquerReglages(texte, schema, { 'horaires.plages': [
    { jours: ['samedi'], ouverture: '10:00', fermeture: '15:00' },
    { jours: ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'], ouverture: '09:00', fermeture: '19:00' },
  ] });
  assert.match(sortie, /texte: "du lundi au vendredi de 9h à 19h, et le samedi de 10h à 15h"/);
  assert.match(sortie, /texte_jours: "du lundi au samedi"/);
  assert.throws(() => appliquerReglages(texte, schema, { 'horaires.plages': [
    { jours: ['samedi'], ouverture: '10:00', fermeture: '15:00' }, { jours: ['samedi'], ouverture: '16:00', fermeture: '17:00' }] }), /deux plages/);
  assert.throws(() => appliquerReglages(texte, schema, { 'horaires.plages': [{ jours: ['lundi'], ouverture: '18:00', fermeture: '09:00' }] }), /après/);
  assert.equal(textePlages([{ jours: ['mercredi'], ouverture: '14:00', fermeture: '18:30' }]), 'le mercredi de 14h à 18h30');
});
