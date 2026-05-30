export const DIRECTOR_CLASS_FLOW = [
  'PS-1',
  'PS-2',
  'PS-3',
  'MS-1',
  'MS-2',
  'MS-3',
  'GS-1',
  'GS-FINALE',
]

export const DIRECTOR_CLASS_LABELS = {
  'PS-1': 'Petite Section - Niveau 1',
  'PS-2': 'Petite Section - Niveau 2',
  'PS-3': 'Petite Section - Niveau 3',
  'MS-1': 'Moyenne Section - Niveau 1',
  'MS-2': 'Moyenne Section - Niveau 2',
  'MS-3': 'Moyenne Section - Niveau 3',
  'GS-1': 'Grande Section - Niveau 1',
  'GS-FINALE': 'Grande Section Finale',
}

export const GS_FINAL_SPECIALIZATION_CONFIG = {
  'Chocolat': {
    color: '#6B3A2A',
    bg: '#FDF4F0',
    emoji: '🍫',
    label: 'Formation Chocolat',
  },
  'Faux bijoux': {
    color: '#534AB7',
    bg: '#EEEDFE',
    emoji: '💎',
    label: 'Formation Faux bijoux',
  },
  'Pâtisserie': {
    color: '#BA7517',
    bg: '#FAEEDA',
    emoji: '🥐',
    label: 'Formation Pâtisserie',
  },
}

export const DIRECTOR_CRITERIA = [
  { id: 'age', title: 'Âge entre 5 et 10 ans', hint: "Vérifier que l'âge du candidat se situe dans la tranche attendue." },
  { id: 'trisomy', title: 'Trisomique 21 à déficience mentale légère', hint: "Évaluer si le profil correspond au cadre d'admission." },
  { id: 'behavior', title: 'Comportement stable', hint: "L'enfant ne doit pas être hyperactif." },
  { id: 'nonAggressive', title: 'Non agressif', hint: 'Observer les réactions envers les adultes et les autres enfants.' },
  { id: 'alert', title: 'Éveillé', hint: "Mesurer l'attention et la capacité à interagir." },
  { id: 'hygiene', title: 'Hygiène générale', hint: "Prendre en compte l'hygiène générale et les habitudes quotidiennes." },
  { id: 'autonomy', title: "Minimum d'autonomie", hint: 'Vérifier les gestes simples de la vie quotidienne.' },
]

export function getClassLabel(classKey) {
  return DIRECTOR_CLASS_LABELS[classKey] || classKey
}

export function getNextClassKey(classKey) {
  const currentIndex = DIRECTOR_CLASS_FLOW.indexOf(classKey)
  if (currentIndex === -1 || currentIndex === DIRECTOR_CLASS_FLOW.length - 1) {
    return null
  }
  return DIRECTOR_CLASS_FLOW[currentIndex + 1]
}

export function createEmptyDirectorWorkspace() {
  return {
    initialized: false,
    rosterByClass: {},
    promotionPools: {},
    assignedByClass: {},
    refusedByClass: {},
    applications: [],
  }
}
