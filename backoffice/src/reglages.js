// Réglages d'un site (_data/reglages.yml) : tarifs, promotion, horaires.
// On modifie le fichier « en place » pour garder les commentaires qui
// expliquent chaque réglage à Natacha.

import { parseDocument } from 'yaml';

export const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

const chemin = (cle) => cle.split('.');

function champs(schema) {
  return schema.groupes.flatMap((g) => g.champs);
}

// Lit les valeurs décrites par le schéma.
export function lireReglages(texte, schema) {
  const doc = parseDocument(texte);
  const valeurs = {};
  for (const c of champs(schema)) {
    let v = doc.getIn(chemin(c.cle));
    if (v && typeof v === 'object' && typeof v.toJSON === 'function') v = v.toJSON();
    valeurs[c.cle] = v ?? null;
  }
  return valeurs;
}

export class ErreurReglage extends Error {}

// Vérifie et nettoie une valeur saisie. Renvoie la valeur à écrire.
export function verifierValeur(c, v) {
  const vide = v === null || v === undefined || v === '';
  if (c.type === 'case') return v === true;
  if (vide) {
    // Vide = null : Jekyll le lit comme « rien », et le bloc concerné disparaît.
    if (c.facultatif) return null;
    throw new ErreurReglage(`« ${c.libelle} » est obligatoire.`);
  }
  switch (c.type) {
    case 'prix': {
      const n = Number(String(v).replace(',', '.'));
      if (!Number.isFinite(n) || n < 0 || n > 100000) throw new ErreurReglage(`« ${c.libelle} » : prix invalide.`);
      return Math.round(n * 100) / 100;
    }
    case 'texte': {
      const t = String(v).replace(/\s+/g, ' ').trim();
      if (c.max && t.length > c.max) throw new ErreurReglage(`« ${c.libelle} » : ${c.max} caractères au plus.`);
      if (/[<>{}]/.test(t)) throw new ErreurReglage(`« ${c.libelle} » : les signes < > { } ne sont pas acceptés.`);
      return t;
    }
    case 'lien': {
      const t = String(v).trim();
      if (!/^(\/[a-z0-9\-_/#.]*|https:\/\/[^\s"'<>]+)$/i.test(t)) {
        throw new ErreurReglage(`« ${c.libelle} » : une adresse qui commence par / ou par https://.`);
      }
      return t;
    }
    case 'date': {
      const t = String(v).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) throw new ErreurReglage(`« ${c.libelle} » : date invalide.`);
      return t;
    }
    case 'heure': {
      const t = String(v);
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw new ErreurReglage(`« ${c.libelle} » : heure invalide.`);
      return t;
    }
    case 'jours': {
      if (!Array.isArray(v) || v.length === 0) throw new ErreurReglage('Choisissez au moins un jour.');
      if (v.some((j) => !JOURS.includes(j))) throw new ErreurReglage('Jour inconnu.');
      return JOURS.filter((j) => v.includes(j));
    }
    case 'plages': {
      if (!Array.isArray(v) || v.length === 0) throw new ErreurReglage('Ajoutez au moins une plage d\'horaires.');
      if (v.length > 7) throw new ErreurReglage('Sept plages au plus.');
      const vus = new Set();
      return v.map((p, i) => {
        const jours = verifierValeur({ type: 'jours', libelle: 'Jours' }, p && p.jours);
        for (const j of jours) {
          if (vus.has(j)) throw new ErreurReglage(`Le ${j} est dans deux plages d'horaires.`);
          vus.add(j);
        }
        const ouverture = verifierValeur({ type: 'heure', libelle: `Plage ${i + 1}, début` }, p.ouverture);
        const fermeture = verifierValeur({ type: 'heure', libelle: `Plage ${i + 1}, fin` }, p.fermeture);
        if (fermeture <= ouverture) throw new ErreurReglage(`Plage ${i + 1} : l'heure de fin doit être après l'heure de début.`);
        return { jours, ouverture, fermeture };
      }).sort((a, b) => JOURS.indexOf(a.jours[0]) - JOURS.indexOf(b.jours[0]));
    }
    default:
      throw new ErreurReglage(`Type de réglage inconnu : ${c.type}`);
  }
}

// « du lundi au samedi », « le mardi et le jeudi », « tous les jours »…
export function texteJours(jours) {
  const idx = jours.map((j) => JOURS.indexOf(j)).sort((a, b) => a - b);
  if (idx.length === 7) return 'tous les jours';
  if (idx.length === 1) return `le ${JOURS[idx[0]]}`;
  const suivis = idx.every((n, i) => i === 0 || n === idx[i - 1] + 1);
  if (suivis && idx.length >= 3) return `du ${JOURS[idx[0]]} au ${JOURS[idx[idx.length - 1]]}`;
  const noms = idx.map((n) => JOURS[n]);
  return `le ${noms.slice(0, -1).join(', le ')} et le ${noms[noms.length - 1]}`;
}

// « 09:00 » → « 9h », « 18:30 » → « 18h30 »
function heureFr(h) {
  const [hh, mm] = h.split(':');
  return `${Number(hh)}h${mm === '00' ? '' : mm}`;
}

export function texteHeures(ouverture, fermeture) {
  return `de ${heureFr(ouverture)} à ${heureFr(fermeture)}`;
}

// « du lundi au vendredi de 9h à 19h, et le samedi de 10h à 15h »
export function textePlages(plages) {
  const morceaux = plages.map((p) => `${texteJours(p.jours)} ${texteHeures(p.ouverture, p.fermeture)}`);
  if (morceaux.length === 1) return morceaux[0];
  return `${morceaux.slice(0, -1).join(', ')}, et ${morceaux[morceaux.length - 1]}`;
}

// Applique les valeurs au fichier et renvoie le nouveau texte.
export function appliquerReglages(texte, schema, valeurs) {
  const doc = parseDocument(texte);
  const propres = {};
  for (const c of champs(schema)) {
    if (!(c.cle in valeurs)) continue;
    propres[c.cle] = verifierValeur(c, valeurs[c.cle]);
  }
  // Un prix barré doit être plus élevé que le prix : sinon ce serait
  // une fausse réduction.
  for (const c of champs(schema)) {
    if (!c.barre || propres[c.cle] === null || propres[c.cle] === undefined) continue;
    const prix = propres[c.barre] ?? doc.getIn(chemin(c.barre));
    if (prix !== null && prix !== undefined && propres[c.cle] <= Number(prix)) {
      throw new ErreurReglage(`« ${c.libelle} » doit être plus élevé que le prix, ou rester vide.`);
    }
  }
  for (const [cle, v] of Object.entries(propres)) {
    const noeud = doc.createNode(v);
    if (Array.isArray(v) && v.every((x) => typeof x === 'string')) noeud.flow = true;
    // Plages : les listes de jours restent sur une ligne, lisibles.
    if (Array.isArray(v) && v.some((x) => x && typeof x === 'object')) {
      for (const item of noeud.items) item.get('jours', true).flow = true;
    }
    doc.setIn(chemin(cle), noeud);
  }
  // Phrases d'horaires prêtes à afficher sur le site.
  if (doc.hasIn(['horaires', 'plages'])) {
    const plages = doc.getIn(['horaires', 'plages']).toJSON();
    doc.setIn(['horaires', 'texte_jours'], texteJours(plages.flatMap((p) => p.jours)));
    doc.setIn(['horaires', 'texte'], textePlages(plages));
  } else if (doc.hasIn(['horaires', 'jours'])) {
    const jours = doc.getIn(['horaires', 'jours']).toJSON();
    doc.setIn(['horaires', 'texte_jours'], texteJours(jours));
    doc.setIn(['horaires', 'texte_heures'], texteHeures(
      String(doc.getIn(['horaires', 'ouverture'])), String(doc.getIn(['horaires', 'fermeture'])),
    ));
  }
  return doc.toString({ lineWidth: 0, defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN', flowCollectionPadding: false });
}
