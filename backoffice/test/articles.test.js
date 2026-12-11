import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  lireArticle, ecrireArticle, fabriquerSlug, slugDuFichier,
  liensInternes, compterMots, lireSujets, ecrireSujets,
} from '../src/articles.js';
import { cheminAutorise, SITES } from '../src/sites.js';

// Les vrais articles des deux sites, s'ils sont présents à côté.
const DEPOTS = [
  join(import.meta.dirname, '..', '..'),
  join(import.meta.dirname, '..', '..', '..', 'tarot-events'),
].filter((d) => existsSync(join(d, '_posts')));

test('chaque article existant survit à une lecture puis une réécriture', () => {
  let n = 0;
  for (const depot of DEPOTS) {
    for (const nom of readdirSync(join(depot, '_posts')).filter((f) => f.endsWith('.md'))) {
      const texte = readFileSync(join(depot, '_posts', nom), 'utf8');
      const a = lireArticle(texte);
      const b = lireArticle(ecrireArticle(a.entete, a.corps));
      assert.deepEqual(b.entete, a.entete, `en-tête modifié : ${nom}`);
      assert.equal(b.corps.trim(), a.corps.trim(), `corps modifié : ${nom}`);
      n++;
    }
  }
  assert.ok(n > 0, 'aucun article trouvé');
});

test('la date reste sans guillemets et les booléens aussi', () => {
  const t = ecrireArticle({ title: 'Essai', date: '2026-12-07T10:00:00.000+01:00', draft: false }, 'Bonjour');
  assert.match(t, /^date: 2026-12-07T10:00:00\.000\+01:00$/m);
  assert.match(t, /^draft: false$/m);
  assert.match(t, /^title: "Essai"$/m);
});

test('un titre avec guillemets et deux-points reste valide', () => {
  const entete = { title: 'La Tour : « est-elle » "mauvaise" ?', related: ['a', 'b'] };
  assert.deepEqual(lireArticle(ecrireArticle(entete, 'x')).entete, entete);
});

test('fabrication des adresses', () => {
  assert.equal(fabriquerSlug("L'Étoile au tarot : ce qu'elle promet"), 'l-etoile-au-tarot-ce-qu-elle-promet');
  assert.equal(slugDuFichier('_posts/2026-12-07-tirer-les-cartes.md'), 'tirer-les-cartes');
});

test('liens internes et mots', () => {
  const corps = 'Voir [ici](/blog/a/) et <a href="/reserver/">là</a> et [Google](https://g.co).';
  assert.deepEqual(liensInternes(corps), ['/blog/a/', '/reserver/']);
  assert.equal(compterMots('Un deux, trois.'), 3);
});

test('la pile de sujets garde son bandeau et ses sujets', () => {
  for (const depot of DEPOTS) {
    const texte = readFileSync(join(depot, '_data', 'sujets-blog.yml'), 'utf8');
    const { bandeau, sujets } = lireSujets(texte);
    assert.ok(bandeau.includes('PILE DE SUJETS'));
    const relu = lireSujets(ecrireSujets(bandeau, sujets));
    assert.deepEqual(relu.sujets, sujets);
    assert.equal(relu.bandeau.trim(), bandeau.trim());
  }
});

test('chemins autorisés', () => {
  const s = SITES.voyance;
  assert.ok(cheminAutorise(s, '_posts/2026-12-07-tirer-les-cartes.md', true));
  assert.ok(cheminAutorise(s, '_data/sujets-blog.yml', true));
  assert.ok(cheminAutorise(s, 'assets/images/blog/ma-photo-1400.webp', true));
  assert.ok(!cheminAutorise(s, 'index.html', true));
  assert.ok(!cheminAutorise(s, '_config.yml', true));
  assert.ok(!cheminAutorise(s, '_posts/../index.html', true));
  assert.ok(!cheminAutorise(s, 'assets/images/blog/x.svg', true));
  assert.ok(cheminAutorise(SITES.events, '_data/images.yml', true));
  assert.ok(!cheminAutorise(s, '_data/images.yml', true));
});
