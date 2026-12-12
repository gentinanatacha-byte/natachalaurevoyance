// Tableau de bord de Natacha — interface.
// Tout passe par l'API du Worker (/api/...), qui enregistre dans GitHub.

const etat = { sites: [], site: null, articles: null, images: null, moi: '' };
const $ = (sel, racine = document) => racine.querySelector(sel);
const contenu = $('#contenu');

// ── Outils ──────────────────────────────────────────────────────────
function el(balise, attrs = {}, ...enfants) {
  const n = document.createElement(balise);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else if (v === true) n.setAttribute(k, '');
    else n.setAttribute(k, v);
  }
  for (const e of enfants.flat()) if (e !== null && e !== undefined && e !== false) n.append(e instanceof Node ? e : String(e));
  return n;
}

async function api(chemin, options = {}) {
  const r = await fetch(`/api/${chemin}`, {
    ...options,
    headers: options.body ? { 'Content-Type': 'application/json' } : {},
    body: options.body ? JSON.stringify(options.body) : undefined,
    credentials: 'same-origin',
  });
  let donnees = {};
  try { donnees = await r.json(); } catch { /* réponse vide */ }
  if (r.status === 401) {
    notifier('Votre session a expiré : la page va se recharger pour vous reconnecter.', true);
    setTimeout(() => location.reload(), 2500);
  }
  if (!r.ok) throw new Error(donnees.erreur || `Erreur ${r.status}`);
  return donnees;
}

let minuterieNotif;
function notifier(texte, erreur = false) {
  const n = $('.notif');
  n.textContent = texte;
  n.classList.toggle('erreur', erreur);
  n.classList.add('visible');
  clearTimeout(minuterieNotif);
  minuterieNotif = setTimeout(() => n.classList.remove('visible'), erreur ? 7000 : 3500);
}

function dateFr(iso) {
  const d = new Date(String(iso).slice(0, 10) + 'T12:00:00');
  return isNaN(d) ? String(iso) : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}
function aujourdhui() {
  return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date());
}

// Mots attendus et liens internes conseillés, selon les règles de chaque site.
const OBJECTIFS = {
  voyance: { mots: [1200, 1500], liens: 5 },
  events: { mots: [1100, 1400], liens: 4 },
};

// ── Démarrage ───────────────────────────────────────────────────────
async function demarrer() {
  try {
    const [moi, sites] = await Promise.all([api('moi'), api('sites')]);
    etat.moi = moi.email;
    etat.sites = sites;
  } catch (e) {
    contenu.replaceChildren(el('p', {}, `Impossible de se connecter : ${e.message}`));
    return;
  }
  $('.qui').textContent = etat.moi;
  const memoire = localStorage.getItem('site');
  choisirSite(etat.sites.find((s) => s.id === memoire) ? memoire : etat.sites[0].id, false);
  window.addEventListener('hashchange', afficher);
  afficher();
}

function choisirSite(id, rafraichir = true) {
  etat.site = etat.sites.find((s) => s.id === id);
  etat.articles = null;
  etat.images = null;
  localStorage.setItem('site', id);
  const conteneur = $('.sites');
  conteneur.replaceChildren(...etat.sites.map((s) => el('button', {
    role: 'tab', 'aria-selected': String(s.id === id), onclick: () => choisirSite(s.id),
  }, s.nom)));
  $('.voir-site').href = etat.site.url;
  if (rafraichir) afficher();
}

function afficher() {
  const [vue, ...reste] = (location.hash.replace(/^#\/?/, '') || 'accueil').split('/');
  document.querySelectorAll('.menu a').forEach((a) => a.classList.toggle('actif', a.dataset.vue === vue));
  contenu.replaceChildren(el('p', { class: 'chargement' }, 'Chargement…'));
  const vues = { accueil: vueAccueil, articles: vueArticles, article: vueEditeur, nouvel: vueEditeur, sujets: vueSujets, images: vueImages, reglages: vueReglages };
  (vues[vue] || vueAccueil)(reste.join('/'), vue).catch((e) => {
    contenu.replaceChildren(el('div', { class: 'carte' }, el('h2', {}, 'Oups'), el('p', {}, e.message)));
  });
  contenu.focus({ preventScroll: true });
}

async function chargerArticles(force = false) {
  if (!etat.articles || force) etat.articles = await api(`${etat.site.id}/articles`);
  return etat.articles;
}
async function chargerImages(force = false) {
  if (!etat.images || force) etat.images = await api(`${etat.site.id}/images`);
  return etat.images;
}

// ── Accueil ─────────────────────────────────────────────────────────
async function vueAccueil() {
  const [articles, { sujets }] = await Promise.all([chargerArticles(), api(`${etat.site.id}/sujets`)]);
  const prochain = sujets.find((s) => s.statut === 'a_ecrire' && !s.manque);
  const enAttente = sujets.filter((s) => s.statut === 'a_ecrire').length;
  const aCorriger = articles.filter((a) => a.meta && (a.meta < 110 || a.meta > 165)).length;
  const dernier = articles[0];

  contenu.replaceChildren(
    el('h1', {}, `Bonjour ✨`),
    el('p', { class: 'intro' }, `Vous travaillez sur ${etat.site.nom}. Chaque enregistrement est publié automatiquement sur le site en une à deux minutes.`),
    el('div', { class: 'grille' },
      el('div', { class: 'carte' }, el('div', { class: 'chiffre' }, articles.length), el('div', { class: 'legende' }, 'articles en ligne')),
      el('div', { class: 'carte' }, el('div', { class: 'chiffre' }, enAttente), el('div', { class: 'legende' }, 'sujets en attente')),
      el('div', { class: 'carte' }, el('div', { class: 'chiffre' }, aCorriger), el('div', { class: 'legende' }, 'descriptions Google à retoucher')),
    ),
    el('div', { class: 'grille', style: 'margin-top:18px' },
      el('div', { class: 'carte' },
        el('h2', {}, 'Prochain article automatique'),
        prochain
          ? [el('p', {}, el('strong', {}, prochain.titre)), el('a', { href: '#/sujets', class: 'bouton discret' }, 'Changer l\'ordre')]
          : el('p', { class: 'legende' }, 'Aucun sujet prêt. Ajoutez-en un dans « Sujets à venir ».'),
      ),
      el('div', { class: 'carte' },
        el('h2', {}, 'Dernier article'),
        dernier ? [el('p', {}, el('strong', {}, dernier.titre), el('br'), el('span', { class: 'legende' }, dateFr(dernier.date))),
          el('a', { href: `#/article/${encodeURIComponent(dernier.chemin)}`, class: 'bouton discret' }, 'Ouvrir')] : el('p', {}, '—'),
      ),
      el('div', { class: 'carte' },
        el('h2', {}, 'Écrire'),
        el('p', { class: 'legende' }, 'Un nouvel article, avec les contrôles Google intégrés.'),
        el('a', { href: '#/nouvel', class: 'bouton' }, '+ Nouvel article'),
      ),
    ),
  );
}

// ── Liste des articles ──────────────────────────────────────────────
async function vueArticles() {
  const articles = await chargerArticles();
  const recherche = el('input', { class: 'recherche', type: 'search', placeholder: 'Rechercher un article…', 'aria-label': 'Rechercher' });
  const liste = el('div', { class: 'liste' });
  const objectif = OBJECTIFS[etat.site.id];

  function dessiner() {
    const q = recherche.value.trim().toLowerCase();
    liste.replaceChildren(...articles
      .filter((a) => !q || a.titre.toLowerCase().includes(q) || a.slug.includes(q))
      .map((a) => el('button', { class: 'ligne', onclick: () => { location.hash = `#/article/${encodeURIComponent(a.chemin)}`; } },
        el('div', {}, el('div', { class: 'ligne-titre' }, a.titre), el('div', { class: 'ligne-meta' }, `${dateFr(a.date)} · ${a.mots} mots`)),
        el('div', { class: 'pastilles' },
          a.brouillon && el('span', { class: 'pastille attention' }, 'Brouillon'),
          el('span', { class: `pastille ${a.liens >= 3 ? 'ok' : 'alerte'}` }, `${a.liens} lien${a.liens > 1 ? 's' : ''} interne${a.liens > 1 ? 's' : ''}`),
          a.meta >= 110 && a.meta <= 165
            ? el('span', { class: 'pastille ok' }, 'Google ✓')
            : el('span', { class: 'pastille attention' }, `Description ${a.meta} car.`),
          a.mots < objectif.mots[0] * 0.8 && el('span', { class: 'pastille attention' }, 'Court'),
        ),
      )));
  }
  recherche.addEventListener('input', dessiner);
  dessiner();
  contenu.replaceChildren(
    el('div', { class: 'entete-vue' },
      el('div', {}, el('h1', {}, 'Articles'), el('p', { class: 'intro', style: 'margin:0' }, `${articles.length} articles sur ${etat.site.nom}`)),
      el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, recherche, el('a', { href: '#/nouvel', class: 'bouton' }, '+ Nouvel article')),
    ),
    liste,
  );
}

// ── Éditeur d'article ───────────────────────────────────────────────
async function vueEditeur(param, vue) {
  const nouveau = vue === 'nouvel';
  const site = etat.site;
  const [articles, donnees] = await Promise.all([
    chargerArticles(),
    nouveau ? null : api(`${site.id}/article?chemin=${encodeURIComponent(decodeURIComponent(param))}`),
  ]);
  const entete = nouveau ? { date: aujourdhui(), draft: false, lang: site.id === 'events' ? 'fr' : undefined } : { ...donnees.entete };
  let sha = donnees?.sha;
  let modifie = false;

  const zoneCorps = el('textarea', { id: 'corps', spellcheck: 'true', 'aria-label': "Texte de l'article" });
  zoneCorps.value = donnees?.corps || '';
  const apercu = el('div', { class: 'apercu', hidden: true });

  // Champs du formulaire, générés depuis la description du site.
  const champs = site.champs.map((c) => champFormulaire(c, entete, articles, () => { modifie = true; majPanneau(); }));

  // Barre d'outils de mise en forme.
  const inserer = (avant, apres = '', exemple = 'texte') => {
    const { selectionStart: d, selectionEnd: f, value: v } = zoneCorps;
    const choisi = v.slice(d, f) || exemple;
    zoneCorps.setRangeText(avant + choisi + apres, d, f, 'select');
    zoneCorps.focus();
    zoneCorps.dispatchEvent(new Event('input'));
  };
  const outils = el('div', { class: 'outils', role: 'toolbar', 'aria-label': 'Mise en forme' },
    el('button', { type: 'button', title: 'Gras', onclick: () => inserer('**', '**') }, el('strong', {}, 'G')),
    el('button', { type: 'button', title: 'Italique', onclick: () => inserer('*', '*') }, el('em', {}, 'I')),
    el('button', { type: 'button', title: 'Intertitre', onclick: () => inserer('\n## ', '\n', 'Intertitre') }, 'Titre'),
    el('button', { type: 'button', title: 'Sous-intertitre', onclick: () => inserer('\n### ', '\n', 'Sous-titre') }, 'Sous-titre'),
    el('button', { type: 'button', title: 'Liste', onclick: () => inserer('\n- ', '', 'élément') }, '• Liste'),
    el('button', { type: 'button', title: 'Citation', onclick: () => inserer('\n> ', '', 'citation') }, '❝ Citation'),
    el('button', { type: 'button', title: 'Lien vers un autre article', onclick: () => choisirLien(articles, inserer) }, '🔗 Lien interne'),
    el('button', { type: 'button', title: 'Lien externe', onclick: () => {
      const url = prompt('Adresse du lien (https://…)');
      if (url && /^https:\/\//.test(url)) inserer('[', `](${url})`, 'texte du lien');
    } }, '↗ Lien externe'),
  );

  const ongletTexte = el('button', { role: 'tab', 'aria-selected': 'true', type: 'button' }, 'Texte');
  const ongletApercu = el('button', { role: 'tab', 'aria-selected': 'false', type: 'button' }, 'Aperçu');
  ongletTexte.onclick = () => basculer(false);
  ongletApercu.onclick = () => basculer(true);
  function basculer(voirApercu) {
    ongletTexte.setAttribute('aria-selected', String(!voirApercu));
    ongletApercu.setAttribute('aria-selected', String(voirApercu));
    zoneCorps.hidden = voirApercu; outils.hidden = voirApercu; apercu.hidden = !voirApercu;
    if (voirApercu) {
      const html = window.marked ? window.marked.parse(zoneCorps.value) : zoneCorps.value;
      apercu.innerHTML = window.DOMPurify ? window.DOMPurify.sanitize(html) : '';
    }
  }

  // Panneau de droite : aperçu Google et contrôles.
  const google = el('div', { class: 'carte google' });
  const controles = el('ul', { class: 'controles' });
  const boutonEnregistrer = el('button', { class: 'bouton', type: 'button', onclick: enregistrer }, nouveau ? 'Publier' : 'Enregistrer');
  const panneau = el('aside', { class: 'panneau' },
    el('div', { class: 'carte' }, el('h2', {}, 'Dans Google'), google),
    el('div', { class: 'carte' }, el('h2', {}, 'Contrôles'), controles),
    el('div', { class: 'carte', style: 'display:grid;gap:10px' },
      boutonEnregistrer,
      !nouveau && el('a', { class: 'bouton discret', href: site.url + `/blog/${slugDe(donnees.chemin)}/`, target: '_blank', rel: 'noopener' }, 'Voir en ligne ↗'),
      el('p', { class: 'legende', style: 'margin:0' }, 'Publié sur le site en une à deux minutes.'),
    ),
  );

  function majPanneau() {
    const titreGoogle = entete.seo_title || entete.title || 'Titre de l\'article';
    const desc = entete.meta_desc || 'Description de l\'article…';
    const slug = nouveau ? fabriquerSlug(entete.title || '') : slugDe(donnees.chemin);
    google.replaceChildren(
      el('div', { class: 'url' }, `${site.nom} › blog › ${slug || '…'}`),
      el('div', { class: 'titre' }, titreGoogle.length > 62 ? titreGoogle.slice(0, 60) + '…' : titreGoogle),
      el('div', { class: 'desc' }, desc.length > 160 ? desc.slice(0, 158) + '…' : desc),
    );
    const corps = zoneCorps.value;
    const mots = (corps.replace(/<[^>]+>|\{%[\s\S]*?%\}/g, ' ').match(/[\p{L}\p{N}][\p{L}\p{N}'’·-]*/gu) || []).length;
    const liens = new Set([...corps.matchAll(/\]\((\/[^)\s#]*)|href="(\/[^"#]*)/g)].map((m) => m[1] || m[2])).size;
    const meta = (entete.meta_desc || '').length;
    const obj = OBJECTIFS[site.id];
    const regles = [
      [meta >= 110 && meta <= 165, `Description Google : ${meta} caractères (110 à 165)`],
      [!entete.seo_title || entete.seo_title.length <= 70, 'Titre Google de 70 caractères au plus'],
      [liens >= 3, `${liens} lien${liens > 1 ? 's' : ''} vers d'autres pages du site (au moins 3, idéal ${obj.liens})`],
      [mots >= obj.mots[0], `${mots} mots (conseillé : ${obj.mots[0]} à ${obj.mots[1]})`],
      [!!(entete.hero_alt || entete.illustration_alt), "L'image a une description"],
      [String(entete.date || '').slice(0, 10) <= aujourdhui(), "La date n'est pas dans le futur"],
      [!/\[À COMPLÉTER\]/i.test(corps), 'Aucun passage « à compléter »'],
    ];
    controles.replaceChildren(...regles.map(([ok, texte]) => el('li', { class: ok ? 'ok' : 'ko' }, texte)));
  }
  zoneCorps.addEventListener('input', () => { modifie = true; majPanneau(); });
  majPanneau();

  async function enregistrer() {
    boutonEnregistrer.disabled = true;
    try {
      if (nouveau) {
        const r = await api(`${site.id}/article`, { method: 'POST', body: { entete, corps: zoneCorps.value } });
        modifie = false;
        etat.articles = null;
        notifier('Article publié ! Il sera en ligne dans une à deux minutes.');
        location.hash = `#/article/${encodeURIComponent(r.chemin)}`;
      } else {
        const r = await api(`${site.id}/article`, { method: 'PUT', body: { chemin: donnees.chemin, sha, entete, corps: zoneCorps.value } });
        sha = r.sha;
        modifie = false;
        etat.articles = null;
        notifier('Enregistré. La mise en ligne prend une à deux minutes.');
      }
    } catch (e) {
      notifier(e.message, true);
    } finally {
      boutonEnregistrer.disabled = false;
    }
  }

  window.onbeforeunload = () => (modifie ? true : undefined);
  window.addEventListener('hashchange', () => { window.onbeforeunload = null; }, { once: true });

  contenu.replaceChildren(
    el('div', { class: 'entete-vue' },
      el('div', {}, el('a', { href: '#/articles' }, '← Tous les articles'), el('h1', {}, nouveau ? 'Nouvel article' : (entete.title || 'Article'))),
    ),
    el('div', { class: 'editeur' },
      el('div', { class: 'champs' },
        ...champs,
        el('div', { class: 'champ' },
          el('label', { for: 'corps' }, "Texte de l'article"),
          el('div', { class: 'onglets', role: 'tablist' }, ongletTexte, ongletApercu),
          outils, zoneCorps, apercu,
          el('p', { class: 'aide' }, 'Mise en forme : **gras**, *italique*, « ## » en début de ligne pour un intertitre, « - » pour une liste.'),
        ),
      ),
      panneau,
    ),
  );
}

function slugDe(chemin) {
  return chemin.replace(/^.*\//, '').replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/, '');
}
function fabriquerSlug(titre) {
  return titre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[’']/g, '-').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
}

function champFormulaire(c, entete, articles, auChangement) {
  const id = `champ-${c.nom}`;
  const valeur = entete[c.nom];
  const conteneur = el('div', { class: 'champ' });
  const compteur = (c.min || c.max) ? el('span', { class: 'compteur' }) : null;
  const majCompteur = (v) => {
    if (!compteur) return;
    const n = String(v || '').length;
    compteur.textContent = c.min ? `${n} / ${c.min}–${c.max}` : `${n} / ${c.max}`;
    compteur.className = 'compteur ' + ((c.min ? n >= c.min : true) && n <= c.max ? 'ok' : 'ko');
  };
  const changer = (v) => { entete[c.nom] = v; majCompteur(v); auChangement(); };

  let saisie;
  if (c.type === 'texte' || c.type === 'zone') {
    saisie = el(c.type === 'zone' ? 'textarea' : 'input', { id, type: c.type === 'texte' ? 'text' : null });
    saisie.value = valeur ?? '';
    saisie.addEventListener('input', () => changer(saisie.value));
  } else if (c.type === 'date') {
    saisie = el('input', { id, type: 'date', max: aujourdhui() });
    saisie.value = String(valeur || '').slice(0, 10);
    saisie.addEventListener('change', () => {
      // On garde l'heure d'origine si l'article en avait une.
      const heure = String(entete.date || '').slice(10);
      changer(saisie.value + (heure && heure.startsWith('T') ? heure : ''));
    });
  } else if (c.type === 'choix') {
    const options = c.options === 'categories' ? etat.site.categories : c.options;
    saisie = el('select', { id }, el('option', { value: '' }, '—'), ...options.map((o) => el('option', { value: o, selected: o === valeur }, o)));
    saisie.addEventListener('change', () => changer(saisie.value));
  } else if (c.type === 'case') {
    saisie = el('input', { id, type: 'checkbox', checked: valeur === true });
    saisie.addEventListener('change', () => changer(saisie.checked));
    conteneur.append(el('label', { class: 'case' }, saisie, c.libelle));
    return conteneur;
  } else if (c.type === 'image' || c.type === 'image-nom') {
    const vignette = el('img', { alt: '' });
    const legende = el('span', { class: 'legende' });
    const majImage = (v) => {
      const src = c.type === 'image' ? v : (v ? `${etat.site.url}/${etat.site.images.dossier}/${v}-480.webp` : '');
      if (src) vignette.src = c.type === 'image' ? etat.site.url + src : src; else vignette.removeAttribute('src');
      legende.textContent = v ? String(v).split('/').pop() : 'Aucune image';
    };
    majImage(valeur);
    saisie = el('div', { class: 'vignette-choisie' }, vignette,
      el('div', {}, legende, el('br'), el('button', { type: 'button', class: 'bouton discret', onclick: async () => {
        const choisie = await choisirImage();
        if (!choisie) return;
        const v = c.type === 'image' ? `/${etat.site.images.dossier}/${choisie}-${Math.max(...etat.site.images.tailles)}.webp` : choisie;
        changer(v); majImage(v);
      } }, 'Choisir une image')));
  } else if (c.type === 'articles') {
    const actuels = Array.isArray(valeur) ? valeur : [];
    saisie = el('select', { id, multiple: true, size: 6 },
      ...articles.map((a) => el('option', { value: a.slug, selected: actuels.includes(a.slug) }, a.titre)));
    saisie.addEventListener('change', () => changer([...saisie.selectedOptions].map((o) => o.value)));
    c = { ...c, aide: 'Maintenez Ctrl (ou Cmd sur Mac) pour en choisir plusieurs.' };
  }
  conteneur.append(el('label', { for: id }, c.libelle, c.requis ? ' *' : '', compteur || ''), saisie, c.aide ? el('div', { class: 'aide' }, c.aide) : '');
  majCompteur(valeur);
  return conteneur;
}

// Fenêtre de choix d'un article à lier.
function choisirLien(articles, inserer) {
  const dlg = el('dialog');
  const recherche = el('input', { class: 'recherche', type: 'search', placeholder: 'Chercher un article…', style: 'width:100%;margin-bottom:12px' });
  const liste = el('div', { class: 'liste', style: 'max-height:60vh;overflow:auto' });
  const pages = [['Réserver', '/reserver/'], ['Lecture de tirage', '/lecture-de-tirage/'], ['Formation', '/formation-tarot/'], ['Carte cadeau', '/carte-cadeau/'], ['Événements', '/evenements/'], ['Auréa', '/aurea/']];
  const dessiner = () => {
    const q = recherche.value.toLowerCase();
    const elements = [
      ...(etat.site.id === 'voyance' ? pages.map(([t, u]) => ({ titre: `Page : ${t}`, url: u })) : []),
      ...articles.map((a) => ({ titre: a.titre, url: `/blog/${a.slug}/` })),
    ].filter((x) => !q || x.titre.toLowerCase().includes(q));
    liste.replaceChildren(...elements.map((x) => el('button', { class: 'ligne', type: 'button', onclick: () => { dlg.close(); inserer('[', `](${x.url})`, 'texte du lien'); } },
      el('div', {}, el('div', { class: 'ligne-titre' }, x.titre), el('div', { class: 'ligne-meta' }, x.url)))));
  };
  recherche.addEventListener('input', dessiner);
  dessiner();
  dlg.append(el('h2', {}, 'Lier vers…'), recherche, liste, el('button', { class: 'bouton discret', type: 'button', style: 'margin-top:12px', onclick: () => dlg.close() }, 'Annuler'));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

// Fenêtre de choix d'une image (renvoie son nom, ou null).
function choisirImage() {
  return new Promise(async (resoudre) => {
    const dlg = el('dialog');
    const galerie = el('div', { class: 'galerie', style: 'max-height:60vh;overflow:auto' }, el('p', {}, 'Chargement…'));
    dlg.append(el('h2', {}, 'Choisir une image'), galerie,
      el('div', { style: 'display:flex;gap:10px;margin-top:14px' },
        el('a', { class: 'bouton discret', href: '#/images', onclick: () => dlg.close() }, '+ Ajouter une image'),
        el('button', { class: 'bouton discret', type: 'button', onclick: () => dlg.close() }, 'Annuler')));
    let choix = null;
    dlg.addEventListener('close', () => { dlg.remove(); resoudre(choix); });
    document.body.append(dlg);
    dlg.showModal();
    const images = await chargerImages();
    galerie.replaceChildren(...images.map((i) => el('figure', {},
      el('button', { type: 'button', onclick: () => { choix = i.nom; dlg.close(); } },
        el('img', { src: i.apercu, alt: '', loading: 'lazy' }), el('figcaption', {}, i.nom)))));
  });
}

// ── Sujets de l'article automatique ─────────────────────────────────
async function vueSujets() {
  let { sha, sujets } = await api(`${etat.site.id}/sujets`);
  let modifie = false;
  const liste = el('div', { class: 'liste' });
  const boutonEnregistrer = el('button', { class: 'bouton', type: 'button', disabled: true }, 'Enregistrer');
  const marquer = () => { modifie = true; boutonEnregistrer.disabled = false; };
  const libelles = { a_ecrire: 'À écrire', ecrit: 'Écrit', pause: 'En pause' };

  function dessiner() {
    const prochain = sujets.findIndex((s) => s.statut === 'a_ecrire' && !s.manque);
    liste.replaceChildren(...sujets.map((s, i) => {
      const statut = el('select', { 'aria-label': 'Statut' }, ...Object.entries(libelles).map(([v, t]) => el('option', { value: v, selected: s.statut === v }, t)));
      statut.onchange = () => { s.statut = statut.value; marquer(); dessiner(); };
      const titre = el('input', { type: 'text', 'aria-label': 'Titre' });
      titre.value = s.titre;
      titre.oninput = () => { s.titre = titre.value; marquer(); };
      const angle = el('textarea', { rows: 4, 'aria-label': 'Angle' });
      angle.value = (s.angle || '').trim();
      angle.oninput = () => { s.angle = angle.value; marquer(); };
      const requetes = el('textarea', { rows: 3, 'aria-label': 'Recherches visées' });
      requetes.value = (s.requetes || []).join('\n');
      requetes.oninput = () => { s.requetes = requetes.value.split('\n').map((x) => x.trim()).filter(Boolean); marquer(); };
      const reponse = el('textarea', { rows: 2, 'aria-label': 'Votre réponse' });
      reponse.value = s.reponse_natacha || '';
      reponse.oninput = () => {
        if (reponse.value.trim()) s.reponse_natacha = reponse.value; else delete s.reponse_natacha;
        marquer();
      };
      const deplacer = (sens) => {
        const j = i + sens;
        if (j < 0 || j >= sujets.length) return;
        [sujets[i], sujets[j]] = [sujets[j], sujets[i]];
        marquer(); dessiner();
      };
      return el('div', { class: `sujet${i === prochain ? ' prochain' : ''}` },
        el('div', { class: 'ordre' },
          el('button', { class: 'bouton-icone', type: 'button', title: 'Monter', 'aria-label': 'Monter', onclick: () => deplacer(-1) }, '↑'),
          el('button', { class: 'bouton-icone', type: 'button', title: 'Descendre', 'aria-label': 'Descendre', onclick: () => deplacer(1) }, '↓')),
        el('div', {},
          i === prochain && el('span', { class: 'pastille ok' }, 'Prochain à sortir'),
          s.manque && el('span', { class: 'pastille attention' }, `En attente de vous : ${s.manque}`),
          titre,
          el('details', {}, el('summary', {}, 'Détails : angle, recherches visées, votre réponse'),
            el('label', { class: 'legende' }, 'Angle de l\'article'), angle,
            el('label', { class: 'legende' }, 'Recherches visées (une par ligne)'), requetes,
            el('label', { class: 'legende' }, 'Votre réponse ou consigne (l\'article automatique la respecte)'), reponse)),
        statut);
    }));
  }

  boutonEnregistrer.onclick = async () => {
    boutonEnregistrer.disabled = true;
    try {
      const r = await api(`${etat.site.id}/sujets`, { method: 'PUT', body: { sha, sujets } });
      sha = r.sha; modifie = false;
      notifier('Liste des sujets enregistrée.');
    } catch (e) {
      notifier(e.message, true);
      boutonEnregistrer.disabled = false;
    }
  };

  const ajouter = () => {
    const titre = prompt('Titre du nouveau sujet (la question que se posent vos client·es)');
    if (!titre) return;
    sujets.unshift({ slug: fabriquerSlug(titre), titre, requetes: [], angle: '', statut: 'pause' });
    marquer(); dessiner();
    notifier('Sujet ajouté en haut, en pause. Passez-le en « À écrire » quand il est prêt.');
  };

  window.onbeforeunload = () => (modifie ? true : undefined);
  window.addEventListener('hashchange', () => { window.onbeforeunload = null; }, { once: true });
  dessiner();
  contenu.replaceChildren(
    el('div', { class: 'entete-vue' },
      el('div', {}, el('h1', {}, 'Sujets à venir'),
        el('p', { class: 'intro', style: 'margin:0' }, "L'article automatique prend le premier sujet « À écrire ». Montez ou descendez un sujet pour changer l'ordre.")),
      el('div', { style: 'display:flex;gap:10px' }, el('button', { class: 'bouton discret', type: 'button', onclick: ajouter }, '+ Nouveau sujet'), boutonEnregistrer),
    ),
    liste,
  );
}

// ── Réglages : tarifs, promotion, horaires ──────────────────────────
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

async function vueReglages() {
  const site = etat.site;
  const schema = site.reglages;
  if (!schema) {
    contenu.replaceChildren(el('h1', {}, 'Réglages'), el('p', { class: 'intro' }, "Ce site n'a pas encore de réglages."));
    return;
  }
  const r = await api(`${site.id}/reglages`);
  if (r.absent) {
    contenu.replaceChildren(
      el('h1', {}, 'Réglages'),
      el('div', { class: 'carte' },
        el('h2', {}, 'Bientôt disponible'),
        el('p', {}, 'Les réglages (tarifs, promotion, horaires) seront modifiables ici dès que le site aura déménagé sur Cloudflare. Tout est déjà prêt de mon côté.')),
    );
    return;
  }
  let sha = r.sha;
  const valeurs = { ...r.valeurs };
  const initiales = JSON.stringify(valeurs);
  const boutonEnregistrer = el('button', { class: 'bouton', type: 'button', disabled: true }, 'Enregistrer');
  const marquer = () => { boutonEnregistrer.disabled = JSON.stringify(valeurs) === initiales && !boutonEnregistrer.dataset.force; };

  function champ(c) {
    const id = `r-${c.cle.replace(/\W/g, '-')}`;
    const v = valeurs[c.cle];
    let saisie;
    if (c.type === 'prix') {
      saisie = el('div', { class: 'prix-saisie' },
        el('input', { id, type: 'text', inputmode: 'decimal', value: v ?? '', placeholder: c.facultatif ? 'aucun' : '',
          oninput: (e) => { const t = e.target.value.trim(); valeurs[c.cle] = t === '' ? null : t; marquer(); } }),
        el('span', {}, schema.devise));
    } else if (c.type === 'case') {
      saisie = el('label', { class: 'case' },
        el('input', { id, type: 'checkbox', checked: v === true, onchange: (e) => { valeurs[c.cle] = e.target.checked; marquer(); } }),
        c.libelle);
      return el('div', { class: 'champ' }, saisie);
    } else if (c.type === 'plages') {
      const plages = (v || []).map((p) => ({ ...p, jours: [...(p.jours || [])] }));
      valeurs[c.cle] = plages;
      const boite = el('div', { class: 'plages' });
      const dessiner = () => {
        const prises = (moi) => new Set(plages.filter((p) => p !== moi).flatMap((p) => p.jours));
        boite.replaceChildren(
          ...plages.map((p, i) => el('div', { class: 'plage' },
            el('div', { class: 'jours', role: 'group', 'aria-label': `Jours de la plage ${i + 1}` },
              ...JOURS.map((j) => {
                const ailleurs = prises(p).has(j);
                return el('label', { class: `jour${ailleurs ? ' pris' : ''}`, title: ailleurs ? 'Déjà dans une autre ligne' : null },
                  el('input', { type: 'checkbox', checked: p.jours.includes(j), disabled: ailleurs, onchange: (e) => {
                    p.jours = JOURS.filter((x) => (x === j ? e.target.checked : p.jours.includes(x)));
                    marquer(); dessiner();
                  } }),
                  el('span', {}, j.slice(0, 3)));
              })),
            el('div', { class: 'heures' },
              el('label', {}, 'de ', el('input', { type: 'time', value: p.ouverture || '', oninput: (e) => { p.ouverture = e.target.value; marquer(); } })),
              el('label', {}, ' à ', el('input', { type: 'time', value: p.fermeture || '', oninput: (e) => { p.fermeture = e.target.value; marquer(); } })),
              plages.length > 1 && el('button', { class: 'bouton discret petit', type: 'button', onclick: () => { plages.splice(i, 1); marquer(); dessiner(); } }, 'Retirer'))),
          ),
          prises(null).size < 7 && el('button', { class: 'bouton discret', type: 'button', onclick: () => {
            plages.push({ jours: [], ouverture: '10:00', fermeture: '15:00' }); marquer(); dessiner();
          } }, '+ Ajouter des horaires différents pour d\'autres jours'),
        );
      };
      dessiner();
      return el('div', { class: 'champ champ-large' }, el('label', {}, c.libelle), boite);
    } else if (c.type === 'jours') {
      const choisis = new Set(v || []);
      saisie = el('div', { class: 'jours', role: 'group', 'aria-label': c.libelle },
        ...JOURS.map((j) => el('label', { class: 'jour' },
          el('input', { type: 'checkbox', checked: choisis.has(j), onchange: (e) => {
            if (e.target.checked) choisis.add(j); else choisis.delete(j);
            valeurs[c.cle] = JOURS.filter((x) => choisis.has(x)); marquer();
          } }),
          el('span', {}, j.slice(0, 3)))));
    } else {
      const type = { date: 'date', heure: 'time' }[c.type] || 'text';
      saisie = el('input', { id, type, value: v ?? '', maxlength: c.max || null,
        oninput: (e) => { valeurs[c.cle] = e.target.value === '' ? null : e.target.value; marquer(); } });
    }
    return el('div', { class: 'champ' },
      el('label', { for: id }, c.libelle),
      saisie,
      c.aide && el('div', { class: 'aide' }, c.aide));
  }

  boutonEnregistrer.onclick = async () => {
    boutonEnregistrer.disabled = true;
    try {
      const res = await api(`${site.id}/reglages`, { method: 'PUT', body: { sha, valeurs } });
      sha = res.sha;
      notifier(res.inchange ? 'Rien n\'a changé.' : 'Réglages enregistrés. Le site se met à jour en une à deux minutes.');
      afficher();
    } catch (e) {
      notifier(e.message, true);
      boutonEnregistrer.disabled = false;
    }
  };

  window.onbeforeunload = () => (JSON.stringify(valeurs) !== initiales ? true : undefined);
  window.addEventListener('hashchange', () => { window.onbeforeunload = null; }, { once: true });

  contenu.replaceChildren(
    el('div', { class: 'entete-vue' },
      el('div', {}, el('h1', {}, 'Réglages'),
        el('p', { class: 'intro', style: 'margin:0' }, `Tarifs, promotion et horaires affichés sur ${site.nom}. Un changement ici se reporte sur toutes les pages qui affichent ce prix.`)),
      boutonEnregistrer),
    el('div', { class: 'reglages' },
      ...schema.groupes.map((g) => el('section', { class: 'carte groupe' },
        el('h2', {}, g.titre),
        g.note && el('p', { class: 'note' }, g.note),
        el('div', { class: 'champs-reglages' }, ...g.champs.map(champ))))),
    el('p', { class: 'aide-legale' },
      'Prix barré : la loi demande qu\'il corresponde au prix le plus bas que tu as pratiqué dans les 30 jours avant la promotion (article L112-1-1 du code de la consommation).'),
  );
}

// ── Images ──────────────────────────────────────────────────────────
async function vueImages() {
  const images = await chargerImages();
  const site = etat.site;
  const entree = el('input', { type: 'file', accept: 'image/*', hidden: true });
  const depot = el('div', { class: 'depot', tabindex: '0', role: 'button' },
    el('p', { style: 'margin:0 0 6px;font-weight:600' }, 'Déposez une photo ici, ou cliquez pour la choisir'),
    el('p', { class: 'legende', style: 'margin:0' }, `Elle sera recadrée au format 3:2 et préparée en ${site.images.tailles.length} tailles optimisées pour le web.`));
  depot.onclick = () => entree.click();
  depot.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') entree.click(); };
  depot.ondragover = (e) => { e.preventDefault(); depot.classList.add('survol'); };
  depot.ondragleave = () => depot.classList.remove('survol');
  depot.ondrop = (e) => { e.preventDefault(); depot.classList.remove('survol'); if (e.dataTransfer.files[0]) televerser(e.dataTransfer.files[0]); };
  entree.onchange = () => entree.files[0] && televerser(entree.files[0]);

  async function televerser(fichier) {
    const nom = prompt('Nom de l\'image (quelques mots qui décrivent la photo) :', fichier.name.replace(/\.[^.]+$/, ''));
    if (!nom) return;
    notifier('Préparation de l\'image…');
    try {
      const bitmap = await createImageBitmap(fichier);
      const fichiers = [];
      for (const largeur of site.images.tailles) {
        fichiers.push({ largeur, base64: await recadrer(bitmap, largeur, Math.round(largeur / site.images.ratio)) });
      }
      const r = await api(`${site.id}/images`, { method: 'POST', body: { nom, fichiers } });
      etat.images = null;
      notifier(`Image « ${r.nom} » ajoutée. Elle sera en ligne dans une à deux minutes.`);
      vueImages();
    } catch (e) {
      notifier(e.message, true);
    }
  }

  contenu.replaceChildren(
    el('h1', {}, 'Images'),
    el('p', { class: 'intro' }, 'Pour vos articles : jamais de carte face visible ni de texte lisible dans les images générées.'),
    depot, entree,
    el('h2', { style: 'margin-top:28px' }, `${images.length} images`),
    el('div', { class: 'galerie' }, ...images.map((i) => el('figure', {}, el('img', { src: i.apercu, alt: '', loading: 'lazy' }), el('figcaption', {}, i.nom)))),
  );
}

// Recadre au centre et exporte en WebP, en base64.
async function recadrer(bitmap, largeur, hauteur) {
  const ratioCible = largeur / hauteur;
  let sw = bitmap.width, sh = bitmap.height, sx = 0, sy = 0;
  if (sw / sh > ratioCible) { sw = sh * ratioCible; sx = (bitmap.width - sw) / 2; } else { sh = sw / ratioCible; sy = (bitmap.height - sh) / 2; }
  const canvas = new OffscreenCanvas(largeur, hauteur);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, largeur, hauteur);
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 });
  if (blob.type !== 'image/webp') throw new Error('Votre navigateur ne sait pas produire du WebP : utilisez Chrome, Edge ou Firefox.');
  const octets = new Uint8Array(await blob.arrayBuffer());
  let binaire = '';
  for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(binaire);
}

demarrer();
