#!/usr/bin/env python3
# ─────────────────────────────────────────────────────────────────────
# audit-seo.py — contrôle du socle technique SEO
#
# Ce script ne « fait » pas de SEO : il vérifie que ce qui a été réglé
# une fois l'est toujours. Un article publié sans description, un lien
# interne qui pointe vers un slug supprimé, une image non déclarée —
# ce sont des régressions silencieuses, et c'est exactement ce qu'on
# ne voit pas à l'œil nu sur un site qui grossit.
#
#   python3 outils/audit-seo.py          → rapport lisible
#   python3 outils/audit-seo.py --strict → code de sortie 1 si anomalie
#
# Aucune dépendance en dehors de la bibliothèque standard.
# Fonctionne sur les deux sites : il détecte lequel d'après _config.yml.
# ─────────────────────────────────────────────────────────────────────

import os, re, sys, glob, json

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(RACINE)

ANOMALIES, REMARQUES = [], []
def ko(zone, msg): ANOMALIES.append((zone, msg))
def ok_mais(zone, msg): REMARQUES.append((zone, msg))

def lire(p):
    try:
        with open(p, encoding="utf-8") as f: return f.read()
    except Exception: return ""

def front_matter(txt):
    """Renvoie le bloc de front matter et le corps."""
    if not txt.startswith("---"): return "", txt
    bouts = txt.split("---", 2)
    return (bouts[1], bouts[2]) if len(bouts) >= 3 else ("", txt)

def champ(fm, nom):
    m = re.search(rf'^{nom}:\s*(.+?)\s*$', fm, re.M)
    if not m: return None
    v = m.group(1).strip()
    # Valeur écrite sur plusieurs lignes (texte replié) : on recolle les
    # lignes suivantes jusqu'au prochain champ « clé: ».
    if v[:1] not in "[{|>":
        for ligne in fm[m.end():].split("\n")[1:]:
            if not ligne.strip() or re.match(r'^[A-Za-z_][\w-]*:', ligne): break
            v += " " + ligne.strip()
    v = v.strip('"').strip("'")
    return v or None

# ─── Quel site ? ──────────────────────────────────────────────────────
config = lire("_config.yml")
SITE_CH = "tarot-events" in config
NOM = "tarot-events.ch" if SITE_CH else "natachalaurevoyance.fr"
CHAMP_DESC = "meta_desc"
CHAMP_IMG  = "illustration" if SITE_CH else "hero_image"

# ─── Inventaire ───────────────────────────────────────────────────────
articles = sorted(glob.glob("_posts/*.md"))
slugs = {os.path.basename(p)[11:-3] for p in articles}

permaliens = set()
for f in glob.glob("*.html") + glob.glob("*/index.html"):
    m = re.search(r'^permalink:\s*(\S+)', lire(f), re.M)
    if m: permaliens.add(m.group(1).strip('"\''))
permaliens |= {"/"}

images_declarees = set()
if SITE_CH:
    for m in re.finditer(r'^([\w-]+):\s*$', lire("_data/images.yml"), re.M):
        images_declarees.add(m.group(1))

# ─── 0. Dossiers imbriqués par erreur ─────────────────────────────────
# Un dossier déposé via l'interface web de GitHub s'imbrique parfois dans
# lui-même (_posts/_posts, _layouts/_layouts). Jekyll lit les sous-dossiers
# de _posts : les articles s'y retrouvent publiés en double, sur la même
# adresse, et c'est la copie la plus ancienne qui peut l'emporter.
for parent in ("_posts", "_layouts", "_includes", "_data"):
    imbrique = os.path.join(parent, parent)
    if os.path.isdir(imbrique):
        n = len(glob.glob(os.path.join(imbrique, "*")))
        ko("socle", f"dossier imbriqué {imbrique}/ ({n} fichier(s)) — "
                    f"supprimez-le : il duplique du contenu déjà présent dans {parent}/.")

# ─── 1. Socle du site ─────────────────────────────────────────────────
robots = lire("robots.txt")
if not robots:
    ko("socle", "robots.txt absent : aucun sitemap déclaré, aucune politique vis-à-vis des robots d'IA.")
elif "Sitemap:" not in robots:
    ko("socle", "robots.txt présent mais ne déclare pas de Sitemap.")

if "jekyll-sitemap" not in config:
    ko("socle", "le greffon jekyll-sitemap n'est pas activé dans _config.yml : aucun sitemap.xml n'est généré.")

if re.search(r'^future:\s*true', config, re.M):
    ok_mais("socle", "future: true est actif — des articles datés dans le futur seraient publiés.")

gabarits = glob.glob("_layouts/*.html")
if not any("application/ld+json" in lire(g) for g in gabarits if "post" in g):
    ko("socle", "le gabarit des articles ne porte aucune donnée structurée (JSON-LD) : Google ne sait pas que ce sont des articles.")

for f in glob.glob("*.html"):
    h = lire(f)
    if 'rel="canonical"' not in h:
        ok_mais("pages", f"{f} n'a pas de balise canonical.")
    if "og:title" not in h:
        ok_mais("pages", f"{f} n'a pas de balises Open Graph (partage sur les réseaux).")

# ─── 2. Les articles, un par un ───────────────────────────────────────
liens_entrants = {s: 0 for s in slugs}
textes = {}

for p in articles:
    nom = os.path.basename(p)[11:-3]
    txt = lire(p)
    fm, corps = front_matter(txt)
    textes[nom] = (fm, corps)

    if not champ(fm, "title"):
        ko(nom, "pas de titre.")

    desc = champ(fm, CHAMP_DESC) or champ(fm, "chapo") or champ(fm, "lead")
    if not desc:
        ko(nom, f"pas de {CHAMP_DESC} : Google écrira lui-même l'extrait affiché dans ses résultats.")
    elif not (100 <= len(desc) <= 170):
        ok_mais(nom, f"{CHAMP_DESC} de {len(desc)} caractères (visez 110 à 165, sinon Google la coupe ou l'ignore).")

    seo = champ(fm, "seo_title")
    if seo and len(seo) > 70:
        ok_mais(nom, f"seo_title de {len(seo)} caractères : il sera tronqué dans les résultats.")

    img = champ(fm, CHAMP_IMG)
    if not img:
        ko(nom, f"pas de {CHAMP_IMG} : l'article n'aura pas d'image en partage ni dans les données structurées.")
    elif SITE_CH and img not in images_declarees:
        ko(nom, f"l'illustration « {img} » n'est pas déclarée dans _data/images.yml — la construction du site échouera.")
    elif not SITE_CH and img.startswith("/") and not os.path.exists(img.lstrip("/")):
        ko(nom, f"image d'en-tête introuvable : {img}")

    if not champ(fm, CHAMP_IMG.replace("hero_image", "hero_alt").replace("illustration", "illustration_alt")):
        ok_mais(nom, "l'image d'en-tête n'a pas de texte alternatif.")

    # Liens internes
    liens = [l for l in re.findall(r'\]\((/[^)]*)\)', corps) + re.findall(r'href="(/[^"]*)"', corps)
             if not l.startswith("/assets")]
    uniques = sorted(set(liens))
    if len(uniques) < 3:
        ko(nom, f"{len(uniques)} lien(s) interne(s) — le minimum voulu est 3.")

    for l in uniques:
        base = l.split("#")[0].rstrip("/")
        if l.startswith("/#") or base == "":
            continue
        cible = base.split("/")[-1]
        if base in ("/blog", "/blog/entretiens"):  # listes du blog, pas des articles
            continue
        if "/blog/" in l:
            if cible in slugs:
                if cible != nom: liens_entrants[cible] += 1
            else:
                ko(nom, f"lien mort vers un article inexistant : {l}")
        elif (base + "/") not in permaliens and base not in permaliens \
             and not os.path.exists(base.lstrip("/") + ".html") \
             and not os.path.exists(base.lstrip("/") + "/index.html"):
            ko(nom, f"lien interne douteux (page introuvable) : {l}")

    # Images du corps sans texte alternatif
    for balise in re.findall(r'<img\s[^>]*>', corps):
        if 'alt="' not in balise or re.search(r'alt=""', balise):
            ok_mais(nom, "une image du corps n'a pas de texte alternatif.")
            break

    mots = len(re.findall(r'\w+', corps))
    if mots < 600:
        ok_mais(nom, f"{mots} mots seulement — court pour se positionner sur une requête disputée.")

# ─── 3. Articles orphelins ────────────────────────────────────────────
# Un article vers lequel aucun autre ne pointe met des mois à être trouvé.
pages_html = " ".join(lire(f) for f in glob.glob("*.html") + glob.glob("_includes/*.html"))
for s, n in sorted(liens_entrants.items()):
    if n == 0 and f"/blog/{s}/" not in pages_html:
        ok_mais("maillage", f"« {s} » ne reçoit aucun lien interne : il n'est atteignable que par la liste du blog.")

# ─── Rapport ──────────────────────────────────────────────────────────
print(f"\n═══ Audit du socle SEO — {NOM} ═══")
print(f"{len(articles)} articles · {len(permaliens)} pages · "
      f"{sum(liens_entrants.values())} liens d'article à article\n")

if ANOMALIES:
    print(f"▌ {len(ANOMALIES)} ANOMALIE(S) — à corriger\n")
    for zone, msg in ANOMALIES:
        print(f"  ✗ [{zone}] {msg}")
    print()
else:
    print("▌ Aucune anomalie. Le socle tient.\n")

if REMARQUES:
    print(f"▌ {len(REMARQUES)} remarque(s) — améliorations, pas des erreurs\n")
    for zone, msg in REMARQUES:
        print(f"  · [{zone}] {msg}")
    print()

if "--strict" in sys.argv and ANOMALIES:
    sys.exit(1)
