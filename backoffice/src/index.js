// Tableau de bord de Natacha : un Worker Cloudflare qui sert l'interface (dossier public/)
// et une petite API qui lit et enregistre les fichiers des deux sites dans GitHub.
// Chaque enregistrement = un commit sur main = le site se republie tout seul.

import { SITES, cheminAutorise } from './sites.js';
import { clientGitHub, ErreurGitHub } from './github.js';
import { verifierAcces } from './acces.js';
import {
  lireArticle, ecrireArticle, slugDuFichier, fabriquerSlug,
  liensInternes, compterMots, lireSujets, ecrireSujets,
} from './articles.js';
import { lireReglages, appliquerReglages, ErreurReglage } from './reglages.js';
import { visiterFormation } from './veille.js';

const TAILLE_MAX_IMAGE = 4 * 1024 * 1024; // 4 Mo par fichier, largement assez en WebP

export default {
  async fetch(requete, env, ctx) {
    const url = new URL(requete.url);
    if (!url.pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(requete);
    }
    try {
      const personne = await verifierAcces(requete, env);
      if (!personne) return json({ erreur: 'Accès refusé. Reconnectez-vous avec votre code e-mail.' }, 401);
      return await routerApi(requete, url, env, personne);
    } catch (e) {
      if (e instanceof ErreurGitHub) {
        if (e.statut === 409 || e.statut === 422) {
          return json({ erreur: 'Ce fichier a changé entre-temps (peut-être par l\'article automatique). Rechargez la page avant d\'enregistrer.' }, 409);
        }
        return json({ erreur: `GitHub : ${e.message}` }, 502);
      }
      if (e instanceof ErreurClient || e instanceof ErreurReglage) return json({ erreur: e.message }, 400);
      return json({ erreur: 'Erreur inattendue. Réessayez dans un instant.' }, 500);
    }
  },

  // Tâche planifiée : une erreur ici apparaît comme échec dans les Cron Events de Cloudflare.
  async scheduled() {
    await visiterFormation();
  },
};

class ErreurClient extends Error {}

function json(donnees, statut = 200) {
  return new Response(JSON.stringify(donnees), {
    status: statut,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function corpsJson(requete) {
  try { return await requete.json(); } catch { throw new ErreurClient('Données illisibles.'); }
}

export async function routerApi(requete, url, env, personne, fetchImpl) {
  const gh = clientGitHub(env.GITHUB_JETON, fetchImpl);
  const morceaux = url.pathname.replace(/^\/api\//, '').split('/').filter(Boolean);
  const methode = requete.method;

  if (morceaux[0] === 'moi') return json({ email: personne.email });

  if (morceaux[0] === 'sites') {
    return json(Object.values(SITES).map((s) => ({
      id: s.id, nom: s.nom, url: s.url, champs: s.champs, categories: s.categories, images: s.images,
      reglages: s.reglages || null,
    })));
  }

  const site = SITES[morceaux[0]];
  if (!site) throw new ErreurClient('Site inconnu.');
  const action = morceaux[1];
  const signature = `\n\nModifié depuis le tableau de bord par ${personne.email}`;

  // ── Liste des articles ────────────────────────────────────────────
  if (action === 'articles' && methode === 'GET') {
    // Un seul appel pour lire tous les articles (au lieu d'un appel par article).
    const fichiers = (await gh.lireDossierEntier(site.depot, site.articles, site.branche))
      .filter((f) => f.name.endsWith('.md'));
    const articles = fichiers.map((f) => {
      const { entete, corps } = lireArticle(f.texte);
      return {
        chemin: f.path,
        slug: slugDuFichier(f.name),
        titre: entete.title || slugDuFichier(f.name),
        date: String(entete.date || f.name.slice(0, 10)),
        brouillon: entete.draft === true,
        mots: compterMots(corps),
        liens: liensInternes(corps).length,
        meta: String(entete.meta_desc || '').length,
      };
    });
    articles.sort((a, b) => b.date.localeCompare(a.date));
    return json(articles);
  }

  // ── Un article : lecture / enregistrement / création ──────────────
  if (action === 'article') {
    if (methode === 'GET') {
      const chemin = url.searchParams.get('chemin');
      if (!cheminAutorise(site, chemin)) throw new ErreurClient('Chemin non autorisé.');
      const { texte, sha } = await gh.lire(site.depot, chemin, site.branche);
      const { entete, corps } = lireArticle(texte);
      return json({ chemin, sha, entete, corps });
    }
    if (methode === 'PUT') {
      const d = await corpsJson(requete);
      if (!cheminAutorise(site, d.chemin, true)) throw new ErreurClient('Chemin non autorisé.');
      if (!d.sha) throw new ErreurClient('Version du fichier manquante : rechargez la page.');
      verifierEntete(site, d.entete);
      const r = await gh.ecrire(site.depot, d.chemin, site.branche, {
        texte: ecrireArticle(d.entete, d.corps || ''),
        sha: d.sha,
        message: `Article mis à jour : ${d.entete.title}${signature}`,
      });
      return json({ ok: true, sha: r.content.sha });
    }
    if (methode === 'POST') {
      const d = await corpsJson(requete);
      verifierEntete(site, d.entete);
      const slug = fabriquerSlug(d.slug || d.entete.title);
      if (!slug) throw new ErreurClient("Impossible de fabriquer l'adresse de l'article.");
      const jour = String(d.entete.date).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(jour)) throw new ErreurClient('Date invalide.');
      const existants = await gh.lister(site.depot, site.articles, site.branche);
      if (existants.some((f) => slugDuFichier(f.name) === slug)) {
        throw new ErreurClient(`Un article utilise déjà l'adresse « ${slug} ». Choisissez un autre titre ou une autre adresse.`);
      }
      const chemin = `${site.articles}/${jour}-${slug}.md`;
      const r = await gh.ecrire(site.depot, chemin, site.branche, {
        texte: ecrireArticle(d.entete, d.corps || ''),
        message: `Nouvel article : ${d.entete.title}${signature}`,
      });
      return json({ ok: true, chemin, sha: r.content.sha, adresse: site.url + site.lienArticle(slug) });
    }
  }

  // ── Pile de sujets de l'article automatique ───────────────────────
  if (action === 'sujets') {
    if (methode === 'GET') {
      const { texte, sha } = await gh.lire(site.depot, site.sujets, site.branche);
      const { sujets } = lireSujets(texte);
      return json({ sha, sujets });
    }
    if (methode === 'PUT') {
      const d = await corpsJson(requete);
      if (!Array.isArray(d.sujets)) throw new ErreurClient('Liste de sujets invalide.');
      for (const s of d.sujets) {
        if (!s || typeof s !== 'object' || !s.slug || !s.titre) throw new ErreurClient('Chaque sujet doit avoir un titre et une adresse.');
        if (!['a_ecrire', 'ecrit', 'pause'].includes(s.statut)) throw new ErreurClient(`Statut inconnu pour « ${s.titre} ».`);
      }
      const { texte, sha } = await gh.lire(site.depot, site.sujets, site.branche);
      if (sha !== d.sha) throw new ErreurGitHub(409, 'conflit');
      const { bandeau } = lireSujets(texte);
      const r = await gh.ecrire(site.depot, site.sujets, site.branche, {
        texte: ecrireSujets(bandeau, d.sujets),
        sha,
        message: `Liste des sujets mise à jour${signature}`,
      });
      return json({ ok: true, sha: r.content.sha });
    }
  }

  // ── Réglages : tarifs, promotion, horaires ────────────────────────
  if (action === 'reglages') {
    if (!site.reglages) throw new ErreurClient("Ce site n'a pas encore de réglages.");
    const fichier = site.reglages.fichier;
    if (methode === 'GET') {
      try {
        const { texte, sha } = await gh.lire(site.depot, fichier, site.branche);
        return json({ sha, valeurs: lireReglages(texte, site.reglages) });
      } catch (e) {
        // Le fichier n'existe pas encore sur le site en ligne.
        if (e instanceof ErreurGitHub && e.statut === 404) return json({ absent: true });
        throw e;
      }
    }
    if (methode === 'PUT') {
      const d = await corpsJson(requete);
      if (!d.valeurs || typeof d.valeurs !== 'object') throw new ErreurClient('Réglages invalides.');
      const { texte, sha } = await gh.lire(site.depot, fichier, site.branche);
      if (sha !== d.sha) throw new ErreurGitHub(409, 'conflit');
      const nouveau = appliquerReglages(texte, site.reglages, d.valeurs);
      if (nouveau === texte) return json({ ok: true, sha, inchange: true });
      const r = await gh.ecrire(site.depot, fichier, site.branche, {
        texte: nouveau,
        sha,
        message: `Réglages mis à jour (tarifs, promotion, horaires)${signature}`,
      });
      return json({ ok: true, sha: r.content.sha });
    }
  }

  // ── Images ────────────────────────────────────────────────────────
  if (action === 'images') {
    if (methode === 'GET') {
      const fichiers = await gh.lister(site.depot, site.images.dossier, site.branche);
      const noms = new Set();
      for (const f of fichiers) {
        const m = /^(.+)-(\d+)\.webp$/.exec(f.name);
        if (f.type === 'file' && m) noms.add(m[1]);
      }
      return json([...noms].sort().map((nom) => ({
        nom,
        apercu: `${site.url}/${site.images.dossier}/${nom}-${Math.min(...site.images.tailles)}.webp`,
      })));
    }
    if (methode === 'POST') {
      const d = await corpsJson(requete);
      const nom = fabriquerSlug(d.nom || '');
      if (!nom) throw new ErreurClient("Donnez un nom à l'image.");
      if (!Array.isArray(d.fichiers) || d.fichiers.length !== site.images.tailles.length) {
        throw new ErreurClient('Les tailles de l\'image sont incomplètes.');
      }
      const existants = await gh.lister(site.depot, site.images.dossier, site.branche);
      if (existants.some((f) => f.name.startsWith(`${nom}-`))) {
        throw new ErreurClient(`Une image s'appelle déjà « ${nom} ». Choisissez un autre nom.`);
      }
      for (const f of d.fichiers) {
        if (!site.images.tailles.includes(f.largeur)) throw new ErreurClient('Taille d\'image inattendue.');
        if (typeof f.base64 !== 'string' || f.base64.length * 0.75 > TAILLE_MAX_IMAGE) throw new ErreurClient('Image trop lourde.');
        const chemin = `${site.images.dossier}/${nom}-${f.largeur}.webp`;
        if (!cheminAutorise(site, chemin, true)) throw new ErreurClient('Nom d\'image non autorisé.');
        await gh.ecrire(site.depot, chemin, site.branche, {
          base64: f.base64,
          message: `Image ajoutée : ${nom} (${f.largeur} px)${signature}`,
        });
      }
      if (site.images.declaration) {
        await declarerImage(gh, site, nom, d, signature);
      }
      return json({ ok: true, nom, chemin: `/${site.images.dossier}/${nom}-${site.images.tailles[0]}.webp` });
    }
  }

  throw new ErreurClient('Action inconnue.');
}

// tarot-events.ch lit la largeur, la hauteur et les tailles de chaque visuel
// dans _data/images.yml : un visuel non déclaré fait échouer la construction du site.
async function declarerImage(gh, site, nom, d, signature) {
  const { texte, sha } = await gh.lire(site.depot, site.images.declaration, site.branche);
  const largeur = Math.max(...site.images.tailles);
  const hauteur = Math.round(largeur / site.images.ratio);
  const tailles = [...site.images.tailles].sort((a, b) => a - b).join(', ');
  const ajout = `${texte.replace(/\s*$/, '')}\n${nom}:\n  w: ${largeur}\n  h: ${hauteur}\n  widths: [${tailles}]\n`;
  await gh.ecrire(site.depot, site.images.declaration, site.branche, {
    texte: ajout, sha, message: `Image déclarée : ${nom}${signature}`,
  });
}

// Date du jour à Paris (et non en temps universel), au format AAAA-MM-JJ.
export function aujourdhuiParis(maintenant = new Date()) {
  return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(maintenant);
}

function verifierEntete(site, entete) {
  if (!entete || typeof entete !== 'object') throw new ErreurClient('En-tête manquant.');
  for (const champ of site.champs) {
    const v = entete[champ.nom];
    if (champ.requis && (v === undefined || v === null || String(v).trim() === '')) {
      throw new ErreurClient(`Le champ « ${champ.libelle} » est obligatoire.`);
    }
    if (champ.max && v && String(v).length > champ.max) {
      throw new ErreurClient(`« ${champ.libelle} » dépasse ${champ.max} caractères.`);
    }
  }
  const date = String(entete.date || '');
  if (date.slice(0, 10) > aujourdhuiParis()) {
    throw new ErreurClient("La date est dans le futur : l'article resterait invisible. Mettez la date d'aujourd'hui.");
  }
}
