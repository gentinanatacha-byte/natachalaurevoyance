#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Réécriture des titres Google (seo_title / <title>) et des textes d'appel
(meta_desc / meta description) des pages qui se classent entre la 5e et la
10e position mais ne récoltent presque aucun clic.

Chaque remplacement est vérifié : si la chaîne attendue n'est pas trouvée
exactement une fois, le script s'arrête sans rien écrire.
"""
import sys, pathlib, re

RACINE = pathlib.Path(__file__).resolve().parent.parent

# (fichier, ancien, nouveau)
REMPLACEMENTS = [

    # ───────── 1. Déroulement d'une consultation — pos 6,6 · 88 impr · 1 clic
    ("_posts/2026-05-08-deroulement-consultation.md",
     'seo_title: "Comment se passe une consultation de voyance ? Étape par étape"',
     'seo_title: "Comment se passe une consultation de voyance ? Durée, étapes"'),

    ("_posts/2026-05-08-deroulement-consultation.md",
     'meta_desc: "À quoi s\'attendre lors d\'une consultation de voyance avec Natacha Laure ? De l\'accueil au tirage, le déroulement détaillé d\'une séance."',
     'meta_desc: "Première consultation ? Ce qui vous attend, étape par étape : l\'accueil, ce que je vous demande, le tirage, les questions libres. Une heure suffit."'),

    # ───────── 2. Cours d'initiation à la tarologie — pos 6,7 · 79 impr · 2 clics
    ("_posts/2026-08-18-cours-initiation-tarologie-nice.md",
     'seo_title: "Cours d\'initiation à la tarologie à Nice et en visio"',
     'seo_title: "Cours de tarot à Nice ou en visio — leçon particulière d\'1 h"'),

    ("_posts/2026-08-18-cours-initiation-tarologie-nice.md",
     'meta_desc: "Cours d\'initiation à la tarologie à Nice, Saint-Laurent-du-Var ou en visio. Leçon particulière d\'une heure : arcanes majeurs, tirages, lecture croisée."',
     'meta_desc: "Apprendre le Tarot de Marseille en tête-à-tête, pas en groupe : arcanes, symbolisme, tirages, lecture croisée. À Nice, Saint-Laurent-du-Var ou en visio."'),

    # ───────── 3. Index du blog — pos 9,2 · 149 impr · 1 clic
    ("blog/index.html",
     '<title>Blog — Natacha Laure Voyance | Tarot, voyance et divination</title>',
     '<title>Tarot de Marseille et voyance : conseils, tirages et questions</title>'),

    ("blog/index.html",
     '<meta name="description" content="Explorez l\'univers du Tarot de Marseille, de la voyance et de la cartomancie Articles, conseils et histoire de la divination par Natacha Laure, voyante à Nice.">',
     '<meta name="description" content="Tous mes articles sur le Tarot de Marseille et la voyance : poser une bonne question, choisir son tirage, se préparer à une consultation, comprendre les arcanes.">'),

    # ───────── 4. Page de réservation — pos 9,3 · 105 impr · 2 clics
    ("reserver.html",
     '<title>Prendre rendez-vous — Natacha Laure, voyante à Nice</title>',
     '<title>Rendez-vous de voyance à Nice ou par téléphone — Natacha Laure</title>'),

    ("reserver.html",
     '<meta name="description" content="Prenez rendez-vous avec Natacha Laure, voyante et cartomancienne à Nice : par téléphone partout en France, ou à domicile autour de Saint-Laurent-du-Var. Choisissez votre formule et votre créneau.">',
     '<meta name="description" content="Réservez votre consultation en ligne : par téléphone partout en France, ou à domicile entre Antibes et Monaco. Les créneaux disponibles s\'affichent en direct.">'),

    # ───────── 5. Auréa — pos 5,5 · 40 impr · 0 clic
    ("aurea/index.html",
     '<title>Auréa — Application de tirage de tarot personnalisé en ligne</title>',
     '<title>Tirage de tarot en ligne : 3 tirages gratuits — Auréa</title>'),

    ("aurea/index.html",
     '<meta name="description" content="Auréa : application de tirage de tarot personnalisé. 10 tirages, dont 3 gratuits, et des lectures écrites pour vous. Sur mobile et ordinateur.">',
     '<meta name="description" content="Tirez les cartes du Tarot de Marseille en ligne et recevez une lecture écrite, pas une fiche automatique. 3 tirages offerts, rien à installer.">'),

    # ───────── 6. Le Tarot prédit-il l'avenir ? — 569 impr, pos 33,9 (secondaire)
    ("_posts/2026-05-07-tarot-predit-avenir.md",
     'meta_desc: "Le Tarot peut-il vraiment prédire l\'avenir ? Réflexion honnête sur ce que cet art divinatoire fait — et ne fait pas — par Natacha Laure, voyante à Nice."',
     'meta_desc: "Après dix ans de pratique, ma réponse sans complaisance : le Tarot anticipe des tendances déjà en place, mais il ne lit ni vos décisions ni celles des autres."\n'
     'seo_title: "Le Tarot prédit-il l\'avenir ? Oui en partie, non complètement"'),

    # ───────── 7. Voyance sentimentale — 483 impr, pos 33,2 (secondaire)
    ("_posts/2026-05-09-voyance-sentimentale-tarot.md",
     'meta_desc: "Le Tarot de Marseille pour éclairer les questions du cœur : rencontres, doutes, ruptures, réconciliations. Conseils par Natacha Laure, voyante à Nice."',
     'meta_desc: "Rencontre, doute, rupture, réconciliation : ce que les cartes éclairent d\'une relation. Le Tarot montre des potentiels, pas des certitudes."'),
]


def longueur(ligne):
    """Longueur du titre ou de la description, sans le balisage autour."""
    m = re.search(r'<title>(.*?)</title>', ligne)
    if m: return len(m.group(1)), "titre"
    m = re.search(r'content="(.*?)">', ligne)
    if m: return len(m.group(1)), "description"
    m = re.search(r'^seo_title: "(.*)"$', ligne)
    if m: return len(m.group(1)), "titre"
    m = re.search(r'^meta_desc: "(.*)"$', ligne)
    if m: return len(m.group(1)), "description"
    return None, None


def main():
    # 1) tout vérifier avant d'écrire quoi que ce soit
    contenus = {}
    for fichier, ancien, nouveau in REMPLACEMENTS:
        chemin = RACINE / fichier
        if not chemin.exists():
            sys.exit(f"ARRET — fichier introuvable : {fichier}")
        texte = contenus.setdefault(fichier, chemin.read_text(encoding="utf-8"))
        n = texte.count(ancien)
        if n != 1:
            sys.exit(f"ARRET — {fichier} : la chaîne attendue apparaît {n} fois.\n  {ancien[:90]}…")

        # Garde-fou appris à la dure : ne jamais AJOUTER une clé de front
        # matter qui existe déjà plus bas dans le fichier. Un doublon ne
        # provoque aucune erreur — YAML garde silencieusement la DERNIÈRE
        # valeur, donc l'ancien titre continuerait de s'afficher.
        cles_ajoutees = {m.group(1) for ligne in nouveau.split("\n")
                         if (m := re.match(r"^([a-z_]+):", ligne.strip()))}
        cles_remplacees = {m.group(1) for ligne in ancien.split("\n")
                           if (m := re.match(r"^([a-z_]+):", ligne.strip()))}
        for cle in cles_ajoutees - cles_remplacees:
            if re.search(rf"^{cle}:", texte, re.M):
                sys.exit(f"ARRET — {fichier} : la clé « {cle} » existe déjà "
                         f"dans le fichier ; la remplacer, pas l'ajouter.")

    # 2) appliquer
    for fichier, ancien, nouveau in REMPLACEMENTS:
        contenus[fichier] = contenus[fichier].replace(ancien, nouveau, 1)
    for fichier, texte in contenus.items():
        (RACINE / fichier).write_text(texte, encoding="utf-8")

    # 3) rendre compte
    print(f"{len(contenus)} fichiers réécrits, {len(REMPLACEMENTS)} remplacements.\n")
    for fichier, _, nouveau in REMPLACEMENTS:
        for ligne in nouveau.split("\n"):
            lg, quoi = longueur(ligne.strip())
            if lg is None: continue
            limite = 60 if quoi == "titre" else 160
            etat = "ok " if lg <= limite else "LONG"
            print(f"  {etat} {quoi:<12} {lg:>3} car.  {fichier}")


if __name__ == "__main__":
    main()
