// Visite automatique de la base Supabase « Formation ».
// Le forfait gratuit de Supabase met en pause une base peu utilisée pendant 7 jours,
// ce qui bloque les inscriptions de /formation-tarot/. Quelques lectures par jour
// suffisent en général à l'éviter. Lecture seule : rien n'est écrit, aucun e-mail ne part.
// Horaires : [triggers] dans wrangler.jsonc.

// Mêmes valeurs publiques que assets/js/formation-config.js sur le site.
const BASE = 'https://cnxhehfngpwsrwdtqigq.supabase.co';
const CLE_PUBLIQUE = 'sb_publishable_namlfDcAhfb05G28r5kzDQ_Sbdk4e2B';

export async function visiterFormation(fetchImpl = fetch) {
  const r = await fetchImpl(`${BASE}/rest/v1/rpc/sessions_ouvertes`, {
    method: 'POST',
    headers: { apikey: CLE_PUBLIQUE, 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!r.ok) throw new Error(`Base Formation : réponse ${r.status}`);
  const sessions = await r.json();
  console.log(`Base Formation réveillée, ${sessions.length} date(s) ouverte(s).`);
  return sessions.length;
}
