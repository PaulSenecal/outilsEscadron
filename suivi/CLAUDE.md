# Suivi du personnel – application web chiffrée

## Contexte
Outil web pour une unité militaire (réserve) : suivi des dates du personnel
(tirs, secourisme, NRBC, permis…) et coordonnées (mail, téléphone).
Pas de données classifiées, mais des données personnelles : la sécurité prime.
Hébergé sur GitHub Pages (dépôt public `outilsEscadron`, dossier `suivi/`, carte « PERS » sur
l'accueil du hub `../index.html`). Le code est public, les données ne le sont jamais : le
`.gitignore` à la racine bloque *.xlsx, *.csv, suivi-*.json et suivi/**/*.json. Les fichiers
réels de test sont hors du dépôt (`~/Programmation/nePasMettreSurLeRepo/`).

## Principes non négociables
- Aucun serveur, aucun backend : un seul fichier HTML autonome (CSS + JS inline).
- Rien n'est stocké côté navigateur (pas de localStorage, sessionStorage ni IndexedDB).
- Les données vivent uniquement dans un fichier `.json` chiffré que l'utilisateur
  ouvre et enregistre lui-même (stocké ensuite sur Google Drive par l'utilisateur).
- Aucune requête réseau sortante (v3.36 : polices Barlow intégrées en base64, sous-ensemble latin, plus de Google Fonts).
- Interface en français.

## Fichier actuel : suivi/index.html
Pas de `../assets/retour.js` (bloqué par la CSP) : lien « ← Escadron » (`.retour-hub`, href="../") en dur sur
l'écran de verrouillage et en bas de la barre latérale. Favicon en SVG data: (bouclier or sur marine).
Version du site : constante `VERSION` en tête du script (affichée en haut de l'appli
et sur l'écran de verrouillage). À CHAQUE ÉVOLUTION : incrémenter VERSION et ajouter une
entrée en tête de `NOUVEAUTES` (texte simple, pour les utilisateurs). Le bouton
« Nouveautés » (onglet fixé à droite) affiche cet historique dans un panneau latéral ;
un point doré signale une version non consultée (meta.versionVue, dans le fichier chiffré,
mis à jour sans marquer le fichier comme modifié).

### Chiffrement (Web Crypto API) — format 2 (v3.12) : clé de données enveloppée
- Les données sont chiffrées (AES-GCM 256) par une clé aléatoire state.key, identifiée par state.cleId.
  Enveloppes dans l'en-tête : principal = clé chiffrée par state.kek (PBKDF2-SHA256 du mot de passe habituel,
  state.salt / state.iter) ; secours (facultatif) = clé chiffrée en RSA-OAEP 3072 pour la clé publique
  meta.secours.pub, + clé privée chiffrée par le mot de passe de secours (PBKDF2). meta.secours = { pub, kdf, iv,
  priv, defini, qui } vit DANS les données chiffrées : l'enveloppe de secours est recalculée à chaque encryptData
  (une clé publique glissée dans l'en-tête est ignorée). Logique pure : clesNeuves, creerSecours, ouvrirSecours,
  ouvrirFichier / decryptFile (option { secours: false }), idFichier.
- Tout changement de mot de passe (habituel ou secours) ou suppression du secours = NOUVELLE clé de données
  (clesNeuves / changerCleDonnees, state.mdpChange) : une vieille copie + un ancien mot de passe ne lisent pas les
  versions suivantes. Le secours survit au changement du mot de passe habituel (clé publique).
- Secours (#dlg-secours, bouton dans « Champs et réglages ») : différent du mot de passe habituel ; le changer ou le
  supprimer exige le secours actuel ; journalisé. Ouverture avec le secours (#form-open seulement ; jamais pour
  la session verrouillée ni #dlg-cle) → pas de state.kek → ouvrirMdp(true) : nouveau mot de passe habituel
  obligatoire (fermer la fenêtre = verrouiller). encryptData refuse sans state.kek.
- Format 1 (ancien) : données chiffrées directement par la clé dérivée ; relu (clé dérivée extractible),
  preparerCles crée de nouvelles clés, réécrit au format 2 au prochain enregistrement. Moins de ITER (600 000)
  itérations : nouveau sel à ITER pour l'enveloppe principale.
- Deux clés en mémoire : state.lecture { id, key } = clé des données du fichier tel qu'il est sur le disque (id =
  idFichier : cleId, ou « v1:sel ») ; state.key / cleId / kek = prochain enregistrement. markSaved aligne les deux.
  Session verrouillée : lecture différente gardée chiffrée (session.lectureChiffree).
- Si le fichier du disque a une autre clé (mot de passe changé ailleurs) : #dlg-cle demande son mot de passe
  habituel, puis fusion ; ses clés sont adoptées sauf si j'ai moi-même changé de clé (state.mdpChange).
- Solidité : forceMotDePasse (estimation en bits, mots courants / suites / années pénalisés), jauge sous les
  champs « nouveau mot de passe » ; confirmation demandée si score < 2 (faible).
- Content-Security-Policy (balise meta) : default-src 'none', connect-src 'none', font-src data: (aucune origine extérieure), script autorisé par son
  empreinte sha256. APRÈS TOUTE MODIFICATION DU SCRIPT : `node tests/csp.mjs` (sinon page blanche ;
  tests/run.mjs le vérifie). Pas de gestionnaire d'événement inline (onclick=…) : bloqué par la CSP.
- AES-GCM 256, IV aléatoire de 12 octets à chaque enregistrement
- Vérification (v3.11) : encryptData redéchiffre et compare avant de rendre le contenu (sinon exception, rien
  n'est écrit) ; writeHandle relit le fichier après écriture et lève une erreur s'il diffère (manuel : alerte +
  téléchargement, automatique : suspendreAuto ; le fichier n'est pas marqué enregistré). Les faux fichiers des
  tests doivent donc renvoyer par getFile ce qui a été écrit.
- Copie de sauvegarde : bouton #btn-sauvegarde, seulement dans « Champs et réglages » (volontairement pas en
  accès direct) ; fichier daté chiffré avec state.key, le fichier ouvert (state.handle) ne change pas.
  v3.35 : la fenêtre s'ouvre dans le dossier du fichier (startIn: state.handle) pour viser le dossier Drive « Sauvegardes » (où
  les chefs ne peuvent pas écrire) ; meta.derniereSauvegarde (AAAA-MM-JJ, markDirty) ; rappelSauvegarde() en tête de l'accueil
  pour l'administrateur (pas de state.role, pas la démo) si absente ou plus de SAUVEGARDE_JOURS = 30 jours (bouton data-clic).
- Échapper (esc) toute valeur du fichier insérée dans du HTML, ids compris ; CSS.escape dans les sélecteurs.
- Œil sur chaque input[type=password] (enveloppé dans span.pw-wrap au chargement, bouton .pw-oeil, etatOeil) ;
  masquerMdp à chaque fermeture de <dialog> (écoute « close » en capture), dans showApp et viderAffichage.
- Adresses copiées par l'outil (adressesCopiees) : presse-papiers vidé au verrouillage (viderAffichage).
- La clé dérivée reste en mémoire pendant la session ; « Verrouiller » vide l'état
- Mot de passe : 10 caractères minimum ; sans mot de passe de secours, aucune récupération possible

### Accès des chefs de peloton (v3.14, format 3)
- meta.acces : [{ id, escadron, peloton, cle (clé AES brute du peloton, base64), env: { iv, cle }, defini, qui }],
  meta.accesKdf : sel PBKDF2 commun à toutes les enveloppes des chefs. Fenêtre #dlg-acces (bouton dans « Champs et
  réglages ») : définir / changer (creerAcces : NOUVELLE clé et nouvel id, l'ancien mot de passe ne lit plus les versions
  suivantes) ou retirer. Mot de passe refusé s'il est le mot de passe habituel, le secours ou celui d'un autre peloton.
- encryptData (administrateur) : decouper(data) → reste (bloc principal, clé state.key) + une partie par accès (parts[id],
  clé du peloton) = personnes et archives du peloton (memeRattachement : escadron + peloton, accents / casse ignorés),
  listes et journal étiquetés part (ou journal dont toutes les personnes sont du peloton), + communPour : meta limitée à
  META_COMMUNE (jamais acces, secours, alias), champs, règles de permis, REO COMPLET (v3.31).
- v3.31 : chaque partie contient aussi autres = toutes les autres fiches (complètes, sensibles compris, choix de l'utilisateur),
  jamais rassemblées par assembler, vidées par encryptPartie, migrées par normalize (state.data.autres, absent sinon).
  toutLePersonnel() = personnes + autres : utilisé SEULEMENT par le REO (tous les escadrons, celui du chef par défaut),
  « Préparer une liste » (rapprochement, résultat, export) et openPerson (lecture seule). Les autres pages restent sur son peloton.
  Version 3 seulement s'il y a des accès, sinon version 2 comme avant.
- ouvrirFichier : principal, puis enveloppes des chefs (ouvrirAcces, option chef), puis secours. Principal / secours :
  assemblerFichier rassemble toutes les parties (étiquette part sur listes et journal). Chef : sa partie seulement,
  role = { id, escadron, peloton }, state.role, state.kek = null.
- Chef (state.role) EN LECTURE SEULE (v3.15), SAUF LES JOURS D'ACTIVITÉ (v3.32, voir plus bas) : classe body.lecture-seule (masque ajout, séance, Enregistrer, Annuler, Valider /
  Supprimer / Archiver de la fiche, listes, restaurer / supprimer des archives), lectureSeule() refuse dans chaque action qui
  modifie ; markDirty, save et annuler ne font rien ; fiche : tous les champs readOnly / disabled. Les chefs de groupe utilisent
  l'accès de leur peloton. Toute nouvelle action qui modifie les données doit commencer par `if (lectureSeule()) return;`.
- v3.32 : exception des jours d'activité. markDirty(true) (seul appel accepté pour un chef, estChef()) ; save() enregistre pour un chef
  seulement si state.dirty (encryptPartie, fusion avec sa partie du disque) ; annuler() permis au chef ; body.chef affiche #btn-save /
  #btn-undo (`.lecture-seule:not(.chef)` les masque pour la lecture complète). Le chef doit avoir le fichier Drive en « Éditeur ».
- Chef : encryptPartie rechiffre sa partie (plus utilisé par l'interface depuis la lecture seule, gardé et testé) et recopie le reste de state.modele (dernière version lue sur le
  disque, mise à jour par lireDisque). Escadron / peloton imposés et non modifiables dans la fiche. appliquerRole masque,
  reserveAdmin refuse : imports Excel / CARTEC / UIR, Champs et réglages, mots de passe, sauvegarde, REO (noms, postes),
  règles de permis. Accès modifié par l'administrateur (sa partie absente) : message, pas d'écriture.
- empreinte(o) = iv du bloc principal + iv des parties : remplace l'IV seul pour lastIv (un chef ne change que sa partie).
- Session verrouillée : le rôle doit rester le même (le mot de passe habituel ne déverrouille pas une session de chef).
- Limite : la lecture seule est appliquée par l'outil ; sur Drive, le chef qui a le droit d'écrire le fichier (nécessaire depuis la
  v3.32 pour enregistrer ses jours d'activité) peut encore l'abîmer, mais pas lire les autres pelotons.

### Comptes nommés (v3.24, remplacent l'accès capitaine de la v3.16)
- meta.comptes : [{ id, type: "admin" | "lecteur", nom, pub, kdf, iv, priv, defini, qui }] = même mécanisme que le secours
  (creerSecours : paire RSA, clé privée chiffrée par le mot de passe du compte), sel commun meta.comptesKdf (une seule dérivation
  à l'ouverture). creerCompte(meta, type, nom, pw, qui, id?) crée ou remplace ; compteDuMdp(pw, comptes, sauf). Pas dans META_COMMUNE.
- encryptData écrit comptes: [{ id, kdf, iv, priv, cle }] (enveloppeRsa, mélangées, sans nom) à chaque enregistrement, par n'importe
  quel administrateur : un changement de clé les suit. ouvrirFichier : principal, chefs, comptes, ancien capitaine (en-tête d'avant
  la v3.24), secours. Le type vient de meta.comptes (données chiffrées), jamais de l'en-tête. Admin → via « compte »,
  compte = { id, nom }, pas de rôle, kek = null. Lecteur → role = { id, capitaine: true, nom } (même lecture seule que l'ancien
  capitaine ; refusé avec { chef: false }). Migration (normalize) : meta.capitaine → compte lecteur id fixe "capitaine", nom « Capitaine ».
- Mot de passe commun (ancien « habituel », enveloppe principale, state.kek) : toujours accepté. Un compte nommé ne peut pas le
  recalculer : state.principalEnv = enveloppe lue sur le disque (r.principal), recopiée par encryptData tant que la clé ne change pas ;
  changerCleDonnees l'efface (confirmerPerteCommun prévient avant). « Supprimer » (seulement depuis un compte nommé) = nouvelle clé.
- Nouvelle clé (changerCleDonnees) : mot de passe changé (commun, compte, secours), secours supprimé, compte retiré, compte dont on
  change le mot de passe. Chef retiré ou changé : sa clé de partie suffit (creerAcces).
- Fenêtre #dlg-acces « Comptes et accès » : sections Administrateurs (+ ligne « Mot de passe commun »), Lecture complète, Chefs de
  peloton ; select #acces-pel = new:admin | new:lecteur | compte:<id> | chef:<i>, #acces-nom (obligatoire sauf chef, nom unique).
  On ne retire pas son propre compte ; il reste au moins un administrateur (ou le mot de passe commun).
- Chefs : nom facultatif (meta.acces[].nom, aussi dans l'enveloppe → role.nom).
- Tous les mots de passe distincts : mdpDejaPris(pw, sauf) (commun, secours, comptes, chefs ; sauf = "commun", id ou enveloppe remplacée).
- Journal : qui = auteurDe(r) (nom du compte ou du chef, AUTEUR_COMMUN = « Mot de passe commun »), jamais saisi ; acces = accesLibelle()
  = « Administrateur », « Lecture complète » ou « Chef P1 · 5ESC ». Démo : « Démo ». Plus de champ nom sur l'écran de verrouillage ;
  « Créer un fichier » demande le nom du premier administrateur (le fichier n'a pas de mot de passe commun).
- Ouverture avec le secours : #dlg-mdp obligatoire, #mdp-compte = compte administrateur à réinitialiser (ou mot de passe commun).
- Session verrouillée : même rôle ET même compte (session.compte, session.principalEnv). #dlg-cle : son propre mot de passe.
- Tests UI : une seule paire RSA pour tout le scénario (generateKey remplacé, gain de temps), comptesKdf à 1000 itérations.

### Moniteur de tir et notes de tir (v3.33)
- Compte nommé type "moniteur" (TYPES_COMPTE, section « Moniteurs de tir » de #dlg-acces) : même clé que les autres comptes (tout le fichier),
  role = { id, capitaine: true, moniteur: true, nom } (refusé avec { chef: false } comme le lecteur). estMoniteur(). Lecture seule partout
  SAUF les notes de tir : markDirty(true) accepté (chef ou noteTir()), save / annuler permis, body.notes-tir affiche #btn-save / #btn-undo
  et #nt-nouvelle. noteTir() = state.role.capitaine : moniteur ET lecture complète (CDU, adjoints, ancien capitaine) saisissent,
  modifient et valident les notes de tir (choix de l'utilisateur) ; peutNoter() = administrateur ou noteTir(). Chefs : pas de notes de tir. Enregistre tout le fichier (encryptData, enveloppe commune recopiée). Limite : comme le chef, protection par l'outil.
- data.notesTir : [{ id, date, lieu, champs (modules = champs date des armes, champsTir, PLUSIEURS possibles), moniteurs,
  lignes: [{ id, nom (au moment de la saisie), notes: { champId: note } }], cree, qui, modifie, valide?: { t, qui } }] ; ancienne forme
  (champ, note) migrée par normaliserNote. meta.lieuxTir (ajout via « + Lieu », gardé à l'enregistrement de la note).
  Restent dans le bloc principal (pas dans les parties des chefs). Fusion : notes par id (comme les listes), lieux par fusionListe.
- Chaque module noté sur NOTE_MAX = 50, compteur de NOTE_PAS = 5 (bornerNote), reçu si note ≥ NOTE_SEUIL = 40 (recuTir), sinon « Échec » ;
  noteDe(l, id) = NOTE_MAX si absent. Validation : noteChangements → seanceChangements par personne avec ses modules réussis (date plus
  récente gardée, « Dernier tir » suit), note figée. Supprimer : en cours = administrateur ou moniteur ; validée = administrateur.
- v3.34 : la page s'appelle « Procès-verbaux » (#view-tir, data-view="tir" gardé) ; cartes .pv-types : « PV de tir » (#nt-nouvelle),
  « Note de service » et « PV SC1 / PSC1 » (boutons « Bientôt » désactivés). Dans l'interface, une note de tir s'appelle « PV de tir »
  (données et identifiants inchangés : notesTir, nt-*). « Note de service » = AUTRE document (annonce / justifie une activité),
  pas encore d'exemple fourni.
- Page #view-tir (menu Suivi, page d'accueil du moniteur), fenêtre #dlg-note : cases des modules (#nt-champs, casesChamps), recherche
  dans le personnel (#nt-esc + #nt-cherche, toutLePersonnel, nom / prénom / SAP / matricule, bouton « Ajouter ») ou liste collée
  (rapprocher, « Oui »). Tableau des résultats (ntRenderTbl) : UNE SECTION .nt-arme PAR ARME (armesNote(ids, champs) → [{ arme, ids }],
  logique pure) ; un tireur n'est dans une arme que s'il a tiré au moins un de ses modules (ntDansArme). Colonnes : Tireur (th.nt-nom
  figé, sticky) / SAP / unité / un module par colonne / ✕ (data-sortir : modules de l'arme à null ; plus aucun module = retiré de la note).
  Case = input number (data-n, data-c) vert / rouge, saisie au clavier (ntMajCase sur place, sans nouveau rendu ; bornerNote ; Entrée =
  tireur suivant, Maj+Entrée précédent), ✕ au survol (data-non) ; « — » = non tiré (data-tire → NOTE_MAX). « Ajouter pour » (#nt-cible,
  visible à partir de 2 armes, ntCible / ntDeja) : ajout limité aux modules de cette arme (les autres à null). Details .nt-ajouts :
  reprendre des tireurs de la note (data-entrer, data-entrer-tous). Module coché : NOTE_MAX pour les tireurs déjà dans son arme, null
  sinon (arme nouvelle = section vide) ; si aucun module n'était coché, tout le monde. Section « Sans module tiré » si besoin.
- Document Word (#nt-word, tout le monde, AVERT_EXPORT) : modèle .docx en base64 dans <script type="application/octet-stream"
  id="modele-note-tir"> (hors du script : pas dans l'empreinte CSP). Modèle ANONYMISÉ (nom du signataire, « dossier suivi par », mail,
  auteur / société des propriétés retirés) : champs {{DATE_DOC}} {{DATE_TIR}} {{SIGNATAIRE}} {{MENTION}} {{LIEU}} {{MODULES}} {{ARME}}
  {{MONITEURS}} {{SUIVI_PAR}} {{SUIVI_MAIL}} {{ANNEXE}}, tableau {{MODULE}} / {{SAP}} {{GRADE}} {{NOM}} {{PRENOM}} {{UNITE}} {{NOTE}}.
  {{UNITE}} = uniteDoc : « 5e ESC » ; EXCEPTION voulue : la 2CIE est aussi écrite « 5e ESC » dans les PV de tir.
  UN PV PAR ARME (armeDe : groupe Famas / HK / Glock, chaque « Autre arme » seule), UNE ANNEXE PAR MODULE (comme les PV papier) : le bloc
  du paragraphe {{ANNEXE}} (pageBreakBefore) jusqu'au sectPr final (tableau + liste de diffusion) est répété (documentPV), ANNEXE I, II…
  Logique pure : pvsNoteTir → [{ arme, fichier « PV TIR FAMAS JJMMAAAA.docx », valeurs, annexes: [{ valeurs { ANNEXE, MODULES }, module, lignes }] }]
  (annexe = tireurs qui ont tiré ce module ; PV sans annexe omis), tableauDocx (une colonne module), remplirModele (xmlEsc),
  docxNoteTir(modele, pv) (unzip avec binaire + zipStore avec type), mailPV (objet, texte). Moniteurs écrits « A / B ».
- Module non tiré par un tireur (v3.33) : notes[champId] = null (bouton ✕ de la case, « Tiré » remet NOTE_MAX). aTire, modulesTires,
  recuTous (reçu à tous les modules tirés, au moins un), echecsDe ; noteChangements l'ignore ; validation refusée si un tireur n'a tiré aucun
  module. noteDe renvoie null dans ce cas : toujours tester aTire avant recuTir.
- Envoi par mail (#nt-mail → #dlg-nt-mail) : une page ne peut pas joindre de fichier à un mailto. navigator.canShare({ files }) → bouton
  « Partager les fichiers… » (navigator.share) ; sinon / sinon choisi : PV téléchargés (espacés de 400 ms) puis mailto: destinataires
  (meta.noteTirDoc.mails, réglés dans #dlg-note-doc, modifiables), objet, texte. AVERT_EXPORT avant.
- Signature : meta.noteTirDoc { signataire, mention, suiviPar, suiviMail, mails } (#dlg-note-doc, Actions › Signature du document Word,
  administrateur) : JAMAIS de nom réel dans le modèle publié (test « modèle anonyme »). Pour changer le modèle : le préparer hors du
  dépôt (champs {{CLÉ}} dans un seul run), l'anonymiser, puis le remettre en base64.
- Suggestions de personnes (suggestions(input, { multi, texte, defaut }) : div.sugg sous le champ, flèches / Entrée / Échap,
  chercherPersonnes sur toutLePersonnel) : #nt-moniteurs (multi, nomMoniteur = « SGT DUPONT », virgules nettoyées par
  nettoyerMoniteurs) et #nd-signataire (nomSignataire = grade en toutes lettres GRADES_LONGS + Prénom NOM ; champ vide = commandants
  d'unité proposés, estCDU : emploi CARTEC v.spe « Commandant d'unité »). Signataire non réglé : signataireAuto (CDU de l'escadron le
  plus représenté parmi les tireurs, ou le seul du fichier, sinon vide) ; le réglage meta.noteTirDoc passe toujours avant.
- À venir : PV SCP/PSC1.

### Format du fichier
{ format: "suivi-personnel", version: 2, cleId,
  principal: { kdf: { name: "PBKDF2", hash: "SHA-256", iterations, salt }, iv, cle },
  secours?: { kdf, iv, priv, cle (RSA-OAEP) },
  iv (base64), data (base64, JSON chiffré) }
Format 3 (accès des chefs) : même chose + acces: { kdf, liste: [{ iv, cle }] } + parts: { [id]: { iv, data } }.
Comptes nommés (v3.24) : + comptes?: [{ id, kdf, iv, priv, cle (RSA-OAEP) }] ; principal absent si le mot de passe commun a été
supprimé (ou session verrouillée d'un lecteur sans lui). Ancien : capitaine?: { kdf, iv, priv, cle } (relu seulement).
Ancien format 1 : { format, version: 1, kdf, iv, data } (relu seulement).

### Modèle de données (une fois déchiffré, schéma 6)
- meta : { titre, alerteJours (défaut 30), verrouMinutes (défaut 15, 0 = jamais), enregAuto (défaut vrai), schema, reglesPermisV,
  cree, modifie, demo? (données fictives), secours? (voir Chiffrement) }
- champs : [{ id, label, groupe, type, validite?, limite?, alerte?, sensible?, calcul?, options?, alias?, fixe? }]
  - limite : date = fin de validité (VMP, fin de contrat), surveillée sans durée. aEcheance(f) = date avec validite
    OU limite ; expiration(f, v). Toujours passer par aEcheance / expiration, jamais f.validite seul.
  - sensible : exclu des exports (champsExportables : xlsxPersonnel, csvPersonnel), exportable seulement via
    « Préparer une liste » ; le journal n'en recopie pas la valeur (UIR). Réglable (« Sensible » dans les réglages).
  - calcul : "age" | "anciennete" → durée affichée sous la date dans la fiche (duree, calculHtml)
  - alerte : seuil « à prévoir » en jours propre au champ (date avec validité) ; seuilAlerte(f) = alerte ?? meta.alerteJours
  - types : texte, long, liste (suggestions), tel, mail, date,
    permis (date ISO, "oui" = obtenu sans date, "?" = à vérifier), ouinon ("oui"/"non")
  - validite : en mois, seulement pour le type date (null = sans échéance).
    Tirs, PSC1, SC1, atmosphère viciée : 12 mois.
  - champs fixes (non supprimables) : nom, prenom, grade, escadron, peloton
  - groupes : Identité (+ naissance, lieu, matricule, SAP), Contact, Carrière (+ cyber, CPR), Famille (situation,
    nb enfants, conjoint, enfants 1-5), Personne à prévenir (+ lien), Administratif (carte d'identité militaire,
    diplôme civil), Santé (+ VMP, groupe sanguin sensible ; C4 = stage de secourisme au combat), Permis,
    NRBC (ANP, T3P, atmosphère viciée), Habillement (béret, veste, pantalon, gants,
    chaussures, casque, frag), Famas, HK, Glock, Autres armes (MAG, Minimi, 12,7, SCAR, MMP, Milan, Eryx), Divers
  - stats : true = répartition des valeurs dans le tableau de situation (tailles NRBC par défaut)
- personnes : [{ id, v: { [champId]: valeur }, j? }] (valeur vide = clé absente)
  j (v3.32) = jours d'activité { "AAAA-MM-JJ": type } (TYPES_JOURS : ins, ter, mis, sta, cer, aut), absent si vide ; hors de v (jamais
  dans la fiche ni les exports Personnel) ; gardé par normalize (fiche), suit la fiche dans la partie de son peloton (decouper) ;
  fusion jour par jour (fusionJours, le mien si changé des deux côtés, sans question).
- listes : [{ id, nom, modifie, lignes: [{ brut, id }], champs: [champId], etat }]
  (listes préparées pour un week-end ; brut = ligne reçue, id = personne retenue ou "")
- permisRegles : { [permisId]: [champIds] } — éligible si l'un des prérequis est détenu
  (défaut : VT4, P4, VBL, PL ← permis civil ; Masstech ← permis civil ou VT4 ; Super PL et
  TC ← PL ; produits dangereux ← PL ou Super PL). meta.reglesPermisV / REGLES_PERMIS_V :
  quand on ajoute ou corrige une règle par défaut, incrémenter REGLES_PERMIS_V ; les règles
  absentes sont ajoutées aux fichiers existants, et une règle corrigée (REGLES_CORRIGEES) n'est
  remplacée que si le fichier a encore l'ancienne valeur non modifiée à la main.
- archives : [{ id, v, archive: { date, motif } }] — personnes parties, exclues de tous les tableaux
- releves (v3.20) : [{ m: "AAAA-MM", g: { "escadron|peloton": { n: effectif, f: { champId: [à jour, à prévoir, expirés] } } } }]
  = relevé mensuel des FORMATIONS (jamais fait = n − les trois ; formation que personne du groupe n'a faite : absente).
  releve(d, ref) / etatAu (logique pure, seuil f.alerte ?? meta.alerteJours ; date postérieure à ref = échéance de la précédente,
  pour les relevés reconstitués de la démo) ; avecReleve remplace le mois, RELEVES_MAX = 60. encryptData (administrateur,
  pas de state.role) refait le relevé du mois courant à chaque enregistrement → état de fin de mois. Fusion : union par mois,
  le mien si les deux côtés ont le même mois. Chefs : communPour ne garde que les groupes de leur peloton ; le reste garde tout
  (assembler ignore les relevés des parties). ~2 Ko par mois pour 230 personnes.
- journal : [{ t (ISO), qui (v3.24 : nom du compte, voir Comptes nommés), acces (accesLibelle(), déduit du mot de
  passe, jamais saisi), quoi, p? (ids des personnes concernées) }] — auteur affiché : auteurJournal / quiHtml ; filtre
  « Accès » dans la fenêtre du journal — 3000 entrées max, chiffré avec le reste.
  modif(label, détails, ids) : passer les ids pour l'historique de la fiche (historiquePersonne : par id, sinon par nom)
- reo : { noms: { "PELOTON|GOLF": nom affiché }, postes: { "PELOTON|GOLF": nb de postes prévus },
  cartec?: { date, escadrons: { [escadron]: { unite, groupes: { "PEL|GOLF": nom }, vacants: { "PEL|GOLF": [libellés] } } } } }
  Pour un escadron présent dans reo.cartec (cartecEsc), les noms de groupes et postes à pourvoir viennent de CARTEC
  (prioritaires sur reo.noms ; reo.postes ignoré) ; groupesPeloton renvoie aussi postesVacants (libellés).
- meta.cartecUnites : { codeUnitéCARTEC: escadron } (mémorisé) ; meta.cartecAlias : { "nom|prénom" CARTEC (cleNom) : id }
  = noms proches déjà validés, plus redemandés
- Migrations à l'ouverture (normalize) : v1 (types + personnes à plat) → champs ;
  schéma 2 → 3 (migrerV3, idempotente) : gants / chaussures de NRBC vers Habillement,
  ajout béret, veste, pantalon, Eryx, règles de permis par défaut ; schéma 3 → 4 (migrerV4, idempotente) : champs
  IDENTITE_V4 / CARRIERE_V4 / FAMILLE_V4 / ADMIN_V4 + vmp + pap_lien insérés à leur place, drapeaux limite / sensible /
  calcul posés sur les champs existants s'ils n'ont jamais été réglés (fin de contrat : limite, alerte 90 j) ;
  schéma 4 → 5 (migrerV5, idempotente) : casque et frag ajoutés après le dernier champ Habillement ;
  schéma 5 → 6 (migrerV6, idempotente) : Delta frag (avec gilet) et Delta ANP (masque à gaz) : famas_d, famas_danp,
  hk_gpb (ancien « GPB » renommé « Delta frag », id et dates gardés), hk_danp, ajoutés après le dernier champ du groupe ;
  pas d'ajout si le groupe a déjà un champ du même libellé fait à la main.
  schéma 6 → 7 (migrerV7, idempotente) : groupe sanguin (gsang, liste GROUPES_SANGUINS, sensible) après nsecu, sauf champ du
  même libellé ; libellés « C4 » → « C4 (secourisme au combat) » et « SAP » → « SAP (solde) » s'ils n'ont pas été changés.
  schéma 7 → 8 (migrerV8(d), idempotente, sur toutes les données) : escadrons renommés (ESCADRONS_RENOMMES, escRenomme :
  7ESC → 2CIE) dans les options du champ escadron, fiches, archives, meta.acces, meta.cartecUnites, reo.cartec.escadrons et
  clés des relevés ; le rôle d'un chef lu dans une ancienne enveloppe est renommé aussi (escRenomme dans ouvrirFichier).
  schéma 8 → 9 (migrerV9(d), idempotente) : une compagnie (estCompagnie : « 2CIE ») a des SECTIONS S1, S2… au lieu des pelotons
  P1, P2… (pelotonPour(escadron, pel) remet le bon préfixe, PCL inchangé) : options du champ peloton (+ S1–S4), fiches, archives,
  meta.acces, clés de reo.cartec, relevés ; reo.noms / postes « P… » recopiés en « S… ». pelotonPour aussi appliqué par lireFiche,
  applyImport, creerNouveaux, planCartec / appliquerCartec, rôle d'un chef ; idPeloton : « 2E SECTION » → S2. Fiche : datalist du
  peloton filtrée selon l'escadron (choixPelotons). titrePeloton : « Section N » / « Peloton N » (NRBC, CATI, Excel) ; REO d'une
  section : « Groupe de commandement », « Groupe N » (au lieu de patrouilles).

### Règles d'import (fichier Excel de l'escadron, ex. CDCTest.xlsx)
- .xlsx lu directement (zip + XML, DecompressionStream), ou CSV (UTF-8 ou Windows-1252)
- En-tête = ligne contenant « nom » ; la ligne au-dessus donne les groupes (cellules fusionnées)
- Correspondance colonnes → champs : IMPORT_MAP, modifiable dans la fenêtre d'import
- « NEANT » = pas d'info (case vide). « mort pour la France » → escadron « En attente ».
  BMC « Creer » → « À créer ». Permis : date, « oui » ou « ? ».
- Cellules non reconnues listées avant import, laissées vides
- Fusion sur nom + prénom : les cases vides du fichier n'effacent rien
- L'export CSV (2 lignes d'en-tête groupe / libellé) se réimporte à l'identique

### Statut d'une date
Expiration = date + validité (en mois).
Statuts : expiré (bad), à prévoir si moins de seuilAlerte(f) jours (warn),
à jour (ok), manquant (none), date sans échéance (info). Permis « ? » = warn.

### Organisation de l'interface (v3.2)
- Barre latérale (#sidebar, .sb-nav [data-view]) : Accueil, Personnel ; SUIVI : À faire
  (pastille = personnes avec une date expirée), CATI, NRBC, Habillement, Permis ;
  ORGANISATION : REO ; OUTILS : Préparer une liste, Statistiques, Qualité des données (pastille dorée = nb de points). En bas : menu
  « Fichier et réglages » (import, exports complets, archives, journal, réglages, mot de passe).
  Sous 900 px, la barre se replie (bouton ☰, voile #sb-voile).
- Barre du haut : titre de la page (#page-titre), « Modifications non enregistrées »,
  Annuler, Enregistrer, Verrouiller.
- Page Accueil (vue par défaut) : chiffres clés cliquables, actions courantes, « À faire »
  par escadron · peloton (bouton Voir → page À faire filtrée), situation par formation (#board,
  un compteur ouvre la page Personnel filtrée).
- Sur chaque page : filtres à gauche, 1 ou 2 actions principales visibles, le reste dans des
  menus déroulants (.dd > .dd-btn + .dd-menu) : « Exporter ▾ » (Excel, Imprimer / PDF),
  « Actions ▾ ». Un élément [data-clic="#id"] déclenche le bouton #id : pratique pour
  réutiliser une action depuis plusieurs menus sans dupliquer d'identifiant.
- Règle : ne pas ajouter de nouveau bouton visible sans le ranger dans cette logique
  (action principale visible, le reste en menu) ; jamais deux éléments avec le même id.

### Fonctionnalités
- Enregistrement automatique (v3.4) : fichier ouvert via File System Access et meta.enregAuto ≠ false ;
  markDirty → planifierAuto (AUTO_DELAI = 20 s, reporté si une fenêtre <dialog> est ouverte) → save(true).
  En automatique, jamais de fenêtre : conflit de fusion, fichier illisible ou erreur d'écriture = suspendreAuto
  (state.autoSuspendu, message dans la barre du haut) jusqu'au prochain enregistrement manuel. save() est protégé
  contre deux enregistrements simultanés (enregEnCours).
- Mise à jour depuis CARTEC (v3.5, menu « Fichier et réglages », #dlg-cartec) — logique pure, testée :
  - lireCartec(grid) : en-tête = ligne NOM + PRENOM ; colonne LIBELLE (emploi), GRADE. En-têtes « CODE : LIBELLÉ »
    sur trois colonnes (les 3 dernières avant LIBELLE) = unité (B), peloton (C), groupe (D). Ligne avec nom = personne,
    sans nom mais avec libellé = poste à pourvoir, sans libellé = même poste que la ligne au-dessus. Seules les unités
    qui ont un « COMMANDANT D'UNITE » sont gardées, plus (v3.28) le bloc de tête « CODE ECL » (ENTETE_ECL, colonne A, avant
    la première unité ; u.ecl) : peloton PCL, golf 0 « Bureau réserve » = postes avant la première cellule, puis chaque cellule
    (ligne sans nom ni libellé, titre en colonne C : FANFARE, SEM, CELL…) = golf 1, 2… idPeloton : commandement → PCL,
    « 1ER / 1ERE / 2E… » → P1, P2… Golf = rang du groupe dans le peloton (0 = commandement). Noms de groupes remis
    en minuscules avec accents courants (ACCENTS_CARTEC). Lignes surlignées en bleu (moins actifs) : importées normalement.
  - escadronPropose : réglage mémorisé, sinon « ECL » pour le bloc ECL, sinon escadron le plus fréquent des personnes retrouvées (ex. ESCADRON DE TEST 4 → 4ESC).
  - planCartec(unites, data, corresp) : alias validé, puis nom + prénom (cleNom : accents, casse, tirets ignorés) ;
    homonymes = ambigu (non traité) ; deux lignes CARTEC pour une fiche = doublon ; sinon archives (restaurer), sinon
    nom proche (nomsProches : une partie du nom — « LMIA/ROMEO » = 2 parties — identique ou à distance ≤ 2, et
    prenomsProches) parmi les fiches du même escadron ou d'un escadron hors CARTEC (« En attente ») = probable (à confirmer),
    sinon nouveau. Champs comparés : escadron, peloton, golf, spe (CHAMPS_CARTEC) — jamais grade, dates, contacts.
    absents = fiches des escadrons concernés non retrouvées → archivées (motif « Absent de CARTEC ») par défaut.
  - liens (4e paramètre de planCartec, ca.liens dans l'aperçu) : { cléLigne: id | "nouveau" } choisi dans le menu
    « Déjà dans le suivi ? » / « Fiche du suivi » (caLienSelect : absents de CARTEC, puis « En attente » / hors CARTEC,
    puis un groupe par grade décroissant ; tri parGrade dans chaque groupe) → statut « manuel ».
  - appliquerCartec(data, unites, plan, corresp, refus) : refus = cases décochées (clé de ligne ou id d'absent), ligne
    non appliquée ; probable / manuel appliqués → alias mémorisé ; écrit reo.cartec, meta.cartecUnites, meta.cartecAlias. Un seul modif() (une annulation),
    puis une entrée de journal par fiche (ids → historique de la fiche).
- Compléter depuis le fichier UIR (v3.6, « gestion du personnel », menu « Fichier et réglages », #dlg-uir) — logique pure :
  - lireUIR(grid, champs) : en-tête = ligne NOM + PRENOM puis 0 à 2 lignes de sous-en-têtes (jusqu'à la première ligne
    avec un nom). Chemin de colonne « niveau 1 › 2 › 3 » : un libellé vaut pour les colonnes suivantes (cellules fusionnées)
    jusqu'au libellé suivant du même niveau ou d'un niveau au-dessus ; le dernier niveau n'est pas reporté.
    UIR_COLONNES : règles chemin → champ (le reste est ignoré). Dates : anyDate (série Excel ou JJ/MM/AAAA), date
    illisible signalée ; « NEANT », « - »… = vide ; situation familiale normalisée (SITFAM). Deux colonnes pour un champ
    (téléphone du conjoint) : la première remplie.
  - planUIR(lu, data, escadrons, liens) : uniquement les fiches des escadrons choisis (par défaut ceux de CARTEC), jamais
    de création. Lien manuel (« aucun » = pas dans nos escadrons), SAP, alias (meta.uirAlias), nom + prénom, puis nom
    proche (probable). ajouts = cases vides remplies ; differences = valeurs différentes (memeValeur : téléphone aux
    chiffres près, texte aux accents / casse près = pas une différence) ; sansDonnees = fiches absentes du fichier.
  - appliquerUIR(data, plan, refus, prendre) : PAR DÉFAUT LE FICHIER DE SUIVI A RAISON ; prendre = « cléLigne|champ »
    où l'on choisit la valeur UIR (boutons « Tout garder : suivi / Tout prendre : UIR ») ; cases vides toujours remplies ; alias mémorisé pour probable / manuel.
  - selectFiche : menu « Même personne que… » commun à CARTEC et UIR (groupes prioritaires puis par grade décroissant).
- CARTEC lit aussi la colonne SAP : rapprochement par SAP en premier, SAP enregistré dans la fiche.
- Actualisation automatique (v3.10) : actualiser() toutes les ACTU_DELAI = 30 s et au retour sur l'onglet
  (visibilitychange). lireDisque(true) compare l'IV (pas de déchiffrement si inchangé). Fichier réécrit ailleurs :
  rien de modifié chez moi → sa version reprise ; modifications en cours → fusionner(base, disque, moi) appliqué en
  mémoire (la version du disque devient state.base, state.dirty reste vrai) ; conflit → save() (fenêtre #dlg-fusion).
  Jamais pendant une fenêtre ouverte, un enregistrement (enregEnCours), une session verrouillée ni onglet caché.
  Autre mot de passe : signalé une fois (state.ivSignale), fusion à l'enregistrement. Historique « Annuler » vidé.
- Page « Qualité des données » (controleQualite, logique pure) : doublons probables (nom + prénom, prénom
  préfixe, même mail), mail / téléphone mal formés, date dans le futur (sauf libellés « fin », « échéance »…),
  date avant 1950 (futur permis pour un champ limite ou un libellé « fin », « échéance », « validité », « péremption »…), sans escadron / peloton, nom ou prénom manquant, grade hors GRADES. Clic = fiche ; export Excel.
- Téléphones (v3.21) : reparerTel(t) (logique pure) remet le 0 perdu par Excel (9 chiffres), corrige +33 (0)6… / 0033 0… / 33 6…
  → « 06 12 34 56 78 » ; numéro déjà valide (telValide, +33612345678 compris), étranger ou irréparable : inchangé. Appliqué par
  parseCell (import Excel / CSV), lireUIR et lireFiche ; memeValeur compare après réparation. Qualité : détail « → … (réparable) »
  et bouton #qu-tels « Réparer N numéros » (telsReparables : fiches + archives, un seul modif(), journal sans les valeurs).
- Fiche : section repliable « Historique » (entrées du journal de la personne).
- Anniversaires (v3.39) : encartAnniversaires() en tête de l'accueil (#anniv, après rappelSauvegarde) ; logique pure
  prochainsAnniversaires(P, ref, jours) (champ naissance, 29 février → 28 les années non bissextiles, âge atteint) ; aujourd'hui en
  doré + ANNIV_JOURS = 30 jours, ANNIV_MAX = 6 affichés ; clic = fiche (data-fiche). Chef : son peloton seulement (state.data.personnes).
  Démo : naissance tirée par un prng à part (r4). naissance est sensible : les tests d'aller-retour d'export la retirent (sansSensibles).
- Page « Jours d'activité » (v3.32, ORGANISATION, #view-jours) — logique pure : joursPeriode (≤ JOURS_MAX = 366), plusJours,
  appliquerJours(P, dates, type | "" = effacer), compterJours(p, année) (total, parType, parMois), anneesJours, fusionJours.
  Frise : une ligne par personne (groupées escadron · peloton, parGrade), JOUR_PX = 8 px par jour, fond par mois (.jo-mois),
  un <i> par jour saisi, barre dorée = aujourd'hui (joVersAujourdhui au changement de page). Cases à cocher (joSel) +
  « Saisir des jours… » ou clic sur la frise → #dlg-jours (du / au, type ou « Effacer ces jours ») ; un seul modif() par saisie.
  Administrateur : tout, modifiable ; lecture complète : tout, lecture seule ; chef : son peloton, modifiable. Export Excel :
  feuille « Jours AAAA » (par mois, par type) + « Détail AAAA » (un jour par ligne). Démo : jours tirés par un prng à part (r3).
- Écran de verrouillage (pas de nom à saisir depuis la v3.24 : il vient du compte) : ouvrir un fichier existant, en créer un nouveau, ou « Essayer avec des données
  fictives » (donneesDemo : générateur reproductible, noms fictifs, mails @example.org ;
  mot de passe si on l'enregistre : demonstration)
- Verrouillage automatique après meta.verrouMinutes d'inactivité : les données sont chiffrées
  en mémoire (session), l'affichage est vidé (viderAffichage), on reprend avec le mot de passe
  sans perdre les modifications non enregistrées. Les instantanés « Annuler » sont effacés.
- Annuler (bouton + Ctrl+Z hors champ de saisie) : modif(label, détails) AVANT toute
  modification = instantané en mémoire (30 max) + entrée de journal. Toute nouvelle action
  qui modifie les données doit appeler modif().
- Journal des modifications (bouton en haut, recherche) : qui, quand, quoi (diffFiche pour
  les fiches : « Famas › Bravo : 01/01/2025 → 01/10/2026 »)
- Enregistrement et travail à plusieurs (v3.3) : state.base = version du fichier à
  l'ouverture (puis après chaque enregistrement ; gardée chiffrée pendant une session
  verrouillée). Avant d'écrire, lireDisque relit le fichier ; si son IV diffère de
  state.lastIv, il a été réécrit ailleurs. S'il est lisible avec la même clé : fusionner(A =
  base, B = disque, C = mes données) — fusion à trois versions, case par case pour les
  personnes et archives (par id), liste par liste, blocs entiers pour champs / REO / règles
  permis, réglages généraux clé par clé, journal = union. Ce qui n'a changé que d'un côté est
  repris ; même case changée différemment des deux côtés = conflit → fenêtre #dlg-fusion
  (ma version par défaut, « Tout garder : ma version / sa version »). Suppression d'un côté +
  modification de l'autre = conflit. Après fusion : historique « Annuler » vidé, entrée de
  journal. Si illisible (autre mot de passe) : ancien choix Écraser / Copie / Annuler.
- Changement de mot de passe (Champs et réglages) : vérifie l'ancien, nouveau sel + nouvelle clé,
  appliqué au prochain enregistrement
- Saisir une séance (page Personnel) : date + cases des formations faites + liste des présents
  (collée, fichier ou liste enregistrée, rapprochement des noms) ; seanceChangements garde une
  date plus récente déjà saisie sauf « Remplacer aussi » ; une seule entrée d'annulation
- Créer plusieurs fiches (v3.18, Personnel → Actions, #dlg-lot ; bouton #se-creer dans la séance pour les introuvables) —
  logique pure : lireNouveaux(texte, data) lit grade (GRADES_SYNONYMES : SDT → 2CL), nom en majuscules, prénom, NID → matricule,
  remarque après le NID → commentaire ; états nouveau / existe (même NID puis nom + prénom) / archive / doublon / incomplet,
  seuls les nouveaux cochés. creerNouveaux(data, lignes, commun, ids) : escadron / peloton communs, un seul modif().
- Dernier tir (v3.15, dernierTirDe / majDernierTir) : toute date du groupe d'une arme (Bravo, Charlie, Delta frag = famas_d / hk_gpb,
  Delta ANP = famas_danp / hk_danp, y compris un champ ajouté à la main) met à jour le champ …_tir du même groupe s'il est plus récent ; jamais le ToC
  (id …_toc ou libellé « ToC »). Séance : seanceChangements(…, tous) ajoute la ligne (auto: true) ; fiche : en direct
  pendant la saisie (data-base = valeur saisie à la main) et à la validation.
- Page « À faire » : echeances() — expirés + à renouveler selon les seuils réglés (jours = null, par défaut) ou sous 0/30/60/90 jours, filtre
  formation (groupe ou champ), « jamais fait » en option ; par escadron · peloton ;
  « Écrire à ces personnes » (mailto: en Cci, objet + texte ; si lien > 1900 caractères,
  adresses copiées dans le presse-papiers), copier les adresses, impression, export Excel
- Écrire aux personnes affichées (Personnel) et à la liste préparée : même mécanisme mailto
- Adresses mail par catégorie (v3.26, remplace les numéros de téléphone de la v3.23 : ce sont les mails qui servent ;
  Personnel → Actions, #dlg-mails) — logique pure : categorie(grade) = off (ASP et au-dessus) / sof
  (SGT à MAJ) / mdr / "" (grade inconnu, seulement dans « Tout le monde ») ; annuaire(P, { cat, escadron, peloton, contactables })
  = champ mail (contient « @ »), tri parGrade, contactables = contactable « oui » ; compte nonContactables / nonRenseignes / sansMail.
  Écrire à ces personnes (ecrireA, objet = titre – catégorie – escadron – peloton), copier les adresses (copierAdresses, « ; »)
  ou avec les noms (tabulations, se colle dans Excel) : presse-papiers vidé au verrouillage (adressesCopiees).
- Fiche : dates à échéance colorées (fond + « Expiré depuis… / Valide jusqu'au… »), mises à
  jour pendant la saisie ; boutons Archiver (motif) et Supprimer
- Archives (bouton page Personnel) : restaurer ou supprimer définitivement
- Tableau de situation : une tuile par groupe, une ligne par date à échéance
  renseignée ; compteurs calculés sur l'escadron / peloton filtré ; un clic filtre la liste
- Liste : recherche (toutes valeurs), filtres escadron, peloton, champ + état,
  tri par colonne, première colonne figée, colonnes affichées par groupe (puces)
- Fiche personne (v3.9) dans une modale <dialog> : titre + bandeau (#p-bandeau : rattachement, poste, tél., mail,
  alertes bad / warn) et onglets (#p-onglets, ONGLETS_FICHE : Essentiel = Identité, Contact, Carrière, Santé ; Tirs et
  formations ; Équipement = NRBC, Habillement ; Permis ; Personnel = Divers, Famille, Personne à prévenir, Administratif
  + historique). Groupe ajouté à la main : Tirs s'il a des dates à échéance, sinon Personnel (ongletDuGroupe).
  Tous les panneaux restent dans le DOM (lireFiche lit tout [data-f]). majAlertesFiche recalcule pastilles et
  bandeau pendant la saisie. ficheOnglet = dernier onglet consulté (gardé d'une fiche à l'autre). Flèches ← → au clavier.
- Champ calculé : calculDe (ancienneté de grade ← dategrade) → valeurAffichee(p, f) dans le tableau, les exports et le
  tri ; dans la fiche, lecture seule (la valeur saisie autrefois reste dans un champ caché). calcul : "age" | "anciennete"
  = durée affichée sous la date (naissance, entrée en service).
- « Champs et réglages » : groupes, libellés, validités, ajout / retrait de champs
- En-tête : date du dernier enregistrement (meta.modifie) ; à l'ouverture, date de
  modification du fichier choisi (métadonnée système, lisible sans mot de passe)
- Stats NRBC : répartition des tailles (cliquable → filtre « = valeur »), atmosphère viciée
- Préparer une liste (v3.32) : lsMemo (en mémoire, jamais enregistré) = ligne reçue (cleLigne) → personne choisie à la main ;
  réappliqué par lancerRecherche (appliquerMemo), vidé en quittant la page (setView) et au verrouillage (viderAffichage).
- Préparer une liste (v3.38) : case #ls-grade « Trier par grade » (personnesListe → parGrade, sinon ordre de la liste reçue) ;
  affichage, impression, export, mail ; gardée dans la liste enregistrée (triGrade: true, absent sinon).
- Page « Préparer une liste » : coller ou charger (xlsx/csv) une liste grade / nom / prénom,
  rapprochement automatique (ordre libre, accents/casse ignorés ; ambigu, introuvable,
  doublon signalés, correction manuelle : menu groupé par grade décroissant puis nom), choix des champs par groupe, export CSV
  (option : colonne d'état des dates, introuvables en fin de fichier), impression,
  enregistrement de la liste dans le fichier chiffré
- Page « REO » : organigramme d'un escadron construit depuis escadron → peloton → golf.
  PCL golf 0 = bloc « Commandement » ; autres golfs = bandeaux de groupe (noms par défaut :
  PCL 1 à 5 = échelon / ravitaillement / maintenance / SIC / santé, pelotons golf 0 =
  patrouille de commandement, sinon « Patrouille N »). Tri par grade décroissant.
  Postes prévus non occupés = lignes « Poste à pourvoir » (clic = nouvelle fiche préremplie).
  Impression paysage / PDF, export CSV.
- Pages « NRBC » et « CATI » : un tableau par peloton (titre « Peloton N »), un bloc
  vertical par golf (golf 0 = Commandement, sinon « Golf N » ou le nom du réglage REO),
  en-tête de colonnes répété à chaque golf, ligne de totaux (dates à échéance :
  à jour / renseignés ; autres : renseignés / effectif). Colonnes définies dans SYNTHESES :
  NRBC = tailles ANP, T3P, gants, chaussures + atmosphère viciée (+ récap des tailles) ;
  CATI = Famas dernier tir / Bravo / Charlie / Delta frag / Delta ANP, HK dernier tir / Delta frag / Delta ANP, Glock, MAG 58, Minimi, M2HB (12,7),
  SCAR H, Akeron MP, Milan MK3. Dates en rouge (expirée), orange (bientôt), vert (à jour).
  Filtre escadron + peloton (« Tous » = un tableau par peloton, une page par peloton à
  l'impression), export CSV avec colonnes d'état.
- Page « Habillement » : même présentation que NRBC (béret, veste, pantalon, gants,
  chaussures, casque, frag + récap des tailles par peloton). CATI : Eryx ajouté en anti-char.
- Page « Permis » (SYNTHESES.permis, crochets colonnes / cellule / xcell / total / filtre) :
  cartes par permis (titulaires / éligibles / à vérifier, cliquables) + filtre « Afficher ».
  Présentation « Par peloton » par défaut (comme CATI) ou « Liste complète » (tableau unique,
  escadron « Tous » possible). Vert = titulaire, bleu = éligible, orange = à vérifier ;
  règles d'éligibilité modifiables ; export Excel coloré dans les deux présentations.
- Page « Statistiques » : filtres escadron (« Tous » possible) + peloton ; chiffres clés
  (effectif, taux de validité global, dates expirées, à prévoir) ; « Armement et formations »
  (FORMATIONS : barres empilées à jour / à prévoir / expiré / jamais fait + tableau formés,
  taux de formation, taux de validité = (à jour + à prévoir) / formés, statut ✓ Bon ≥ 75 %,
  ⚠ Moyen ≥ 50 %, ✗ Critique) ; grille des taux par peloton ; barres permis (titulaires /
  éligibles) ; histogrammes des tailles. Infobulle au survol (#viz-tip), impression / PDF,
  export Excel des tableaux. Graphiques en HTML/CSS (classes .vseg, .colchart), sans bibliothèque.
  Formations sans aucune date dans le fichier masquées. Tableau « FGE — un an de service » (statFGE, GRADES_FGE = 1CL, CHA) :
  éligible si entrée en service + 12 mois ≤ aujourd'hui, sinon date d'éligibilité, ou entrée en service manquante ; clic =
  fiche ; aussi dans l'export Excel. Démo : entrée en service tirée par un prng à part (r2) pour ne rien changer d'autre.
  Carte « Évolution du taux de validité » (stEvolution : 12 derniers relevés, mois en cours recalculé en direct, cumulReleve
  sur l'escadron / peloton filtré, tauxReleve) : courbe SVG du taux global (courbeEvolution, seuils 75 / 50 %, classes .ev-*)
  + tableau formation × mois ; aussi dans l'export Excel. Démo : 12 relevés reconstitués (fin des mois précédents).
- Attention aux noms de classes CSS : « .seg » est déjà pris par le sélecteur de l'écran de
  verrouillage.
- Colonne verticale (REO, NRBC, CATI) : largeur fixe ; le libellé n'est jamais plus haut
  que le bloc (libelleVertical : abrégé « Cdt », « G1 »… s'il ne tient pas). Dans NRBC/CATI,
  un golf nommé dans le réglage REO a son nom dans un bandeau horizontal, la colonne
  verticale affiche « Golf N ».
- Enregistrement : File System Access API (Chrome/Edge, réécrit le fichier
  d'origine), sinon téléchargement. Raccourci Ctrl+S.
- Alerte avant de quitter la page s'il reste des modifications non enregistrées
- Exports Excel (.xlsx) mis en forme, générés sans bibliothèque (zipStore + XML, styles XS) :
  Personnel (réimportable : titre, ligne de groupes, ligne de libellés), liste préparée,
  REO, NRBC / CATI (une feuille par peloton). Bandeaux marine / or, dates à échéance en
  couleur (rouge expiré, orange à prévoir, vert à jour), lignes alternées, volets figés,
  impression paysage ajustée à la largeur. Avertissement « non chiffré » avant chaque export.
  v3.32 : la date seule suffit (rouge = plus valable) + légende (legendeXlsx sous le tableau : liste préparée, NRBC / CATI /
  Habillement ; feuilleLegende en 2e feuille pour l'export Personnel, la 1re reste réimportable). Colonne « État » en texte de la
  liste préparée décochée par défaut (enregistrée dans la liste : etatCol ; l'ancien « etat » est ignoré).
- Export CSV brut (page Personnel) conservé, compatible Excel FR (BOM UTF-8, ;)
- v3.37 : exports Personnel triés par nom (défaut) ou par grade (xlsxPersonnel(d, ordre) / csvPersonnel(d, ordre), ordrePersonnel,
  parGrade : grade décroissant puis nom) ; menu Exporter : « Excel / CSV trié par grade » (exporterPersonnel), fichier « …-par-grade ».

### Style
Identité du hub escadron : bleu marine (#13233F / #0B1629) et or (#C9A227).
Polices Barlow / Barlow Condensed. Couleurs de statut : vert, ambre, rouge, gris.

## Aide (v3.25, dossier suivi/aide/, publique sur GitHub Pages)
- index.html (choix du rôle) + un guide par rôle : secretariat.html (administrateurs), commandement.html (CDU, adjoints : lecture
  complète), chef.html (chefs de peloton) ; style commun aide.css (écran + impression A4, une étape par page) ; pdf/guide-*.pdf.
- Liens « Aide » dans l'outil : écran d'ouverture et bas du menu (target=_blank : le fichier reste ouvert).
- Captures : `node suivi/aide/captures.mjs [nom…]` (depuis la racine ; sans nom : toutes + les 3 PDF ; --pdf : PDF seuls).
  Chaque capture passe par pngquant s'il est installé (--quality=80-95 : 3 fois plus léger, rendu identique) ; sinon message, PNG brut.
  Chrome piloté par son protocole de débogage (comme tests/ui.mjs), écran 1440 × 900, DÉMO SEULEMENT (images publiques : jamais
  de capture d'un vrai fichier). Liste dans captures-liste.mjs : avant (code dans la page), encadres [sélecteur, numéro,
  { cote: gauche | droite | dessus | dessous | dedans, marge }], zone (recadrage), apres. Les encadrés rouges numérotés sont
  dessinés dans la page (__aide.box, coupés à la partie visible des zones qui défilent) : ils font partie de l'image.
  Rôles simulés sur la démo (state.role + appliquerRole). Les numéros des encadrés correspondent aux ol.reperes des guides.
- APRÈS UNE ÉVOLUTION VISIBLE : relancer les captures (et les PDF), relire le guide concerné.
- Photos réelles fournies par l'utilisateur : suivi/nePasMettreSurLeRepo/tuto/ (ignoré par git, données réelles : ne jamais publier).

## Tests (données fictives uniquement, publiables)
- Depuis la racine du dépôt : `node suivi/tests/run.mjs`, `node suivi/tests/ui.mjs`, `node suivi/tests/csp.mjs`.
- `node tests/run.mjs` : logique (chiffrement, import/export Excel et CSV aller-retour,
  rapprochement, permis, migrations, séance, échéances, REO, journal). Charge la partie du
  script située avant le marqueur « /* ===== Interface ===== */ » : garder la logique pure
  (sans DOM) avant ce marqueur.
- `node tests/ui.mjs` : scénario complet dans Chrome headless avec la démo (onglets, séance,
  annuler, archives, journal, exports, session verrouillée, conflit, mot de passe, qualité, historique,
  enregistrement automatique, mise à niveau 310 000 → 600 000, mot de passe changé ailleurs). Le scénario est
  injecté comme second script : son empreinte est ajoutée à la CSP de la page de test.
  Les tests CARTEC et UIR utilisent de faux fichiers (fauxCartec, fauxUIR dans run.mjs, grilles dans ui.mjs), jamais
  les vrais (nePasMettreSurLeRepo/ : CARTEC 2026.xlsx, testData.xlsx = modèle du fichier UIR).
- `node tests/csp.mjs` : met à jour l'empreinte du script dans la CSP (--verifier : contrôle seul).
  Chrome est piloté en temps réel par son protocole de débogage (--remote-debugging-port, WebSocket de Node) : le test attend
  data-fini sur body (posé à la fin du scénario, même après une erreur), limite LIMITE = 180 s. Plus de temps virtuel
  (--virtual-time-budget sautait parfois d'un coup à la fin du budget en plein chiffrement : scénario coupé une fois sur deux).
  Dans le scénario : quand(cond, max) vérifie toutes les 10 ms, attendre(ms) attend vraiment. Durée ~30 s (dont 25 s
  d'attente de l'enregistrement automatique).
- Lancer les deux après chaque évolution. Ne jamais mettre de données réelles dans tests/.

## Intégration continue (v3.32, .github/workflows/suivi.yml)
- À chaque push / pull request touchant suivi/ : .github/scripts/version-suivi.mjs verifier (VERSION = 1re entrée de NOUVEAUTES ;
  VERSION augmentée si suivi/index.html a changé depuis la dernière étiquette suivi-v*), csp --verifier, run.mjs, ui.mjs (Chrome
  du runner Ubuntu, --no-sandbox si CI ; en CI, Chrome introuvable = échec).
- Sur master, tests verts et VERSION pas encore publiée : étiquette + release GitHub « suivi-vX.Y », notes = NOUVEAUTES de la version.
  La version n'est jamais incrémentée par la CI (le texte des Nouveautés est écrit à la main).

## Limites connues
- Pas de temps réel : les modifications des autres arrivent par l'actualisation (30 s + délai de synchronisation
  Google Drive), en enregistrant ou en rouvrant. Deux enregistrements simultanés avant synchronisation Drive peuvent
  encore produire un fichier « (1) » côté Drive.
  La fusion ne marche qu'avec un fichier ouvert via File System Access (Chrome/Edge, dossier
  Google Drive pour ordinateur) et le même mot de passe ; délai de synchronisation Drive.
- Sur Firefox, Safari et mobile, l'enregistrement passe par un téléchargement.

## Pistes d'évolution
- Export calendrier (.ics) des échéances
- Raccourcis clavier (/ recherche, N nouvelle fiche)
