// Les deux sites gérés par le tableau de bord.
// Chaque site décrit son dépôt GitHub, ses dossiers et les champs de ses articles.
// Les deux sites n'ont PAS le même format d'article : ne jamais les mélanger.

export const SITES = {
  voyance: {
    id: 'voyance',
    nom: 'natachalaurevoyance.fr',
    url: 'https://natachalaurevoyance.fr',
    depot: 'gentinanatacha-byte/natachalaurevoyance',
    branche: 'main',
    articles: '_posts',
    sujets: '_data/sujets-blog.yml',
    images: {
      dossier: 'assets/images/blog',
      // Chaque visuel existe en deux tailles, au ratio 3:2.
      tailles: [1400, 760],
      ratio: 3 / 2,
      declaration: null,
    },
    lienArticle: (slug) => `/blog/${slug}/`,
    categories: [
      'Histoire & Symbolisme', 'Voyance pratique', 'Pratique', 'Réflexion',
      'Comprendre', 'Outils & Pratiques', 'Histoire',
    ],
    champs: [
      { nom: 'title', libelle: "Titre de l'article", type: 'texte', requis: true },
      { nom: 'title_html', libelle: 'Titre avec mots en doré', type: 'texte', aide: 'Entourez les mots à mettre en doré avec <em> et </em>.' },
      { nom: 'lead', libelle: 'Chapeau (résumé affiché sous le titre)', type: 'zone', requis: true },
      { nom: 'seo_title', libelle: 'Titre pour Google', type: 'texte', max: 70, aide: '70 caractères au plus.' },
      { nom: 'meta_desc', libelle: 'Description pour Google', type: 'zone', min: 110, max: 165, requis: true, aide: 'Entre 110 et 165 caractères.' },
      { nom: 'category', libelle: 'Catégorie', type: 'choix', options: 'categories' },
      { nom: 'date', libelle: 'Date de publication', type: 'date', requis: true },
      { nom: 'read_time', libelle: 'Temps de lecture', type: 'texte', aide: 'Par exemple « 7 min ».' },
      { nom: 'hero_image', libelle: "Image d'en-tête", type: 'image' },
      { nom: 'hero_alt', libelle: "Description de l'image", type: 'texte', requis: true },
      { nom: 'related', libelle: 'Articles liés (3)', type: 'articles' },
      { nom: 'draft', libelle: 'Brouillon (ne pas publier)', type: 'case' },
    ],
  },
  events: {
    id: 'events',
    nom: 'tarot-events.ch',
    url: 'https://tarot-events.ch',
    depot: 'gentinanatacha-byte/tarot-events',
    branche: 'main',
    articles: '_posts',
    sujets: '_data/sujets-blog.yml',
    images: {
      dossier: 'assets/images',
      tailles: [1000, 768, 480],
      ratio: 3 / 2,
      // Ce site lit les dimensions de chaque visuel dans ce fichier.
      declaration: '_data/images.yml',
    },
    lienArticle: (slug) => `/blog/${slug}/`,
    categories: [],
    champs: [
      { nom: 'title', libelle: "Titre de l'article", type: 'texte', requis: true },
      { nom: 'chapo', libelle: 'Chapeau (résumé affiché sous le titre)', type: 'zone', requis: true },
      { nom: 'seo_title', libelle: 'Titre pour Google', type: 'texte', max: 70, aide: '70 caractères au plus.' },
      { nom: 'meta_desc', libelle: 'Description pour Google', type: 'zone', min: 110, max: 165, requis: true, aide: 'Entre 110 et 165 caractères.' },
      { nom: 'date', libelle: 'Date de publication', type: 'date', requis: true },
      { nom: 'lang', libelle: 'Langue', type: 'choix', options: ['fr', 'en', 'de'] },
      { nom: 'illustration', libelle: "Image d'en-tête", type: 'image-nom', aide: 'Nom du visuel, sans dossier ni extension.' },
      { nom: 'illustration_alt', libelle: "Description de l'image", type: 'texte', requis: true },
    ],
  },
};

// Les seuls chemins que le tableau de bord a le droit de lire ou d'écrire.
export function cheminAutorise(site, chemin, ecriture = false) {
  if (typeof chemin !== 'string' || chemin.includes('..') || chemin.startsWith('/')) return false;
  if (chemin === site.sujets) return true;
  if (site.images.declaration && chemin === site.images.declaration) return true;
  if (new RegExp(`^${site.articles}/\\d{4}-\\d{2}-\\d{2}-[a-z0-9-]+\\.md$`).test(chemin)) return true;
  if (!ecriture && chemin.startsWith(site.images.dossier + '/')) return true;
  if (ecriture && new RegExp(`^${site.images.dossier}/[a-z0-9-]+-\\d+\\.webp$`).test(chemin)) return true;
  return false;
}
