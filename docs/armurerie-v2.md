# Armurerie v2 (lots AR1 à AR5, décembre 2026)

Demande de Guillaume du 09/12/2026 : une vraie évolution de l'armurerie, fléchette découpée en pointe, fût, tige,
empennage, vocabulaire de Dartshopper, option tige + empennage monobloc, pièces de rechange. Maquettes validées le
09/12 (page « Strela — maquettes Armurerie », copie des sources : `/mnt/project-files/armurerie/source-maquettes/`,
images : `/mnt/project-files/armurerie/maquettes/`). Le dessin paramétrique des maquettes (`dart.js`) sert de base au
dessin de l'appli.

## Règles

- **Aucune perte de données, aucune migration de la base** : un jeu ancien est traduit à la lecture
  (`dartSetRecord`), enregistré au nouveau format quand il est réécrit. Même `id` : séances, filtres, stats par jeu
  inchangés.
- **Double écriture** : le jeu garde aussi les anciens champs plats (`weight`, `barrelWeight`, `shape`, `material`,
  `tungsten`, `grip`, `length`, `shaft`, `shaftMat`, `flight`, `flightMm`, `point`, `colors`), recalculés depuis les
  pièces à chaque enregistrement. Un téléphone pas à jour, un ami qui reçoit le jeu (`cloud.js › jeux`), une
  ancienne version qui relit une sauvegarde : tous lisent le jeu comme avant. Les pièces sont sous `parts` (jamais
  sous `point` / `shaft` / `flight`, déjà pris par les anciens champs texte).
- Une ancienne version qui réécrit le jeu perd `parts` (elle ne le connaît pas) : le jeu est alors retraduit depuis
  les anciens champs. Accepté.
- DA « Console Soyuz » : couleurs des pièces = jetons `--dart-*` ; rien d'arrondi ; pas de rouge (le centrage est
  un triangle `--fg`).

## Format d'un jeu (version 2)

```
{ id, name, archived, createdAt, model?, v: 2,
  brand?, ref? (texte ≤ 40), measuredLength? (mm 40–250), measuredWeight? (g 5–60), weightGuess? (true : poids du
  fût repris de l'ancien poids total, « à vérifier »),
  parts: {
    point:  { type: acier|souple, mount: fixe|interchangeable, system?: swiss|turbo|quick|autre (si interchangeable),
              profile: effilee|droite, len (mm 15–50), dia (mm 1.8–3.2), grip: aucune|doigts|cible|deux,
              texture: lisse|rainuree|nano|diamant|revetue, color? },
    barrel: { shape: droit|torpedo|bombe|goutte|conique|scallop, balance: avant|milieu|arriere, weight (g 5–60),
              len (mm 20–80), dia (mm 4–12), material: laiton|nickel|tungstene, tungsten? (80|85|90|95|97 ou 1–100),
              coating: aucun|titane|pvd|peint, thread: 2ba|4ba,
              grip: { avant, milieu, arriere } chacun lisse|anneaux|fraise|molete|nano|pixel|percages|ailettes,
              gripLevel (1–5 par 0,5), color? },
    shaft:  { system: separe|monobloc, size: xs|c|i|m|l, len (mm 10–70), material: nylon|alu|carbone|titane|poly|composite,
              type: fixe|rotative|verrou (monobloc : toujours fixe), color?, ring? (couleur de la bague, séparé seulement) },
    flight: { shape: standard|no6|slim|kite|pear|petit|fantail|losange, microns: 75|100|150|180,
              material: polyester|nylon|moule, fit: classique|bloque, color?, ref? (texte ≤ 40) } },
  log?: [{ at (ms), part: point|barrel|shaft|flight|set, text (« Tige moyenne → courte ») }]  (200 au plus, du plus ancien au plus récent),
  ...anciens champs plats (double écriture) }
```

Tout champ de pièce est facultatif ; un champ inconnu ou hors bornes est retiré. Monobloc : `shaft.system = 'monobloc'`,
la forme, la matière et la couleur de l'ensemble sont `flight.shape`, `shaft.material`, `shaft.color` (l'empennage
prend la couleur de la tige au dessin), `flight.ref` = référence de l'ensemble.

Valeurs types (quand une longueur manque, le dessin et les calculs prennent celle-ci, marquée « estimée ») :
pointe 32 mm Ø 2,4 ; fût 50 mm Ø 7 ; tiges xs 28, c 34, i 41, m 48, l 53 ; empennages (longueur L, demi-envergure H,
mm) standard 38/25, no6 36/22, slim 38/16, kite 38/24, pear 34/21, petit 31/20, fantail 36/26, losange 40/22.
Embôitement empennage dans la tige : 10 mm.

## Traduction d'un jeu ancien (`fromLegacy`)

shape → barrel.shape (fusele → conique) ; material, tungsten → barrel ; grip → les trois zones (rainures → fraise ;
lisse, anneaux, molete tels quels) ; barrelWeight → barrel.weight, sinon weight → barrel.weight avec
`weightGuess: true` ; length → measuredLength ; shaft courte → c, intermediaire → i, moyenne → m, longue → l
(len = valeur type) ; shaftMat → shaft.material (rotative → material nylon + type rotative) ; flight → flight.shape
(petit → petit) ; flightMm → microns le plus proche de 75/100/150/180 ; point → point.type, mount fixe ;
colors.{point, barrel, shaft, flight} → color de chaque pièce. Centrage : milieu (bombé et torpedo : avant),
gripLevel absent.

Anciens champs recalculés (`toLegacy`) : weight = measuredWeight ?? barrel.weight ; barrelWeight = barrel.weight ;
shape = barrel.shape si droit|torpedo|bombe, sinon fusele pour conique, droit pour goutte et scallop ; material,
tungsten ; grip = zone du milieu ramenée à lisse|anneaux|molete|rainures ; length = measuredLength ?? longueur montée
arrondie ; shaft = c → courte, i → intermediaire, m → moyenne, l et xs → longue / courte ; shaftMat ; flight =
standard|slim|kite|pear|petit (no6 → standard, fantail → standard, losange → kite) ; flightMm = microns / 1000 ;
point = type ; colors.

## Calculs (purs, jamais enregistrés)

`assembled(set)` : longueurs de chaque pièce (valeur type si absente, `estimated`), longueur montée = pointe + fût +
tige + empennage − 10 ; poids monté = fût + pointe (acier 7,85 g/cm³ sur un cône) + tige (g/mm : nylon .012, alu .028,
carbone .018, titane .04, poly .014, composite .016) + empennage (.25/.33/.5/.6 g pour 75/100/150/180 µm, à la surface
d'un standard). Le centrage n'est pas calculé : c'est le choix `barrel.balance`.

`logChanges(prev, next, at)` : une ligne de journal par pièce modifiée, en clair.

## Écrans

- `#/armurerie` (onglet JEUX) : râtelier à l'échelle (jeux actifs, pointes alignées, règle en mm, triangle du
  centrage), une carte par jeu (fût g, longueur, Ø, centrage ; matière, forme, grip, tige, empennage ; séances) ;
  « EN MAIN » = jeu choisi pour le prochain entraînement (`store.trSetup.setId`) ; NOUVEAU JEU ; partir d'un modèle et
  jeux archivés repliés.
- `#/armurerie/pieces` (onglet PIÈCES, AR5), `#/armurerie/comparer[/<a>/<b>]` (onglet COMPARER, AR4).
- `#/armurerie/nouveau[/<modèle>]` : nom + point de départ, CRÉER → fiche.
- `#/armurerie/<id>` : fiche « plan technique » (cotes par pièce, cote totale, pastilles, mesures, 4 pièces, journal,
  chiffres avec ce jeu), CE JEU : identité et mesures, archiver / supprimer (règle d'avant : un jeu utilisé s'archive).
- `#/armurerie/<id>/pointe|fut|tige|empennage|identite` : un écran par pièce, VALIDER enregistre (journal), ANNULER
  revient. Tige : SÉPARÉS / MONOBLOC en tête ; en monobloc, l'écran devient « Tige et empennage » et l'empennage
  n'a plus d'écran propre (la fiche montre une seule ligne TIGE ET EMPENNAGE).

## Pièces de rechange (AR5)

Réglage `armory` (`settings`, clé `armory`, sans migration) : `{ parts: [{ id, kind: point|barrel|shaft|flight|mono,
data (champs de la pièce), qty (0–99), createdAt }] }`, joint à la sauvegarde (`settings.armory`, facultatif). MONTER
SUR UN JEU recopie `data` dans la pièce du jeu (journal). « MONTÉ : <jeu> » = égalité des champs.
