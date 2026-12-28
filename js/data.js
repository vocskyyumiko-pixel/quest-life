'use strict';
/* =========================================================
   DONNÉES STATIQUES DU JEU
   ========================================================= */

const STATS = {
  force:      { n: 'Force',      c: '#e0524f', icon: 'dumbbell', t: ['Frêle', 'Costaud', 'Athlète', 'Colosse', 'Titan'] },
  endurance:  { n: 'Endurance',  c: '#41a6f6', icon: 'shoe',     t: ['Essoufflé', 'Coureur', 'Marathonien', 'Infatigable', 'Légende'] },
  foi:        { n: 'Foi',        c: '#ffcd75', icon: 'moon',     t: ['Éveil', 'Constant', 'Serein', 'Illuminé', 'Rayonnant'] },
  discipline: { n: 'Discipline', c: '#b48cf6', icon: 'clock',    t: ['Brouillon', 'Rigoureux', 'Ponctuel', 'Inflexible', 'Maître'] },
  savoir:     { n: 'Savoir',     c: '#5fd68a', icon: 'book',     t: ['Curieux', 'Lecteur', 'Érudit', 'Sage', 'Oracle'] }
};

const ICON_NAMES = ['dumbbell', 'shoe', 'book', 'clock', 'moon', 'flame', 'star', 'water', 'sun', 'leaf', 'heart', 'shield', 'sword'];

/* ---------- Paliers de niveau : armure, décor, titres ---------- */
const TIERS = [
  { lvl: 1,  name: 'Rang E' },
  { lvl: 4,  name: 'Rang D' },
  { lvl: 8,  name: 'Rang C' },
  { lvl: 14, name: 'Rang B' },
  { lvl: 22, name: 'Rang A' },
  { lvl: 35, name: 'Rang S' }
];
const tierOf = L => TIERS.reduce((a, t, i) => (L >= t.lvl ? i : a), 0);

const TITLES = [[1, 'Novice'], [3, 'Apprenti'], [6, 'Initié'], [10, 'Guerrier'], [15, 'Vétéran'], [20, 'Champion'], [30, 'Maître'], [40, 'Légende'], [50, 'Mythique']];
const titleOf = L => TITLES.filter(t => L >= t[0]).pop()[1];

const SCENES = [
  { lvl: 1,  name: 'Quartier des éveillés' },
  { lvl: 5,  name: 'Forêt voilée' },
  { lvl: 10, name: 'Pics de givre' },
  { lvl: 20, name: 'Citadelle' },
  { lvl: 35, name: 'Royaume céleste' }
];
const sceneOf = L => SCENES.reduce((a, t, i) => (L >= t.lvl ? i : a), 0);

/* XP pour passer du niveau L au niveau L+1 : facile au début, de plus en plus dur */
const xpToNext = L => Math.round(60 + 40 * Math.pow(L - 1, 1.3));

/* ---------- Missions quotidiennes par défaut ---------- */
const DEFAULT_MISSIONS = [
  { id: 'footing',  icon: 'shoe',     name: 'Footing : {n} min',            stat: 'endurance',  xp: 25, base: 15,  step: 5,   every: 5, max: 60 },
  { id: 'lecture',  icon: 'book',     name: 'Lecture : {n} page(s)',       stat: 'savoir',     xp: 25, base: 5,   step: 5,   every: 8, max: 30 },
  { id: 'salle',    icon: 'dumbbell', name: 'Salle de sport ({n} min)',     stat: 'force',      xp: 30, base: 30,  step: 5,   every: 4, max: 90 },
  { id: 'horaires', icon: 'clock',    name: 'Respecter mes horaires',       stat: 'discipline', xp: 20 }
];

/* ---------- Compétences (déblocage par niveau, effets réels) ---------- */
const SKILLS = [
  { lvl: 2,  icon: 'sun',    name: 'Premier Souffle',     desc: '+5 % d\'XP sur toutes les missions',                       xpPct: 5 },
  { lvl: 3,  icon: 'coin',   name: 'Œil du Marchand',     desc: '+10 % d\'or gagné',                                         goldPct: 10 },
  { lvl: 4,  icon: 'shield', name: 'Bouclier de Série',   desc: 'Sauve ta série si tu rates un jour (1 fois par semaine)',   shield: true },
  { lvl: 6,  icon: 'star',   name: 'Chance du Héros',     desc: '+7 % de chance de coup critique (XP ×2)',                   crit: 7 },
  { lvl: 8,  icon: 'flame',  name: 'Combo Parfait',       desc: 'Journée 100 % : +15 XP et +10 or bonus',                    combo: { xp: 15, gold: 10 } },
  { lvl: 10, icon: 'sword',  name: 'Second Souffle',      desc: '+10 % d\'XP supplémentaires',                               xpPct: 10 },
  { lvl: 12, icon: 'heart',  name: 'Régénération',        desc: '+3 PV récupérés à chaque journée validée',                  regen: 3 },
  { lvl: 14, icon: 'scroll', name: 'Dé Pipé',             desc: '+1 relance du choix de défi hebdomadaire',                  reroll: 1 },
  { lvl: 17, icon: 'leaf',   name: 'Indulgence',          desc: 'Seuil de la semaine abaissé de 5 points',                   weekRelief: 5 },
  { lvl: 20, icon: 'clock',  name: 'Maître du Temps',     desc: '+15 % d\'XP supplémentaires',                               xpPct: 15 },
  { lvl: 25, icon: 'shield', name: 'Peau de Dragon',      desc: 'Les dégâts de PV sont réduits de 30 %',                     dmgReduce: 30 },
  { lvl: 30, icon: 'trophy', name: 'Légende Vivante',     desc: '+20 % d\'XP et +20 % d\'or',                                xpPct: 20, goldPct: 20 }
];

/* ---------- Raretés (tenues : voir skins.js) ---------- */
const RARITY = [{ n: 'Commun', c: '#9aa6bd' }, { n: 'Rare', c: '#4db8ff' }, { n: 'Épique', c: '#b06bff' }, { n: 'Légendaire', c: '#ffc845' }, { n: 'Mythique', c: '#ff4f8b' }];
const MAX_RANK = 3;
const ALLOC_EFFECTS = {
  force: '+2 PV max par point', endurance: '−1 % de dégâts par point (max 40 %)', foi: '+1 PV par jour validé tous les 5 points',
  discipline: '+0,5 % d\'XP par point', savoir: '+1 % d\'or par point'
};

/* ---------- Boutique ---------- */
const SHOP = [
  { id: 'aura_white', type: 'aura', name: 'Aura lumineuse', price: 600, color: '#ffffff', lvl: 1 },
  { id: 'aura_fire', type: 'aura', name: 'Aura de feu', price: 1200, color: '#ff8c1a', lvl: 5 },
  { id: 'aura_ice', type: 'aura', name: 'Aura glacée', price: 1200, color: '#7fe3ff', lvl: 5 },
  { id: 'aura_void', type: 'aura', name: 'Aura du vide', price: 3000, color: '#b06cff', lvl: 12 },
  { id: 'aura_blood', type: 'aura', name: 'Aura écarlate', price: 5000, color: '#ff2a4a', lvl: 18 },
  { id: 'aura_gold', type: 'aura', name: 'Aura impériale', price: 9000, color: '#ffc845', lvl: 25 },
  { id: 'aura_jade', type: 'aura', name: 'Aura du dragon', price: 15000, color: '#3dffb0', lvl: 35 },
  { id: 'aura_rose', type: 'aura', name: 'Aura mythique', price: 30000, color: '#ff4fd8', lvl: 50 },
  { id: 'potion',      type: 'item', name: 'Potion de soin (+25 PV)', price: 40, repeat: true },
  { id: 'freeze',      type: 'item', name: 'Gel de série (sauve 1 jour raté)', price: 120, repeat: true }
];

/* ---------- Apparence du personnage ---------- */
const SKINS   = ['#f6d3b3', '#e8b98f', '#c98d63', '#9b6a45', '#6b4429'];
const HAIRS   = ['#2b2118', '#6b3f1d', '#c8a24b', '#c0392b', '#444b5e', '#8b5cf6'];
const OUTFITS = ['#3e7bfa', '#43c46b', '#e63950', '#8b5cf6', '#f4802c', '#2fb8a8'];

/* ---------- Défis hebdomadaires ----------
   [texte, stat, difficulté (1-3), nombre de validations] */
const CHALLENGES = [
  // FORCE
  ['Faire 3 séances de salle cette semaine', 'force', 1, 3],
  ['Faire 4 séances de salle cette semaine', 'force', 2, 4],
  ['Faire 5 séances de salle cette semaine', 'force', 3, 5],
  ['Faire 100 pompes en une seule journée (en séries)', 'force', 2, 1],
  ['Tenir 2 minutes de gainage d\'affilée', 'force', 2, 1],
  ['Faire 50 tractions au total dans la semaine', 'force', 3, 1],
  ['Faire 30 squats par jour pendant 5 jours', 'force', 1, 5],
  ['Battre ton record sur un exercice de musculation', 'force', 2, 1],
  ['Faire 200 abdos au total dans la semaine', 'force', 1, 1],
  ['Faire 150 pompes en une seule journée', 'force', 3, 1],
  ['Étirements de 10 minutes après chaque séance (3 fois)', 'force', 1, 3],
  ['Faire une séance complète « jambes » sans sauter d\'exercice', 'force', 2, 1],
  // ENDURANCE
  ['Courir 3 fois cette semaine', 'endurance', 1, 3],
  ['Courir 4 fois cette semaine', 'endurance', 2, 4],
  ['Courir 5 fois cette semaine', 'endurance', 3, 5],
  ['Marcher 10 000 pas par jour pendant 4 jours', 'endurance', 1, 4],
  ['Courir 5 km sans t\'arrêter', 'endurance', 2, 1],
  ['Courir 8 km sans t\'arrêter', 'endurance', 3, 1],
  ['Courir 10 km sans t\'arrêter', 'endurance', 3, 1],
  ['Faire 1 heure de marche active en une fois', 'endurance', 1, 1],
  ['Battre ton record de distance sur une sortie', 'endurance', 2, 1],
  ['Faire 20 minutes de corde à sauter (cumulé)', 'endurance', 2, 1],
  ['Faire une sortie vélo de 45 minutes ou plus', 'endurance', 2, 1],
  ['Monter les escaliers à pied plutôt que l\'ascenseur toute la semaine', 'endurance', 1, 1],
  ['Faire 3 séances de HIIT de 15 minutes', 'endurance', 3, 3],
  ['Nager ou faire du vélo 2 fois cette semaine', 'endurance', 2, 2],
  // FOI
  ['Lire 1 page de Coran chaque jour pendant 5 jours', 'foi', 1, 5],
  ['Lire 2 pages de Coran chaque jour pendant 5 jours', 'foi', 2, 5],
  ['Finir 1 juz\' de Coran cette semaine', 'foi', 3, 1],
  ['Faire les 5 prières à l\'heure pendant 3 jours', 'foi', 1, 3],
  ['Faire les 5 prières à l\'heure pendant 5 jours', 'foi', 2, 5],
  ['Faire les 5 prières à l\'heure toute la semaine', 'foi', 3, 7],
  ['Apprendre une nouvelle sourate courte ou 5 versets', 'foi', 2, 1],
  ['Réviser une sourate déjà apprise chaque jour (4 jours)', 'foi', 1, 4],
  ['Faire des invocations (dhikr) après chaque prière pendant 3 jours', 'foi', 1, 3],
  ['Prier une prière de groupe à la mosquée', 'foi', 1, 1],
  ['Prier 3 prières de groupe à la mosquée', 'foi', 2, 3],
  ['Lire le tafsir d\'une sourate', 'foi', 2, 1],
  ['Jeûner un jour surérogatoire (lundi ou jeudi)', 'foi', 2, 1],
  ['Faire une aumône ou un don à quelqu\'un dans le besoin', 'foi', 1, 1],
  ['Lire un chapitre sur la vie du Prophète (sîra)', 'foi', 2, 1],
  ['Se lever pour la prière de l\'aube sans snooze pendant 5 jours', 'foi', 3, 5],
  // DISCIPLINE
  ['Se coucher avant 23h pendant 5 jours', 'discipline', 1, 5],
  ['Se coucher avant 22h30 pendant 5 jours', 'discipline', 2, 5],
  ['Se lever à la même heure 7 jours de suite', 'discipline', 2, 7],
  ['Se lever 1 heure plus tôt que d\'habitude pendant 4 jours', 'discipline', 3, 4],
  ['Une journée entière sans réseaux sociaux', 'discipline', 1, 1],
  ['Trois journées entières sans réseaux sociaux', 'discipline', 3, 3],
  ['Pas de téléphone la première heure après le réveil (5 jours)', 'discipline', 2, 5],
  ['Faire son lit chaque matin pendant la semaine', 'discipline', 1, 7],
  ['Planifier sa journée la veille au soir pendant 5 jours', 'discipline', 2, 5],
  ['Ranger et nettoyer ta chambre à fond', 'discipline', 1, 1],
  ['Faire le grand ménage d\'une pièce entière', 'discipline', 2, 1],
  ['Une douche froide de 30 secondes pendant 5 jours', 'discipline', 3, 5],
  ['Vider ta boîte mail à zéro', 'discipline', 2, 1],
  ['Trier et ranger tes fichiers / ton bureau d\'ordinateur', 'discipline', 1, 1],
  ['Faire la liste de tes objectifs du mois et la relire chaque jour', 'discipline', 2, 3],
  ['Zéro retard à tout ce que tu as prévu cette semaine', 'discipline', 3, 1],
  ['Ne pas appuyer sur « répéter l\'alarme » pendant 7 jours', 'discipline', 2, 7],
  ['Faire une chose que tu repousses depuis longtemps', 'discipline', 2, 1],
  // SAVOIR
  ['Lire 20 pages d\'un livre par jour pendant 4 jours', 'savoir', 1, 4],
  ['Lire 30 pages d\'un livre par jour pendant 5 jours', 'savoir', 2, 5],
  ['Terminer un livre cette semaine', 'savoir', 3, 1],
  ['Terminer un chapitre de livre', 'savoir', 1, 1],
  ['Apprendre 10 mots dans une langue étrangère', 'savoir', 1, 1],
  ['Apprendre 30 mots dans une langue étrangère', 'savoir', 2, 1],
  ['Faire 15 minutes de langue étrangère par jour (5 jours)', 'savoir', 2, 5],
  ['Regarder un documentaire et noter 5 choses apprises', 'savoir', 1, 1],
  ['Écouter un podcast éducatif de 30 minutes ou plus', 'savoir', 1, 1],
  ['Suivre une leçon d\'un cours en ligne', 'savoir', 1, 1],
  ['Finir un module entier d\'un cours en ligne', 'savoir', 3, 1],
  ['Écrire un résumé d\'une page de ce que tu as appris', 'savoir', 2, 1],
  ['Apprendre une nouvelle compétence pratique (tuto à l\'appui)', 'savoir', 2, 1],
  ['Écrire dans un journal chaque soir pendant 5 jours', 'savoir', 2, 5],
  ['Résoudre 5 problèmes de logique ou d\'échecs', 'savoir', 1, 1],
  ['Lire un article de fond par jour pendant 4 jours', 'savoir', 1, 4],
  ['Expliquer un sujet appris à quelqu\'un d\'autre', 'savoir', 2, 1],
  ['Apprendre par cœur un texte, poème ou discours court', 'savoir', 3, 1],
  // SOCIAL (rattaché à Discipline)
  ['Appeler un proche que tu n\'as pas vu depuis longtemps', 'discipline', 1, 1],
  ['Appeler tes parents au moins 3 fois cette semaine', 'discipline', 1, 3],
  ['Envoyer un message de remerciement sincère à quelqu\'un', 'discipline', 1, 1],
  ['Rendre un service sans qu\'on te le demande', 'discipline', 1, 1],
  ['Inviter quelqu\'un à manger ou boire un thé', 'discipline', 2, 1],
  ['Faire un compliment sincère à 3 personnes différentes', 'discipline', 1, 3],
  ['Parler à quelqu\'un que tu ne connais pas encore', 'discipline', 2, 1],
  ['Reprendre contact avec un ancien ami', 'discipline', 2, 1],
  ['Aider un membre de la famille dans une grosse tâche', 'discipline', 2, 1],
  ['Passer une soirée complète sans écran avec ta famille', 'discipline', 2, 1],
  ['Faire une bonne action visible pour ta communauté', 'discipline', 3, 1],
  ['Écrire une lettre ou un long message à quelqu\'un qui compte', 'discipline', 3, 1],
  // SANTÉ (rattaché à Endurance / Force)
  ['Boire 2 litres d\'eau par jour pendant 5 jours', 'endurance', 1, 5],
  ['Boire 2,5 litres d\'eau par jour pendant 7 jours', 'endurance', 2, 7],
  ['Cuisiner 3 repas sains toi-même', 'force', 1, 3],
  ['Zéro sucre ajouté pendant 3 jours', 'force', 2, 3],
  ['Zéro sucre ajouté pendant 7 jours', 'force', 3, 7],
  ['Zéro fast-food ni boisson sucrée toute la semaine', 'force', 2, 1],
  ['Manger 5 fruits et légumes par jour pendant 4 jours', 'force', 1, 4],
  ['Dormir 7 h ou plus pendant 5 nuits', 'endurance', 1, 5],
  ['Dormir 8 h pendant 7 nuits', 'endurance', 3, 7],
  ['Faire 10 minutes d\'étirements chaque matin (5 jours)', 'endurance', 2, 5],
  ['Prendre l\'air dehors 30 minutes par jour pendant 5 jours', 'endurance', 1, 5],
  ['Passer moins de 2 h d\'écran de loisir par jour (5 jours)', 'discipline', 3, 5],
  // CRÉATION / FINANCE / VIE PRATIQUE
  ['Noter toutes tes dépenses de la semaine', 'discipline', 1, 1],
  ['Faire le budget du mois prochain', 'discipline', 2, 1],
  ['Ne faire aucun achat impulsif de la semaine', 'discipline', 2, 1],
  ['Mettre de l\'argent de côté (même une petite somme)', 'discipline', 1, 1],
  ['Vendre ou donner 5 objets que tu n\'utilises plus', 'discipline', 2, 1],
  ['Cuisiner une recette que tu n\'as jamais essayée', 'savoir', 1, 1],
  ['Dessiner, écrire ou composer quelque chose de nouveau', 'savoir', 1, 1],
  ['Avancer sur un projet personnel pendant 1 heure, 3 fois', 'savoir', 2, 3],
  ['Mettre à jour ton CV ou ton profil professionnel', 'savoir', 2, 1],
  ['Postuler ou prendre contact pour une opportunité', 'discipline', 3, 1],
  ['Réparer ou organiser quelque chose qui traîne à la maison', 'discipline', 1, 1],
  ['Lancer une première version d\'un projet que tu repoussais', 'savoir', 3, 1],
  ['Photographier 3 belles choses autour de toi chaque jour (4 jours)', 'savoir', 1, 4],
  ['Faire un défi « 0 plainte » pendant une journée entière', 'discipline', 2, 1],
  ['Méditer ou respirer calmement 10 minutes par jour (5 jours)', 'foi', 2, 5],
  ['Faire un point honnête sur ta semaine par écrit', 'discipline', 1, 1],
  ['Définir 3 objectifs pour le mois et un premier pas pour chacun', 'discipline', 2, 1],
  ['Nettoyer ton espace de travail chaque soir (5 jours)', 'discipline', 2, 5],
  // COMPLÉMENTS
  ['Faire 50 pompes par jour pendant 5 jours', 'force', 2, 5],
  ['Faire 20 fentes par jambe 3 fois', 'force', 1, 3],
  ['Tenir la chaise 2 minutes', 'force', 2, 1],
  ['Faire 30 dips au total', 'force', 2, 1],
  ['Apprendre un nouvel exercice avec la bonne technique', 'force', 1, 1],
  ['Faire 30 minutes de vélo 3 fois', 'endurance', 2, 3],
  ['Faire 15 000 pas en une journée', 'endurance', 2, 1],
  ['Faire 10 sprints courts en une séance', 'endurance', 3, 1],
  ['Aller à pied faire une course au lieu de prendre un véhicule', 'endurance', 1, 3],
  ['Faire une randonnée d’au moins 2 heures', 'endurance', 2, 1],
  ['Lire sourate Al-Kahf le vendredi', 'foi', 1, 1],
  ['Prier 2 unités surérogatoires chaque jour (5 jours)', 'foi', 2, 5],
  ['Prier le witr toute la semaine', 'foi', 2, 7],
  ['Apprendre le sens d’une sourate que tu récites', 'foi', 1, 1],
  ['Visiter un malade ou prendre de ses nouvelles', 'foi', 1, 1],
  ['Arriver 10 minutes en avance à 3 rendez-vous', 'discipline', 2, 3],
  ['Couper les notifications inutiles', 'discipline', 1, 1],
  ['Aucun écran 1 heure avant de dormir (5 jours)', 'discipline', 2, 5],
  ['Préparer ses affaires la veille (5 jours)', 'discipline', 1, 5],
  ['Faire la tâche la plus dure en premier (4 jours)', 'discipline', 2, 4],
  ['Lire 100 pages au total', 'savoir', 2, 1],
  ['Apprendre à saisir au clavier 15 minutes (3 fois)', 'savoir', 1, 3],
  ['Noter une idée de projet chaque jour (5 jours)', 'savoir', 1, 5],
  ['Regarder une conférence et en tirer une action', 'savoir', 1, 1],
  ['Créer des fiches de révision sur un sujet', 'savoir', 2, 1],
  ['Cuisiner pour ta famille', 'discipline', 2, 1],
  ['Manger sans écran pendant 4 jours', 'force', 1, 4],
  ['Un petit-déjeuner riche en protéines 5 jours', 'force', 1, 5],
  ['Zéro soda pendant 7 jours', 'force', 2, 7],
  ['Marcher 20 minutes après un repas (4 jours)', 'endurance', 1, 4],
  // INSPIRÉS DES CHALLENGES EN LIGNE (75 Soft, défis 30 jours)
  ['Boire un grand verre d’eau dès le réveil (7 jours)', 'endurance', 1, 7],
  ['Méditer 5 minutes par jour toute la semaine', 'foi', 1, 7],
  ['Écrire 3 gratitudes chaque soir (5 jours)', 'foi', 1, 5],
  ['Lire 10 pages chaque jour toute la semaine', 'savoir', 2, 7],
  ['Écouter 10 minutes d’audio de développement personnel (5 jours)', 'savoir', 1, 5],
  ['Au moins 45 minutes de mouvement par jour (5 jours)', 'endurance', 2, 5],
  ['Deux séances d’activité dont une dehors le même jour (3 jours)', 'force', 3, 3],
  ['Finir ta douche à l’eau froide toute la semaine', 'discipline', 3, 7],
  ['Se lever à 5 h pendant 3 jours (en se couchant tôt)', 'discipline', 3, 3],
  ['Désencombrer 10 objets en une semaine', 'discipline', 2, 1],
  ['Trier une étagère ou un tiroir par jour (4 jours)', 'discipline', 1, 4],
  ['Supprimer les applications qui te font perdre du temps (7 jours)', 'discipline', 3, 7],
  ['Bloc de 90 minutes de concentration sans téléphone (3 fois)', 'savoir', 2, 3],
  ['Faire 5 sessions Pomodoro en une journée', 'savoir', 2, 1],
  ['Apprendre une nouvelle mobilité ou posture et la tenir 30 secondes', 'force', 1, 1],
  ['Faire le bilan de la semaine dimanche soir et ajuster la suivante', 'discipline', 1, 1],
  ['Sortir de ta zone de confort : faire une chose qui t’intimide', 'discipline', 3, 1],
  ['Essayer un sport ou une activité que tu n’as jamais faite', 'endurance', 2, 1],
  ['Aucun écran pendant les repas toute la semaine', 'discipline', 2, 7],
  ['Donner 30 minutes de ton temps pour aider quelqu’un', 'foi', 2, 1],
];
const CH_REWARD = { 1: { xp: 80, gold: 25 }, 2: { xp: 130, gold: 40 }, 3: { xp: 200, gold: 70 } };
const CH_LABEL  = { 1: 'Facile', 2: 'Moyen', 3: 'Difficile' };

/* ---------- Succès ---------- */
const ACHIEVEMENTS = [
  { id: 'first',    icon: 'check',  name: 'Premier pas',        desc: 'Valider ta première mission',          ok: s => s.totals.missions >= 1 },
  { id: 'm50',      icon: 'check',  name: 'Régulier',           desc: 'Valider 50 missions',                  ok: s => s.totals.missions >= 50 },
  { id: 'm250',     icon: 'sword',  name: 'Aventurier',         desc: 'Valider 250 missions',                 ok: s => s.totals.missions >= 250 },
  { id: 'm1000',    icon: 'trophy', name: 'Machine de guerre',  desc: 'Valider 1000 missions',                ok: s => s.totals.missions >= 1000 },
  { id: 'perf1',    icon: 'star',   name: 'Journée parfaite',   desc: 'Finir 100 % des missions d\'un jour',  ok: s => s.totals.perfect >= 1 },
  { id: 'perf10',   icon: 'star',   name: 'Perfectionniste',    desc: '10 journées parfaites',                ok: s => s.totals.perfect >= 10 },
  { id: 'perf30',   icon: 'star',   name: 'Intouchable',        desc: '30 journées parfaites',                ok: s => s.totals.perfect >= 30 },
  { id: 'st3',      icon: 'flame',  name: 'Étincelle',          desc: 'Série de 3 jours',                     ok: s => s.best >= 3 },
  { id: 'st7',      icon: 'flame',  name: 'Semaine de feu',     desc: 'Série de 7 jours',                     ok: s => s.best >= 7 },
  { id: 'st14',     icon: 'flame',  name: 'Brasier',            desc: 'Série de 14 jours',                    ok: s => s.best >= 14 },
  { id: 'st30',     icon: 'flame',  name: 'Inextinguible',      desc: 'Série de 30 jours',                    ok: s => s.best >= 30 },
  { id: 'l5',       icon: 'shield', name: 'Niveau 5',           desc: 'Atteindre le niveau 5',                ok: s => s.level >= 5 },
  { id: 'l10',      icon: 'shield', name: 'Niveau 10',          desc: 'Atteindre le niveau 10',               ok: s => s.level >= 10 },
  { id: 'l20',      icon: 'shield', name: 'Niveau 20',          desc: 'Atteindre le niveau 20',               ok: s => s.level >= 20 },
  { id: 'l35',      icon: 'trophy', name: 'Niveau 35',          desc: 'Atteindre le niveau 35',               ok: s => s.level >= 35 },
  { id: 'ch1',      icon: 'scroll', name: 'Chasseur de défis',  desc: 'Réussir un défi hebdomadaire',         ok: s => s.totals.challenges >= 1 },
  { id: 'ch10',     icon: 'scroll', name: 'Maître des défis',   desc: 'Réussir 10 défis hebdomadaires',       ok: s => s.totals.challenges >= 10 },
  { id: 'crit10',   icon: 'star',   name: 'Coup de chance',     desc: '10 coups critiques',                   ok: s => s.totals.crits >= 10 },
  { id: 'gold500',  icon: 'coin',   name: 'Trésorier',          desc: 'Gagner 500 or au total',               ok: s => s.totals.goldEarned >= 500 },
  { id: 'gold2000', icon: 'coin',   name: 'Dragon d\'or',       desc: 'Gagner 2000 or au total',              ok: s => s.totals.goldEarned >= 2000 },
  { id: 'shop1',    icon: 'potion', name: 'Premier achat',      desc: 'Acheter un objet en boutique',         ok: s => s.inventory.owned.length >= 1 },
  { id: 'phoenix',  icon: 'heart',  name: 'Phénix',             desc: 'Tomber KO… et se relever',             ok: s => s.totals.ko >= 1 },
  { id: 'wk3',      icon: 'book',   name: 'Trois bonnes semaines', desc: '3 semaines validées au-dessus du seuil', ok: s => s.totals.goodWeeks >= 3 }
];
