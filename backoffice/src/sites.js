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
    reglages: {
      fichier: '_data/reglages.yml',
      devise: '€',
      groupes: [
        {
          titre: 'Consultations à domicile (Nice)',
          champs: [
            { cle: 'tarifs.generale_domicile', libelle: 'Voyance Générale · 1 h', type: 'prix' },
            { cle: 'tarifs.approfondie_domicile', libelle: 'Voyance Approfondie · 1 h 30', type: 'prix' },
            { cle: 'tarifs.complete_domicile', libelle: 'Guidance Complète · 2 h', type: 'prix' },
            { cle: 'tarifs.libre_domicile', libelle: 'Voyance Libre · 1 h 30', type: 'prix' },
          ],
        },
        {
          titre: 'Consultations par téléphone',
          note: 'La réservation en ligne encaisse le prix réglé dans ton espace pro Auréa : pense à le changer aussi là-bas.',
          champs: [
            { cle: 'tarifs.flash_telephone', libelle: 'Tirage Flash · 30 min', type: 'prix' },
            { cle: 'tarifs.generale_telephone', libelle: 'Voyance Générale · 1 h', type: 'prix' },
            { cle: 'tarifs.approfondie_telephone', libelle: 'Voyance Approfondie · 1 h 30', type: 'prix' },
            { cle: 'tarifs.complete_telephone', libelle: 'Guidance Complète · 2 h', type: 'prix' },
            { cle: 'tarifs.libre_telephone', libelle: 'Voyance Libre · 1 h 30', type: 'prix' },
          ],
        },
        {
          titre: 'Cours et formation',
          champs: [
            { cle: 'tarifs.cours_visio', libelle: 'Cours particulier en visio · 1 h', type: 'prix' },
            { cle: 'tarifs.cours_domicile', libelle: 'Cours particulier à domicile · 1 h', type: 'prix' },
            { cle: 'tarifs.formation_visio', libelle: 'Journée de formation en visio (par personne)', type: 'prix', aide: 'Le minimum affiché pour la journée est calculé tout seul : ce prix × 4 personnes.' },
            { cle: 'tarifs.formation_presentiel', libelle: 'Journée de formation en présentiel (par personne)', type: 'prix' },
          ],
        },
        {
          titre: 'Événements',
          champs: [
            { cle: 'tarifs.evenement_des', libelle: 'Animation, à partir de', type: 'prix' },
            { cle: 'tarifs.evenement_tenue', libelle: 'Option tenue accordée au thème', type: 'prix' },
          ],
        },
        {
          titre: 'Lecture écrite de tirage',
          note: 'Le prix encaissé est celui de ton lien de paiement Stripe : change-le aussi dans Stripe.',
          champs: [
            { cle: 'lecture_ecrite.prix', libelle: 'Prix', type: 'prix' },
            { cle: 'lecture_ecrite.prix_barre', libelle: 'Prix barré (laisser vide pour ne pas en afficher)', type: 'prix', facultatif: true, barre: 'lecture_ecrite.prix' },
          ],
        },
        {
          titre: 'Bandeau promotion (accueil)',
          note: 'Le bandeau disparaît tout seul le lendemain de la date de fin.',
          champs: [
            { cle: 'promo.active', libelle: 'Afficher le bandeau', type: 'case' },
            { cle: 'promo.titre', libelle: 'Titre', type: 'texte', max: 60 },
            { cle: 'promo.sous_titre', libelle: 'Sous-titre', type: 'texte', max: 90, facultatif: true },
            { cle: 'promo.prix', libelle: 'Prix', type: 'prix', facultatif: true },
            { cle: 'promo.prix_barre', libelle: 'Prix barré', type: 'prix', facultatif: true, barre: 'promo.prix' },
            { cle: 'promo.lien', libelle: 'Page vers laquelle mène le bandeau', type: 'lien', aide: 'Par exemple /carte-noel/ ou /reserver/.' },
            { cle: 'promo.fin', libelle: 'Dernier jour de la promotion', type: 'date', facultatif: true },
          ],
        },
        {
          titre: 'Horaires',
          champs: [
            { cle: 'horaires.jours', libelle: 'Jours de consultation', type: 'jours' },
            { cle: 'horaires.ouverture', libelle: 'De', type: 'heure' },
            { cle: 'horaires.fermeture', libelle: 'À', type: 'heure' },
          ],
        },
      ],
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
    reglages: {
      fichier: '_data/reglages.yml',
      devise: 'CHF',
      groupes: [
        {
          titre: 'Événements',
          note: 'Ces prix s\'affichent en français, en anglais et en allemand en même temps.',
          champs: [
            { cle: 'tarifs.evenement_des', libelle: 'Animation 2 heures, à partir de', type: 'prix' },
            { cle: 'tarifs.evenement_tenue', libelle: 'Option tenue accordée au thème', type: 'prix' },
          ],
        },
        {
          titre: 'Consultations à distance',
          champs: [
            { cle: 'tarifs.consultation_courte', libelle: 'Consultation courte · 30 min', type: 'prix' },
            { cle: 'tarifs.consultation', libelle: 'Consultation · 60 min', type: 'prix' },
            { cle: 'tarifs.bilan', libelle: 'Bilan approfondi · 90 min', type: 'prix' },
            { cle: 'tarifs.duo', libelle: 'Consultation en duo · 60 min', type: 'prix' },
            { cle: 'tarifs.lecture_ecrite', libelle: 'Lecture écrite', type: 'prix', aide: 'Le prix encaissé est celui du lien de paiement Stripe : change-le aussi dans Stripe.' },
          ],
        },
        {
          titre: 'Cours de tarot',
          champs: [
            { cle: 'tarifs.cours_seance', libelle: 'Séance individuelle en visio · 90 min', type: 'prix' },
            { cle: 'tarifs.cours_cycle', libelle: 'Cycle de quatre séances', type: 'prix', aide: 'Le prix par séance affiché est calculé tout seul (cycle ÷ 4).' },
            { cle: 'tarifs.formation_groupe', libelle: 'Journée de formation en groupe (par personne)', type: 'prix' },
          ],
        },
      ],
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
  if (site.reglages && chemin === site.reglages.fichier) return true;
  if (site.images.declaration && chemin === site.images.declaration) return true;
  if (new RegExp(`^${site.articles}/\\d{4}-\\d{2}-\\d{2}-[a-z0-9-]+\\.md$`).test(chemin)) return true;
  if (!ecriture && chemin.startsWith(site.images.dossier + '/')) return true;
  if (ecriture && new RegExp(`^${site.images.dossier}/[a-z0-9-]+-\\d+\\.webp$`).test(chemin)) return true;
  return false;
}
