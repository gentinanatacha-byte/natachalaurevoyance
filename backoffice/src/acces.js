// Vérifie que la personne est passée par Cloudflare Access (code reçu par e-mail).
// Cloudflare ajoute un jeton signé (JWT) à chaque requête : on vérifie sa signature,
// son destinataire (AUD), sa date d'expiration et l'adresse e-mail autorisée.
// Sans cette vérification, n'importe qui pourrait appeler l'API directement.

let cacheCles = { equipe: null, cles: null, expire: 0 };

async function clesPubliques(equipe, fetchImpl) {
  if (cacheCles.equipe === equipe && cacheCles.expire > Date.now()) return cacheCles.cles;
  const r = await fetchImpl(`https://${equipe}/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error('Clés Cloudflare Access introuvables');
  const { keys } = await r.json();
  cacheCles = { equipe, cles: keys, expire: Date.now() + 60 * 60 * 1000 };
  return keys;
}

function b64url(texte) {
  const b64 = texte.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(texte.length / 4) * 4, '=');
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

export async function verifierAcces(requete, env, fetchImpl = fetch) {
  const jeton = requete.headers.get('Cf-Access-Jwt-Assertion');
  if (!jeton) return null;
  const morceaux = jeton.split('.');
  if (morceaux.length !== 3) return null;

  let entete, contenu;
  try {
    entete = JSON.parse(new TextDecoder().decode(b64url(morceaux[0])));
    contenu = JSON.parse(new TextDecoder().decode(b64url(morceaux[1])));
  } catch {
    return null;
  }
  if (entete.alg !== 'RS256') return null;

  const cles = await clesPubliques(env.ACCESS_EQUIPE, fetchImpl);
  const jwk = cles.find((k) => k.kid === entete.kid);
  if (!jwk) return null;
  const cle = await crypto.subtle.importKey(
    'jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'],
  );
  const valide = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5', cle, b64url(morceaux[2]),
    new TextEncoder().encode(`${morceaux[0]}.${morceaux[1]}`),
  );
  if (!valide) return null;

  const maintenant = Math.floor(Date.now() / 1000);
  const aud = Array.isArray(contenu.aud) ? contenu.aud : [contenu.aud];
  if (!aud.includes(env.ACCESS_AUD)) return null;
  if (!contenu.exp || contenu.exp < maintenant) return null;
  if (contenu.iss && contenu.iss !== `https://${env.ACCESS_EQUIPE}`) return null;

  const email = String(contenu.email || '').toLowerCase();
  const autorises = String(env.EMAILS_AUTORISES || '')
    .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!email || !autorises.includes(email)) return null;
  return { email };
}

// Pour les tests uniquement.
export function _viderCache() {
  cacheCles = { equipe: null, cles: null, expire: 0 };
}
