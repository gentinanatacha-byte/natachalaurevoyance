import { parse, stringify } from 'yaml';

const OPTIONS_YAML = { lineWidth: 0, defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN' };

// Sépare l'en-tête (front matter) et le corps d'un article Markdown.
export function lireArticle(texte) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(texte);
  if (!m) return { entete: {}, corps: texte };
  const entete = parse(m[1], { schema: 'core' }) || {};
  return { entete, corps: m[2].replace(/^\r?\n/, '') };
}

// Reconstruit le fichier. Les champs vides sont retirés, sauf les cases à cocher.
export function ecrireArticle(entete, corps) {
  const propre = {};
  for (const [cle, valeur] of Object.entries(entete)) {
    if (valeur === '' || valeur === null || valeur === undefined) continue;
    if (Array.isArray(valeur) && valeur.length === 0) continue;
    propre[cle] = valeur;
  }
  const yaml = stringify(propre, OPTIONS_YAML)
    // Les booléens, nombres et listes restent sans guillemets.
    .replace(/^(\s*\w+): "(true|false)"$/gm, '$1: $2')
    // Jekyll lit la date telle quelle, sans guillemets, comme dans les articles existants.
    .replace(/^date: "([0-9T:.+-]+)"$/m, 'date: $1');
  return `---\n${yaml}---\n\n${corps.replace(/^\s+/, '')}${corps.endsWith('\n') ? '' : '\n'}`;
}

// Le slug d'un article est le nom de fichier sans la date ni l'extension.
export function slugDuFichier(nom) {
  return nom.replace(/^.*\//, '').replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/, '');
}

// Transforme un titre en slug lisible : minuscules, sans accents, tirets.
export function fabriquerSlug(titre) {
  return titre
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’']/g, '-')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
}

// Liens internes du corps : /blog/..., /reserver/ etc. (pas les liens externes).
export function liensInternes(corps) {
  const liens = new Set();
  const re = /\]\((\/[^)\s#]*)|href="(\/[^"#]*)/g;
  let m;
  while ((m = re.exec(corps))) liens.add(m[1] || m[2]);
  return [...liens];
}

export function compterMots(corps) {
  const texte = corps
    .replace(/<[^>]+>/g, ' ')
    .replace(/\{%[\s\S]*?%\}/g, ' ')
    .replace(/[#*_>`\[\]()]/g, ' ');
  return (texte.match(/[\p{L}\p{N}][\p{L}\p{N}'’·-]*/gu) || []).length;
}

// Pile de sujets : on garde le bandeau de commentaires du haut du fichier.
export function lireSujets(texte) {
  const bandeau = (texte.match(/^(?:#.*\r?\n|\s*\r?\n)*/) || [''])[0];
  return { bandeau, sujets: parse(texte, { schema: 'core' }) || [] };
}

export function ecrireSujets(bandeau, sujets) {
  const corps = stringify(sujets, { lineWidth: 0, defaultKeyType: 'PLAIN' })
    // Une ligne vide entre deux sujets, comme dans le fichier d'origine.
    .replace(/\n- /g, '\n\n- ');
  return `${bandeau.replace(/\s*$/, '')}\n\n${corps}`;
}
