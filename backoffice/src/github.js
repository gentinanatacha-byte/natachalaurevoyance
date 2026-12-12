// Petit client de l'API GitHub (contenus de dépôt), avec un jeton à droits limités.

const API = 'https://api.github.com';

export class ErreurGitHub extends Error {
  constructor(statut, message) {
    super(message);
    this.statut = statut;
  }
}

export function clientGitHub(jeton, fetchImpl = fetch) {
  async function appel(methode, chemin, corps) {
    const reponse = await fetchImpl(`${API}${chemin}`, {
      method: methode,
      headers: {
        Authorization: `Bearer ${jeton}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'tableau-de-bord-natacha',
        ...(corps ? { 'Content-Type': 'application/json' } : {}),
      },
      body: corps ? JSON.stringify(corps) : undefined,
    });
    if (!reponse.ok) {
      let detail = '';
      try { detail = (await reponse.json()).message || ''; } catch { /* rien */ }
      throw new ErreurGitHub(reponse.status, detail || `GitHub a répondu ${reponse.status}`);
    }
    return reponse.status === 204 ? null : reponse.json();
  }

  return {
    // Liste un dossier : [{ name, path, sha, type }]
    async lister(depot, dossier, branche) {
      return appel('GET', `/repos/${depot}/contents/${encoder(dossier)}?ref=${branche}`);
    },
    // Lit tous les fichiers texte d'un dossier en UN appel (API GraphQL) :
    // [{ name, path, texte }]. Évite d'atteindre la limite d'appels par requête.
    async lireDossierEntier(depot, dossier, branche) {
      const [proprio, nom] = depot.split('/');
      const r = await appel('POST', '/graphql', {
        query: `query($proprio:String!,$nom:String!,$expr:String!){
          repository(owner:$proprio,name:$nom){ object(expression:$expr){
            ... on Tree { entries { name type object { ... on Blob { text isBinary } } } } } } }`,
        variables: { proprio, nom, expr: `${branche}:${dossier}` },
      });
      if (r.errors) throw new ErreurGitHub(502, r.errors.map((e) => e.message).join(' ; '));
      const entrees = r.data?.repository?.object?.entries || [];
      return entrees
        .filter((e) => e.type === 'blob' && e.object && !e.object.isBinary)
        .map((e) => ({ name: e.name, path: `${dossier}/${e.name}`, texte: e.object.text }));
    },
    // Lit un fichier texte : { texte, sha }
    async lire(depot, chemin, branche) {
      const r = await appel('GET', `/repos/${depot}/contents/${encoder(chemin)}?ref=${branche}`);
      return { texte: depuisBase64(r.content), sha: r.sha };
    },
    // Crée ou remplace un fichier. sha obligatoire pour remplacer (évite d'écraser
    // une modification faite entre-temps, par exemple par l'article automatique).
    async ecrire(depot, chemin, branche, { texte, base64, sha, message }) {
      return appel('PUT', `/repos/${depot}/contents/${encoder(chemin)}`, {
        message,
        branch: branche,
        content: base64 ?? versBase64(texte),
        ...(sha ? { sha } : {}),
        committer: { name: 'Tableau de bord Natacha', email: 'noreply@anthropic.com' },
      });
    },
  };
}

function encoder(chemin) {
  return chemin.split('/').map(encodeURIComponent).join('/');
}

export function depuisBase64(b64) {
  const binaire = atob(b64.replace(/\n/g, ''));
  const octets = Uint8Array.from(binaire, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(octets);
}

export function versBase64(texte) {
  const octets = new TextEncoder().encode(texte);
  let binaire = '';
  for (let i = 0; i < octets.length; i += 0x8000) {
    binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  }
  return btoa(binaire);
}
