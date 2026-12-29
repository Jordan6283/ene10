/* Fiches de révision personnelles. Pas un document Enedis : réglages, gammes d'entretien, notices et consignes du poste priment.
   Les valeurs « usuelles » sont des repères de métier, pas des critères d'acceptation. Aucun essai sans consignation ou autorisation. */
(function (root) {
const PUB = 'Valeurs issues de documents publics, complétées par les principes du métier.';
const GEN = 'Principes et valeurs usuelles : les critères officiels sont ceux de la notice et de la gamme du poste.';
const F = (titre, source, parties, retenir, question, reponse) => ({ titre, source, parties: parties.map(([h, t]) => [h, t.trim()]), retenir, question, reponse });
const fiches = [
F("Architecture du poste source et rames", PUB, [
["Chemin de l’énergie", `Ligne HTB → sectionneur → disjoncteur HTB → TC → transformateur HTB/HTA → arrivée HTA → rame → départs.
En HTB1, la structure cible va jusqu’à 3 transformateurs (20 ou 36 MVA) et 6 demi-rames.`],
["Demi-rame", `Jusqu’à 11 unités : au plus 7 départs, 1 arrivée, couplage ou pont de barres, condensateur, réserve. Départs en 400 ou 1 250 A.
Verrouillages : on ne manœuvre pas un sectionnement en charge, la mise à la terre n’est possible que si l’élément est isolé.`],
["Secours et permutation", `Perte d’un transformateur : l’automate ouvre l’arrivée en défaut puis ferme le couplage ou l’arrivée de secours.
Conditions : pas de défaut sur la rame, puissance disponible suffisante, un seul point neutre en service après manœuvre.`],
["Entretien et essais", `Visite : thermographie, bruits de décharges, condensation, chauffage des cellules, pression ou vide.
Essais : isolement de la rame, tenue diélectrique, résistance des jeux de barres, verrouillages, permutation en réel ou en simulation, détection de décharges partielles.`],
["Pannes typiques", "Serrage défaillant (échauffement), humidité (amorçage), extrémité de câble mal réalisée, verrouillage ou fin de course déréglé."]],
"Toujours raisonner en schéma normal puis en schéma secourant.", "Courant nominal HTA d’un 36 MVA sous 20 kV ?", "36 000 / (√3 × 20) ≈ 1 040 A."),

F("Transformateur : comment ça marche", GEN, [
["Principe", `Deux enroulements par phase autour d’un circuit magnétique. U1/U2 = N1/N2. Couplage courant : étoile côté HTB, triangle ou étoile côté HTA, avec un indice horaire.
In = S / (√3 × U). Icc aux bornes ≈ In / ucc (réseau amont infini).`],
["Constitution", `Parties actives (noyau, cuivre, papier), huile (isole et refroidit), cuve, conservateur avec membrane ou vessie, assécheur d’air, radiateurs, ventilateurs, traversées (souvent à condensateur), changeur de prises, coffret auxiliaire.`],
["Refroidissement", "ONAN : huile et air naturels. ONAF : ventilateurs déclenchés par la température, qui augmentent la puissance disponible."],
["Vieillissement", "Le papier ne se répare pas. Sa vie dépend de la température, de l’eau et de l’oxygène : environ 6 à 8 °C de plus au point chaud doublent la vitesse de vieillissement."],
["Pertes", "Pertes à vide (fer), permanentes. Pertes en charge (cuivre), proportionnelles au carré du courant."]],
"L’huile se change, le papier non.", "Pourquoi un assécheur d’air ?", "Le conservateur respire avec la température : on empêche l’humidité d’entrer."),

F("Transformateur : entretien", GEN, [
["Visite régulière", `1. Niveaux d’huile (cuve, régleur, traversées).
2. Fuites sur joints, vannes, radiateurs.
3. Gel de silice : remplacé quand la couleur a viré sur la plus grande partie.
4. Températures huile et enroulements, index maximum, puis remise à zéro si prévue.
5. Ventilateurs, chauffage et étanchéité des coffrets.
6. Bruit anormal, traversées fêlées ou polluées, mises à la terre cuve et neutre.`],
["Entretien hors tension", "Nettoyage des traversées, resserrage au couple, contrôle des connexions, des ventilateurs et des capteurs, essais des protections propres, reprise des fuites et de la peinture."],
["Huile", "Prélèvement propre, flacon adapté, cuve en dépression exclue, température notée. Analyses : gaz dissous, eau, tension de claquage, acidité, furanes (état du papier)."],
["Traitements", "Filtration, séchage et dégazage de l’huile, remplacement de joints, de l’assécheur ou d’une traversée. Après appoint ou traitement : purger l’air des relais et traversées et respecter le repos avant remise sous tension."]],
"Notez les valeurs : c’est la tendance qui annonce la panne.", "Que faire après une intervention sur l’huile ?", "Purger l’air (Buchholz compris) et respecter le temps de repos, sinon alarme ou déclenchement."),

F("Transformateur : essais pas à pas", GEN, [
["Avant", "Consigné, déconnecté si nécessaire, cuve à la terre, personne sur les bornes. Noter température d’huile et météo. Décharger les enroulements après chaque essai en continu."],
["Isolement", `Mégohmmètre (souvent 5 kV) : HT/masse, BT/masse, HT/BT. Lecture à 1 et 10 min.
Indice de polarisation = R10 / R1 : au-dessus d’environ 1,5 à 2, c’est rassurant.`],
["Rapport et couplage", "Sur toutes les prises. Écart usuel admis : ±0,5 % du rapport assigné (CEI 60076-1). Un écart sur une phase évoque des spires en court-circuit."],
["Résistance des enroulements", "Courant continu jusqu’à stabilisation, toutes prises. Comparer les phases et la mesure d’usine ramenée à la même température. Démagnétiser ensuite."],
["Diélectrique", `Tangente delta et capacité des enroulements et traversées : une hausse signale humidité ou dégradation. Une capacité de traversée qui monte est urgente.`],
["Géométrie et magnétique", "Courant à vide, réactance de fuite (déplacement d’enroulement), réponse en fréquence (SFRA) après un court-circuit violent ou un transport."]],
"Une mesure sans référence et sans température ne vaut presque rien.", "Quel essai après un fort court-circuit proche ?", "Réactance de fuite et SFRA, avec une analyse des gaz dissous."),

F("Huile : analyse des gaz dissous", GEN, [
["Gaz et causes", `H2 : décharges partielles.
CH4, C2H6 : échauffement modéré.
C2H4 : point chaud élevé.
C2H2 : arc.
CO, CO2 : papier.`],
["Interprétation (CEI 60599)", "Trois rapports : C2H2/C2H4, CH4/H2, C2H4/C2H6. Triangle de Duval avec CH4, C2H4, C2H2. Un rapport CO2/CO bas (moins de 3 environ) oriente vers le papier."],
["Méthode", "On regarde les valeurs et surtout la vitesse d’évolution. En cas de doute, second prélèvement rapproché."],
["Piège", "Une fuite entre le compartiment du régleur et la cuve pollue l’huile en acétylène sans défaut dans la cuve."]],
"Acétylène qui apparaît : on alerte.", "D’où peut venir de l’acétylène sans défaut interne ?", "D’une communication avec l’huile du régleur."),

F("Relais Buchholz : fonctionnement, essais, gaz", GEN, [
["Où et comment", `Sur le tuyau entre cuve et conservateur, monté en pente. Deux organes :
• flotteur haut : du gaz s’accumule (quelques centaines de cm³) ou le niveau baisse → ALARME.
• clapet ou flotteur bas : flux d’huile brutal vers le conservateur (ordre de 1 m/s) ou niveau très bas → DÉCLENCHEMENT HTB et HTA.`],
["Entretien", "Hublot, niveau de gaz, étanchéité, boîte à bornes sèche, isolement du câblage, vannes amont et aval bien ouvertes, sens de la flèche vers le conservateur."],
["Essais", `1. Prévenir la conduite, maîtriser le déclenchement (consignation ou inhibition autorisée).
2. Bouton d’essai : alarme puis déclenchement.
3. Injection d’air par le robinet d’essai : le flotteur haut doit donner l’alarme.
4. Vérifier signalisations, téléconduite et ouverture des disjoncteurs.
5. Purger tout l’air, remettre vannes et circuits en service.`],
["Après un fonctionnement", `Ne rien réarmer avant analyse. Noter volume et couleur du gaz, prélever gaz et huile avec le dispositif prévu, ne pas essayer d’enflammer sur place.
Repères : incolore = air probable ; blanchâtre = papier ; gris ou noir = huile décomposée par arc. L’analyse en labo tranche.`]],
"Déclenchement Buchholz : aucune remise sous tension sans diagnostic.", "Alarme seule avec gaz incolore : que suspecter ?", "Entrée d’air ou fuite, à confirmer par analyse."),

F("Régleur en charge : fonctionnement, entretien, essais", GEN, [
["Comment ça marche", `Sélecteur : choisit la prise suivante sans courant. Commutateur : transfère le courant en quelques dizaines de ms en passant par des résistances de transition, sans jamais ouvrir le circuit (dans l’huile ou des ampoules à vide). Commande motorisée avec butées électriques et mécaniques, compteur de manœuvres.`],
["Régulateur", "Compare la tension HTA à la consigne. Bande morte, temporisation, blocages (manque de tension, surintensité). Un cran fait de l’ordre de 1 à 1,7 % selon le transformateur."],
["Entretien", "Selon nombre de manœuvres et ancienneté fixés par le constructeur : huile du compartiment, usure des contacts, résistances, ressort, joints, relais de protection du régleur, mécanisme et graissage."],
["Essais", `1. Une impulsion = un seul cran.
2. Butées haute et basse, électriques et mécaniques.
3. Concordance position locale et téléconduite.
4. Rapport et résistance sur toutes les prises.
5. Continuité pendant la commutation et résistance dynamique (compare la signature des phases).
6. Courant moteur, temps de manœuvre, valeur des résistances de transition.`],
["Pannes", "Contacts usés ou cokéfiés, résistance coupée, ressort, désynchronisme sélecteur/commutateur, moteur qui fait plusieurs crans, fuite vers la cuve."]],
"Le circuit ne doit jamais s’ouvrir pendant la commutation.", "Que révèle la résistance dynamique ?", "Usure des contacts, rupture de résistance, coupure brève invisible à la mesure statique."),

F("Protections du transformateur (87T, températures, cuve)", GEN, [
["Différentielle 87T", `Compare les courants HTB et HTA après correction du rapport et de l’indice horaire. Seuil à pourcentage : il monte avec le courant traversant pour tolérer les erreurs de TC. Retenue harmonique 2 (enclenchement) et 5 (surflux). Seuil haut instantané sans retenue.`],
["Températures", `Thermostat d’huile et image thermique (température d’huile plus échauffement simulé par le courant). Étages usuels : ventilation, alarme, déclenchement. Repères fréquents d’huile : alarme vers 85 à 95 °C, déclenchement vers 95 à 105 °C.`],
["Autres", "Buchholz, relais de flux du régleur, masse cuve (cuve isolée, un seul point de terre à travers un TC), soupape de surpression, niveaux d’huile, max de courant de secours."],
["Essais 87T", `1. Vérifier rapports, polarités et point unique de terre des TC.
2. Injecter un seul côté : déclenchement au seuil.
3. Injecter les deux côtés en situation traversante : pas de déclenchement.
4. Tracer quelques points de la caractéristique.
5. Vérifier la retenue harmonique et les ordres vers les deux disjoncteurs.`],
["Essais températures et cuve", "Sondes dans un bain ou un four d’étalonnage, forçage des seuils, démarrage des ventilateurs. Masse cuve : injection primaire et isolement de la cuve."]],
"Une différentielle qui déclenche à l’enclenchement ou sur défaut externe : suspectez TC et réglages.", "Pourquoi l’harmonique 2 ?", "Le courant d’enclenchement en contient beaucoup, un défaut interne très peu."),

F("Disjoncteur HTB : fonctionnement et entretien", GEN, [
["Coupure", "Chambre SF6 : à l’ouverture, le gaz est comprimé ou chauffé par l’arc puis soufflé sur lui, qui s’éteint au passage à zéro du courant. Contacts principaux puis contacts d’arc."],
["Commande", `Tripolaire (une commande pour les 3 pôles) ou pôle par pôle. Ressorts réarmés par moteur, ou hydraulique.
1 bobine d’enclenchement, souvent 2 bobines de déclenchement. Anti-pompage, discordance de pôles, surveillance de densité SF6 à deux seuils (alarme puis blocage).
Séquence assignée usuelle : O – 0,3 s – CO – 3 min – CO.`],
["Entretien", `1. Pression ou densité SF6, fuites, compteur de manœuvres.
2. Chauffage et étanchéité du coffret, bornes, contacteurs.
3. Mécanisme : graissage, amortisseurs, ressorts, moteur, temps de réarmement.
4. Isolateurs, connexions au couple, mise à la terre.
La révision des chambres dépend des manœuvres et du courant coupé cumulé.`],
["Pannes", "Bobine grillée, contact auxiliaire déréglé, moteur ou fin de course, fuite SF6, gommage du mécanisme (première manœuvre lente)."]],
"Avant d’intervenir sur la commande : ressorts détendus, alimentations coupées.", "Rôle de l’anti-pompage ?", "Empêcher des fermetures répétées si l’ordre de fermeture persiste sur un défaut."),

F("Disjoncteur HTB : essais pas à pas", GEN, [
["Préparation", "Consigné, mises à la terre selon la procédure d’essai, commande en local, analyseur branché sur les pôles et les bobines."],
["Temps et simultanéité", `Mesurer O, F, CO sur chaque pôle. Repères : ouverture 20 à 35 ms, fermeture 50 à 100 ms (notice).
Écart entre pôles (CEI 62271-100) : environ 3,3 ms à l’ouverture, 5 ms à la fermeture.
Enregistrer course, vitesse et courant des bobines : une signature lente signale un gommage.`],
["Tension minimale", "En courant continu, les bobines doivent fonctionner : déclenchement de 70 à 110 % de la tension assignée, enclenchement de 85 à 110 %. Tester les deux bobines de déclenchement séparément."],
["Résistance de contact", "Courant continu d’au moins 50 A, mesure en µΩ pôle par pôle. Comparer à l’usine : hausse notable ou phase différente des autres = à traiter."],
["SF6 et isolement", "Pureté, point de rosée, produits de décomposition (SO2). Manipulation avec groupe de récupération et attestation, jamais de rejet à l’air. Isolement pôle ouvert et pôle/terre."],
["Fonctionnel", "Seuils de densité (alarme, blocage), discordance de pôles, anti-pompage, local/distance, signalisations, déclenchement depuis chaque protection."]],
"Faites la mesure de la première manœuvre après repos quand c’est possible.", "Pourquoi la première manœuvre ?", "Elle révèle un mécanisme gommé que les suivantes masquent."),

F("Disjoncteur HTA à vide et cellules", GEN, [
["Fonctionnement", "Ampoule sous vide : l’arc est fait de vapeur métallique qui se recombine au zéro de courant. Très endurant, sans gaz à surveiller. Débrochable ou fixe avec sectionneur."],
["Entretien", "Commande à ressorts, pinces d’embrochage, volets isolants, propreté des isolants, verrouillages d’embrochage."],
["Essais", `1. Temps d’ouverture et fermeture, simultanéité.
2. Résistance de contact.
3. Isolement phases, terre, contacts ouverts.
4. Intégrité du vide : tenue diélectrique contacts ouverts.
5. Usure des contacts selon le repère constructeur.
6. Bobines à tension minimale.`],
["Pannes", "Perte de vide (invisible à l’œil), pince chauffante, verrouillage forcé, contact auxiliaire."]],
"Le vide ne se contrôle que par essai diélectrique.", "Que risque une ampoule qui a perdu le vide ?", "Une coupure ratée avec arc entretenu."),

F("TC et TT : fonctionnement et essais", GEN, [
["Fonctionnement", `TC en série : secondaire 1 ou 5 A, jamais ouvert en service (tension dangereuse). Classe 5P20 : erreur d’environ 5 % jusqu’à 20 fois In.
TT en parallèle : secondaire vers 100 V, jamais en court-circuit. Triangle ouvert : il délivre la tension homopolaire (3V0).`],
["Essais TC", `1. Isolement primaire, secondaire, terre.
2. Polarité (méthode de la pile ou valise).
3. Rapport par injection primaire.
4. Courbe de magnétisation : repérer le coude et comparer les phases.
5. Résistance du secondaire et charge réelle de la filerie.
6. Un seul point de terre. Démagnétiser après essai en continu.`],
["Essais TT", "Isolement, rapport, polarité, continuité des fusibles ou disjoncteur, charge, tension au triangle ouvert, résistance anti-ferrorésonance."],
["Entretien et pannes", "Niveau d’huile ou fissures, serrage des bornes, boîtes d’essais bien refermées. Pannes : polarité inversée, TC saturé, fusible TT fondu, deux terres."]],
"Avant d’ouvrir un circuit de TC : court-circuiter.", "Effet d’une polarité inversée ?", "Protections directionnelles et différentielle qui voient à l’envers."),

F("Régime de neutre : ce qui se passe au défaut", PUB, [
["Principe", "En défaut phase-terre, le courant se referme par le neutre du poste et par les capacités des câbles et lignes sains. Le régime de neutre fixe ce courant, les surtensions et le mode de détection."],
["Ordres de grandeur", `V simple = 20 000 / √3 ≈ 11 550 V.
40 Ω : environ 300 A. 12 Ω : environ 1 000 A.
Compensé : moins d’environ 40 A.
Capacitif : environ 3 A par km de câble, moins de 0,1 A par km d’aérien.`],
["Tension homopolaire", `Défaut à 30 Ω puis 350 Ω, V0/Vn : neutre 12 Ω, 27 % et 3 % ; 40 Ω, 55 % et 9 % ; compensé, 100 % et 66 %.
En défaut franc, les phases saines montent vers la tension composée.`],
["Homopolaire", "Ir = I1 + I2 + I3 = 3 I0 ; Vr = V1 + V2 + V3 = 3 V0. En régime sain et équilibré, les deux sont presque nuls."]],
"Le neutre ne change pas la charge, il change le défaut.", "Pourquoi les isolants sont sollicités en compensé ?", "Les phases saines montent à la tension composée tant que le défaut dure."),

F("BPN, RPN : fonctionnement, entretien, essais", GEN, [
["BPN", "Bobine de point neutre, couplage zigzag : impédance très forte en régime équilibré, faible en homopolaire. Elle offre un neutre quand le transformateur n’en donne pas (secondaire triangle)."],
["RPN", "Résistance entre le point neutre et la terre. Elle limite et calibre le courant actif de défaut. Elle est prévue pour un courant fort mais bref : un défaut persistant l’échauffe."],
["Entretien", "BPN à huile : niveau, fuites, assécheur, Buchholz ou pression, traversées. RPN : éléments résistifs, corrosion, isolateurs, grillage, connexions de terre, TC de neutre."],
["Essais", `1. Isolement des enroulements et de la résistance.
2. Résistance en continu de la BPN, phases comparées.
3. Impédance homopolaire comparée à la plaque.
4. Valeur ohmique de la RPN comparée à l’origine.
5. TC de neutre et protections associées (secours homopolaire).
6. Huile de la BPN.`],
["Pannes", "RPN coupée (neutre isolé, surtensions, protections aveugles), spires de BPN en court-circuit, connexion de terre desserrée."]],
"Jamais de circuit de neutre ouvert par mégarde.", "Que se passe-t-il si la RPN est coupée ?", "Le neutre devient isolé : courant de défaut capacitif seul et détection dégradée."),

F("Compensation : IC et accord automatique", PUB, [
["Fonctionnement", "L’IC crée le neutre et insère une réactance à gradins (interrupteurs sous vide, bain d’huile). Le courant inductif s’oppose au capacitif ; la résistance laisse au moins 20 A actifs pour la détection."],
["Système d’accord", "Il observe V0 (dû aux dissymétries naturelles) en faisant varier les gradins, estime la capacité du réseau et se place près de la résonance. Désaccord limité à l’ordre de 40 A. Il recalcule après un changement de schéma."],
["Entretien", "Huile, assécheur, commande des interrupteurs, coffret, alimentation de l’automate, liaisons de mesure V0, résistance de puissance."],
["Essais", `1. Manœuvre de chaque gradin et retour de position.
2. Lancement d’un accord et cohérence avec la capacité attendue.
3. Entrées de mesure V0 et I neutre par injection.
4. Alarmes : défaut automate, désaccord, gradin bloqué.
5. Isolement, résistances et huile.`],
["Pannes", "Gradin bloqué, accord impossible, V0 permanent élevé par désaccord ou réseau dissymétrique, défaut auxiliaire."]],
"Un V0 permanent anormal après manœuvre : vérifiez l’accord.", "Pourquoi V0 est maximal près de l’accord ?", "Le circuit neutre et capacités entre en résonance."),

F("PWH : la protection wattmétrique homopolaire", PUB, [
["Ce qu’elle calcule", `P0 = V0 × I0 × cos φ. Elle n’agit que si la puissance active homopolaire dépasse le seuil ET dans le bon sens, avec V0 au-dessus de son seuil.
Départ sain : courant surtout capacitif (φ proche de 90°), peu de watts. Départ en défaut : il porte la composante active de la RPN, en sens opposé.`],
["Raccordement", "I0 par tore ou somme de 3 TC ; V0 par triangle ouvert des TT ou calcul interne. Le sens du tore, des TC et le blindage de câble repassé dans le tore sont les erreurs classiques."],
["Réglages à lire", "Seuil en puissance ou courant actif, seuil V0, secteur angulaire, temporisation (ordre de 1 s au poste). Pour un client consommateur : 120 kW en souterrain, 40 ou 80 kW avec aérien."],
["Essai par injection", `1. Ouvrir les boîtes d’essais, sécuriser le déclenchement.
2. Injecter V0 puis I0 avec le déphasage dans la zone d’action : noter le seuil de démarrage et de retour.
3. Balayer l’angle : relever les limites du secteur.
4. Inverser I0 de 180° : aucun déclenchement.
5. À 90° (capacitif pur) : aucun déclenchement.
6. V0 sous son seuil : rien.
7. Mesurer la temporisation, puis vérifier disjoncteur, signalisation, réenclencheur.`],
["Contrôle en service", "Vérifier le sens de raccordement par mesure de V0 et I0 réels ou essai primaire du tore : l’injection secondaire ne prouve pas le câblage amont."]],
"Seuil juste mais sens faux = protection inutile.", "Pourquoi l’essai à 90° ?", "Pour prouver qu’elle ne réagit pas au courant capacitif d’un départ sain."),

F("Max de courant phase et terre : essais", GEN, [
["Fonctionnement", "50/51 phase, 50N/51N terre. Temps indépendant (fixe) ou dépendant (plus le courant est fort, plus c’est rapide). En neutre résistant, seuil terre au-dessus de 1,3 fois le capacitif propre du départ, sinon directionnelle."],
["Calcul de réglage", "Au-dessus de la charge et de la reprise, sous le plus petit Icc biphasé en bout de départ (repère : 0,8 × Icc min). Sélectivité : environ 0,3 s entre étages."],
["Essais", `1. Comparer réglages affichés et fiche en vigueur, rapport TC compris.
2. Monter le courant jusqu’au démarrage, redescendre jusqu’au retour (rapport usuel 0,95).
3. Temps à 1,2 puis 2 fois le seuil, seuil violent compris.
4. Chaque phase et la terre.
5. Sélectivité logique : présence du blocage aval.
6. Ordre réel au disjoncteur.
Tolérances : celles de la notice du relais.`],
["Pannes", "Mauvaise table de réglage active, rapport TC faux, boîte d’essais restée ouverte, liaison logique coupée."]],
"Un essai réussi avec la mauvaise fiche de réglage ne vaut rien.", "Pourquoi tester le retour ?", "Une protection qui ne retombe pas peut déclencher après disparition du défaut."),

F("Déclenchement : la chaîne complète et la défaillance disjoncteur", GEN, [
["La chaîne", "TC/TT → protection → contact de sortie → filerie et boîtes d’essais → contact auxiliaire du disjoncteur → bobine → mécanisme. Le courant continu est indispensable."],
["Surveillance", "La surveillance du circuit de déclenchement fait passer un faible courant dans la bobine et alarme si la filerie ou la bobine est coupée."],
["Défaillance disjoncteur", "Si le courant persiste après un ordre de déclenchement (temporisation courte, ordre de 100 à 200 ms), ordre aux disjoncteurs amont."],
["Réenclencheur", `Cycle rapide, puis un ou plusieurs lents, puis définitif.
Essais : injecter un défaut fugitif, semi-permanent, puis permanent ; vérifier nombre de cycles, temps morts, temps de récupération, verrouillage et mise hors service.`],
["Essais de la chaîne", "Déclenchement réel depuis chaque protection, chaque bobine, chaque polarité, surveillance de filerie (ouvrir et constater l’alarme), signalisations jusqu’à la conduite."]],
"Testez la chaîne entière, pas seulement le relais.", "Que fait la défaillance disjoncteur ?", "Elle fait éliminer le défaut par l’étage amont quand le disjoncteur ne coupe pas."),

F("Plan de protection et découplage", PUB, [
["Étages", "Client → départ HTA → arrivée → transformateur → HTB. L’aval agit d’abord, l’amont secourt."],
["Temps côté client", "Terre : 0,2 s au plus en neutre impédant, 0,55 s en compensé. Court-circuit : 0,2 s au plus."],
["Découplage des productions", `La protection de découplage sépare le producteur sur défaut : tension basse (85 % Un) ou haute (115 % Un), fréquence hors 47,5 à 51,5 Hz, maximum de V0 (10 % Vn). Plusieurs types (H.1 à H.5) selon le raccordement.`],
["Essais", "Chaque seuil et temporisation par injection de tension et fréquence, ordre réel à l’organe de découplage, télédécouplage le cas échéant."],
["Quand revoir le plan", "Nouveau raccordement, câble ajouté, changement de neutre ou de transformateur."]],
"Sélectivité d’abord, secours ensuite.", "Rôle du découplage ?", "Éviter qu’un producteur alimente un défaut ou un îlot."),

F("CI : injection TCFM 175 Hz", PUB, [
["Fonctionnement", "Un générateur statique produit le 175 Hz modulé en trains d’impulsions (les ordres). Un transformateur d’injection, en série sur la liaison HTA, superpose ce signal au 50 Hz. Des éléments d’accord adaptent l’impédance."],
["Niveaux", "Émission réglée à 2,3 % ; au moins 1,37 % en aval, au plus 0,43 % vers l’amont."],
["Entretien", "Ventilation et filtres du générateur, condensateurs, connexions, transformateur d’injection, organes de court-circuitage et de séparation, horodatage."],
["Essais", `1. Émission d’un ordre de test autorisé.
2. Mesure sélective du 175 Hz sur la rame (tension en %).
3. Vérification des trames et des temps.
4. Défauts et signalisations du générateur, secours éventuel.`],
["Consignation", "Le générateur est une source : le séparer, et appliquer la procédure de court-circuitage de l’enroulement série, qui porte le courant de charge."]],
"En injection série, on n’ouvre jamais n’importe quoi en charge.", "Signal faible partout : où chercher ?", "Générateur, accord et circuit d’injection ; faible sur une zone : absorption par une installation."),

F("Sectionneurs, mises à la terre, parafoudres", GEN, [
["Fonctionnement", "Le sectionneur isole à vide avec coupure visible. Le sectionneur de terre fixe le potentiel, avec verrouillage. Le parafoudre à oxyde de zinc est isolant en service et conducteur sur surtension."],
["Entretien", "Contacts et graissage, alignement des couteaux, fins de course, verrouillages, moteur. Parafoudres : isolateur, pollution, compteur de décharges, courant de fuite."],
["Essais", "Manœuvres complètes en local et distance, concordance des trois pôles, résistance de contact, verrouillages (tenter la manœuvre interdite dans le cadre prévu), isolement et courant de fuite du parafoudre."],
["Pannes", "Fermeture incomplète (échauffement), verrouillage grippé, parafoudre humide qui chauffe (thermographie)."]],
"Vérifiez la position réelle des couteaux, pas seulement le voyant.", "Signe d’un parafoudre fatigué ?", "Courant de fuite en hausse et échauffement."),

F("Câbles HTA et condensateurs", GEN, [
["Câbles", `Âme, isolant synthétique, écran à la terre. Points faibles : extrémités et jonctions.
Essais : continuité et isolement, essai de gaine extérieure, tenue en tension à très basse fréquence (0,1 Hz), tangente delta, décharges partielles. Localisation par échométrie puis onde de choc.`],
["Condensateurs", "Gradins qui fournissent du réactif, avec selfs de choc limitant le courant d’enclenchement. Protections : surintensité et déséquilibre entre étoiles."],
["Entretien et essais", "Boîtiers gonflés ou fuites, connexions, mesure de capacité élément par élément, isolement."],
["Sécurité", "Câble et condensateur gardent une charge : décharger, vérifier, mettre à la terre, et attendre avant de réenclencher."]],
"Après essai en tension, on décharge longuement.", "Comment voir un élément de condensateur claqué ?", "Déséquilibre détecté et capacité mesurée différente."),

F("Batteries, chargeurs et courant continu", GEN, [
["Fonctionnement", "Le chargeur alimente les utilisations et maintient la batterie en floating. À la perte de l’alternatif, la batterie fournit protections, bobines et automates (48 ou 127 V selon les postes)."],
["Entretien", "Tension de floating, température, niveau d’électrolyte si ouverte, bornes, gonflement, ventilation, alarmes du chargeur."],
["Essais", `1. Tension et résistance interne par élément.
2. Essai de capacité par décharge contrôlée, avec secours prévu.
3. Alarmes mini et maxi tension, défaut chargeur.
4. Détection de défaut à la terre du réseau continu.`],
["Défaut terre continu", "Un seul défaut n’arrête rien, un second peut provoquer un ordre intempestif ou empêcher un déclenchement : à rechercher sans tarder."]],
"Sans continu, les protections ne déclenchent plus rien.", "Pourquoi essayer la capacité ?", "Une batterie peut afficher une bonne tension et s’effondrer en charge."),

F("Contrôle-commande numérique", GEN, [
["Fonctionnement", "Des équipements de tranche acquièrent états et mesures, assurent protections et commandes ; un calculateur de poste les réunit, horodate, lance les automates et dialogue avec la conduite."],
["Informations", "Télésignalisations, télémesures, télécommandes, consignateur d’états."],
["Entretien et essais", `Alarmes d’autosurveillance, synchronisation horaire, alimentations, versions sauvegardées.
Essais point à point : forcer chaque information et vérifier son libellé à la conduite ; chaque commande avec ses verrouillages ; automates avec leurs conditions de blocage.`],
["Avant essai", "Mode essai ou inhibition de la téléconduite selon la procédure, puis restitution contrôlée."]],
"Un libellé faux à la conduite est un défaut grave.", "Qu’est-ce qu’un essai point à point ?", "Vérifier chaque information ou ordre de bout en bout."),

F("PCCN3 : architecture", "Sources publiques SCLE et ACTIA (deux fournisseurs). Le matériel et les réglages de votre poste peuvent différer.", [
["De quoi on parle", "PCCN : palier de contrôle-commande numérique des postes sources (protection, automatisme, conduite). Deux offres publiques : ACTIA (gamme Relyance) et SCLE (gamme ARKENS, PCCN3 V2 autorisé par Enedis à titre temporaire)."],
["Les trois briques SCLE", `ARKENS PR : protection numérique multifonction.
ARKENS CC : calculateur de tranche ou de lot (entrées et sorties, états, mesures, automatismes).
ARKENS CP : calculateur de poste, IHM et passerelle vers la téléconduite.`],
["Tranches citées par ACTIA", "Départ, arrivée, condensateur, couplage, dérivation, transformateur, avec des fonctions comme PVH-HTB et SAA. Architecture modulaire et IHM tactiles."],
["Communication (gamme SCLE)", `CEI 61850 : MMS pour la supervision, GOOSE pour les échanges rapides entre équipements.
Redondance de réseau PRP ou HSR. Téléconduite : CEI 60870-5-101/104 ou HNZ.
La configuration exacte retenue au poste est à vérifier.`],
["Entretien et essais", `1. Lire les autodiagnostics et le consignateur.
2. Sauvegarder et noter les versions (logiciel, réglages).
3. Vérifier la synchronisation horaire et les liaisons redondantes, une à la fois.
4. Passer en essai, injecter, contrôler les ordres et les remontées à la conduite.
5. Restituer et vérifier qu’aucun mode essai ne reste actif.`]],
"Protection, calculateur de tranche, calculateur de poste : sachez qui fait quoi.", "À quoi sert un message GOOSE ?", "À transmettre très vite une information entre équipements sur le réseau, par exemple un blocage."),

F("PCCN3 : le lot automatisme", "Source publique : page Lot Automatisme de SCLE. Le principe des automates est expliqué de façon générale.", [
["Composition", `Une armoire avec un calculateur et trois racks :
• BAS : boîtier alarme secours.
• TGC : tranche générale commune.
• PLD : platine de découplage.`],
["Fonctions", "Permutation (APT, APSC), régulation varmétrique, délestage et relestage, surveillance des communs du poste et des unités, gestion des modes d’exploitation."],
["Permutation : le principe", "Perte d’une alimentation : contrôle que le défaut n’est pas sur la rame, ouverture de l’arrivée perdue, fermeture du secours, délestage si la puissance manque."],
["Régulation varmétrique : le principe", "Enclenche et déclenche les gradins de condensateurs selon la puissance réactive mesurée, avec seuils, temporisations et temps de décharge."],
["Délestage et relestage : le principe", "Ouvre des départs par ordre de priorité (fréquence basse ou ordre), puis les referme progressivement."],
["Essais", `1. Relever les conditions de mise en service et de blocage.
2. Simuler chaque condition : l’automate doit agir, puis refuser d’agir quand il est bloqué.
3. Chronométrer la séquence.
4. Vérifier alarmes, BAS et téléconduite.
5. Restituer les états d’origine.`]],
"Un automate se teste autant sur ses refus que sur ses actions.", "Que gère la TGC ?", "Les informations et fonctions communes à tout le poste.")
];
if (typeof module !== 'undefined') module.exports = fiches; else root.FICHES = fiches;
})(this);
