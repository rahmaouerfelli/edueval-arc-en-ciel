export const INDIVIDUAL_SUBMISSION_STEPS = [
  {
    id: 'analysis',
    label: 'Analyse en cours...',
    description: 'Vérification des critères et consolidation des scores.',
    progress: 28,
    delayMs: 0,
  },
  {
    id: 'report',
    label: 'Génération du rapport...',
    description: 'Rédaction de la synthèse pédagogique personnalisée.',
    progress: 64,
    delayMs: 900,
  },
  {
    id: 'radar',
    label: 'Tracé du radar...',
    description: 'Préparation de la lecture graphique et du rendu final.',
    progress: 88,
    delayMs: 1800,
  },
]

export const ORIENTATION_SUBMISSION_STEPS = [
  {
    id: 'analysis',
    label: 'Analyse en cours...',
    description: 'Lecture des critères d’orientation et consolidation des notes.',
    progress: 28,
    delayMs: 0,
  },
  {
    id: 'comparison',
    label: 'Comparaison des filières...',
    description: 'Évaluation simultanée des scores de spécialisation.',
    progress: 62,
    delayMs: 900,
  },
  {
    id: 'recommendation',
    label: 'Rédaction de la recommandation...',
    description: 'Formulation de la filière la plus adaptée au profil.',
    progress: 88,
    delayMs: 1800,
  },
]

export const CLASS_SUBMISSION_STEPS = [
  {
    id: 'analysis',
    label: 'Analyse en cours...',
    description: 'Agrégation des scores de tous les élèves de la classe.',
    progress: 26,
    delayMs: 0,
  },
  {
    id: 'summary',
    label: 'Génération du rapport...',
    description: 'Construction des synthèses éducatrice et directrice.',
    progress: 60,
    delayMs: 1100,
  },
  {
    id: 'ranking',
    label: 'Préparation des résultats...',
    description: 'Classement final et mise en forme du tableau de bord.',
    progress: 88,
    delayMs: 2200,
  },
]
