import { findExerciseGuidance } from '../session-guide/exerciseGuidance'
import { exerciseFor } from './catalog'

/** Paths in a 100 by 220 box. Only the right half is drawn; the left is its mirror image. */
type Shapes = Record<string, string[]>

export const bodyShape = [
  // head and neck
  'M50 4C58 4 62 10 61.5 18C61 25 57 30.5 50 30.5Z',
  'M50 26H56.5V35C56.5 38 60 39.5 64 41H50Z',
  // torso
  'M50 38C58 39.5 67 40.5 71.5 45C74 49 72.5 58 71 66C69 77 66.5 84 66.5 92C67 99 70 104 70 112H50Z',
  // arm and hand
  'M69 43C77 43.5 81.5 49 82 58C82.5 67 86 74 88 84C89.5 92 91 99 92 105C94.5 109 95 115 92.5 118.5C90 120.5 87 118 86 113C85.5 110 86 108 85.5 106C82 98 79 91 77.5 83C75.5 75 71 67 69.5 58Z',
  // leg and foot
  'M50.8 108H70.5C73 120 72.5 134 69.5 146C68.5 152 69.5 157 70 163C70.5 175 67 187 65.5 199C65.5 204 69 207 71 210.5C71.5 213.5 68 214 64 214C59.5 214 57 212.5 57 209C57 203 57.5 197 56.5 189C55 178 54.5 168 55.5 158C56 150 54 142 52.5 132C51.5 124 51 116 50.8 108Z',
]

export const front: Shapes = {
  'Upper chest': ['M51.2 45C57 43.5 63.5 43.5 67.5 46.5C66 49 63 51.5 58 52.5C55 53 53 53 51.2 52.5Z'],
  Chest: ['M51.2 54C57 55 63 53 68 48.5C69.5 54 69 60 65 63.5C60.5 66.5 54.5 66 51.2 63.5Z'],
  'Front delts': ['M69.5 45.5C72.5 45 75 46 76 48C75 53.5 73.5 58 71 61C69.5 56 69 50 69.5 45.5Z'],
  'Side delts': ['M77.2 48.5C80.5 51.5 81.5 57 81 63.5C78.5 64.5 75.5 63.5 72.8 61.5C75.5 57.5 76.8 53 77.2 48.5Z'],
  Biceps: [
    'M72.5 63.5C75.5 65.5 79 66 81.5 65.2C83.5 71 85 76 85 81C82.5 82.5 79.5 81.5 78.2 79C76 74 73.5 69 72.5 63.5Z',
  ],
  Forearms: [
    'M79 83C81.5 84.5 84 84.5 86.5 83C88.5 90 90 97 90.8 103.5C89.5 104.8 87.5 104.8 86.2 103.8C83 97 80.5 90 79 83Z',
  ],
  Core: [
    'M51.2 68H58.5Q60 68 60 69.5V74.5Q60 76 58.5 76H51.2Z',
    'M51.2 78H58.5Q60 78 60 79.5V84.5Q60 86 58.5 86H51.2Z',
    'M51.2 88H60C60 96 57 103 51.2 107Z',
  ],
  Obliques: ['M62 67.5C65 66.5 67.5 64.5 69.5 62C69 72 65 82 65 91C65 95 66.5 98.5 67.5 101C65 101 62.5 99 61.8 95Z'],
  Quads: [
    'M62 112C66 111 69 110.5 69.8 112C71.5 123 71 133 68 143C66 145 64 144 63.5 141C64.5 131 64 121 62 112Z',
    'M53 114C56 112.5 59 112 60.5 113C63 122 63 133 61.8 143C59.5 147 57 146 56 142C54.5 132 53 124 53 114Z',
  ],
}

export const back: Shapes = {
  'Upper back': ['M51 37C54 38 55.5 41 60 43C64 44.5 67 45 69 46.5C67 52 62.5 57 58.5 63C56 68 53.5 72 51 77Z'],
  'Rear delts': ['M70.5 45.5C76 45.5 80 50 81 57C77.5 57.5 72.5 55.5 68 51.5C69 49.5 70 47.5 70.5 45.5Z'],
  Lats: ['M66.5 53.5C68.5 55.5 70.5 57 71 59C70 70 66 79 63.5 88C59.5 89 55 87 51.5 82C55 75 60 64 66.5 53.5Z'],
  'Lower back': ['M51.2 85C54.5 88.5 59 91 62.8 91C63.5 93.5 64.8 96 66 98C61.5 95.6 56 94.6 51.2 96.6Z'],
  Triceps: ['M72.5 58C75.5 59.5 78.5 60 81 59.5C82 67 84.5 74 85.5 81C83 82.8 80 82 78.5 79C76 73 73 66 72.5 58Z'],
  Forearms: [
    'M79 84C81.5 85.5 84 85.5 86.7 84C88.5 90 90 97 90.8 103.5C89.5 104.8 87.5 104.8 86.2 103.8C83 97 80.5 91 79 84Z',
  ],
  Glutes: ['M51.2 99C57 96 65 97.5 68.5 104C70.5 110 69.5 116 65 119C60 121.5 54 120.5 51.2 116Z'],
  Hamstrings: [
    'M62.5 122C65.5 121.5 68.5 119.5 70.5 117C71.5 127 70.5 137 68 147C66 149.5 64 148 63.5 145C64 137 63.5 129 62.5 122Z',
    'M52.5 121C55.5 122.5 58.5 123 60.8 122.5C62.3 130 62.5 138 61.8 146C60 150 57.5 149 56.8 145C55 137 53 130 52.5 121Z',
  ],
  Calves: [
    'M57.5 156C60 153.5 66 153.5 68.5 156C70 166 68 176 65 183C62.5 185 60 184 59 181C57 173 56.5 164 57.5 156Z',
  ],
}

/** Names in the exercise guide that cover more than one drawn muscle, or share one. */
const sameAs: Record<string, string[]> = {
  Shoulders: ['Front delts', 'Side delts'],
  'Mid back': ['Upper back'],
}

/** RepDB's names. Several share one muscle here, and not all of them are drawn. */
const anatomical: Record<string, string> = {
  pectoralis_major: 'Chest',
  anterior_deltoid: 'Front delts',
  lateral_deltoid: 'Side delts',
  supraspinatus: 'Side delts',
  posterior_deltoid: 'Rear delts',
  infraspinatus_teres_minor: 'Rear delts',
  trapezius: 'Upper back',
  rhomboids: 'Upper back',
  latissimus_dorsi: 'Lats',
  erector_spinae: 'Lower back',
  quadratus_lumborum: 'Lower back',
  biceps_brachii: 'Biceps',
  brachialis: 'Biceps',
  triceps_brachii: 'Triceps',
  brachioradialis: 'Forearms',
  forearm_flexors: 'Forearms',
  forearm_extensors: 'Forearms',
  forearms: 'Forearms',
  rectus_abdominis: 'Core',
  transverse_abdominis: 'Core',
  obliques: 'Obliques',
  serratus_anterior: 'Serratus',
  hip_flexors: 'Hip flexors',
  gluteus_maximus: 'Glutes',
  gluteus_medius: 'Glutes',
  abductors: 'Glutes',
  adductors: 'Inner thighs',
  quadriceps: 'Quads',
  hamstrings: 'Hamstrings',
  gastrocnemius: 'Calves',
  soleus: 'Calves',
  tibialis_anterior: 'Shins',
}

/** The muscles an exercise works. The guide comes first, because it was written for your own exercises. */
export function musclesOf(name: string): { main: string[]; helpers: string[] } | null {
  const guide = findExerciseGuidance(name)
  const listed = exerciseFor(name)
  // The guide names the main muscle first.
  const [first, ...others] = guide
    ? guide.muscles.map((muscle) => sameAs[muscle] ?? [muscle])
    : listed
      ? [listed.muscles, listed.helpers].map((muscles) => muscles.map((muscle) => anatomical[muscle] ?? muscle))
      : []
  if (!first) return null
  const main = [...new Set(first)]
  return { main, helpers: [...new Set(others.flat())].filter((muscle) => !main.includes(muscle)) }
}

const listed = new Intl.ListFormat('en', { type: 'conjunction' })
/** A sentence start, such as "Lats, biceps and triceps". */
export function muscleText(names: string[]) {
  const text = listed.format(names.map((name) => name.toLowerCase())).replace(', and', ' and')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** The three hardest worked muscles. */
export const mainMuscles = (heat: Record<string, number>) =>
  muscleText(
    Object.keys(heat)
      .sort((a, b) => heat[b]! - heat[a]!)
      .slice(0, 3),
  )

/**
 * How much each muscle did compared with the hardest worked one, from 0 to 1. Each set counts as one for the main
 * muscles, and as a half for the others.
 */
export function muscleHeat(exercises: { exerciseName: string; sets: { warmup: boolean }[] }[]) {
  const sets: Record<string, number> = {}
  const unknown: string[] = []
  for (const { exerciseName, sets: done } of exercises) {
    const muscles = musclesOf(exerciseName)
    if (!muscles) {
      if (!unknown.includes(exerciseName)) unknown.push(exerciseName)
      continue
    }
    const working = done.filter((set) => !set.warmup).length
    for (const muscle of muscles.main) sets[muscle] = (sets[muscle] ?? 0) + working
    for (const muscle of muscles.helpers) sets[muscle] = (sets[muscle] ?? 0) + working / 2
  }
  const most = Math.max(...Object.values(sets), 0)
  const heat = Object.fromEntries(
    Object.entries(sets)
      .filter(([, count]) => count > 0)
      .map(([name, count]) => [name, count / most]),
  )
  return { heat, unknown }
}
