export interface Guidance {
  muscles: string[]
  setup: string[]
  steps: string[]
  avoid: string[]
  image?: string
  endImage?: string
  photoLabel?: string
}

export { normalizeExerciseName as normalizeExercise } from '../../utils/exercises'

// Guidance and embedded photos supplied in the user's reference guide.
// Photos are attributed there to free-exercise-db under the Unlicense.
export const exerciseGuidance: Record<string, Guidance> = {
  'incline dumbbell press': {
    muscles: ['Upper chest', 'Front delts', 'Triceps'],
    setup: [
      'Set the bench to a low incline, about 30 degrees.',
      'Sit with the dumbbells on your thighs, kick them up, then pull your shoulder blades back and down. Feet flat on the floor.',
    ],
    steps: [
      'Lower the dumbbells to chest level under control, elbows about 45 to 60 degrees from your body.',
      'Press up and slightly inward until your arms are almost straight.',
      'Keep your wrists stacked over your elbows the whole way.',
    ],
    avoid: [
      'Flaring the elbows out to 90 degrees.',
      'Bouncing the weights off the bottom.',
      'Lifting your hips or shoulders off the bench.',
    ],
    photoLabel: 'Incline Dumbbell Press',
    image: '/exercises/incline-dumbbell-press-start.jpg',
    endImage: '/exercises/incline-dumbbell-press-end.jpg',
  },
  'seated cable row': {
    muscles: ['Mid back', 'Lats', 'Rear delts'],
    setup: [
      'Sit with your feet on the platform and knees slightly bent.',
      'Grab the handle and sit tall with your chest up and arms straight.',
    ],
    steps: [
      'Pull the handle to your lower ribs, driving your elbows back.',
      'Squeeze your shoulder blades together briefly.',
      'Return slowly until your arms are straight, letting your shoulders stretch forward without rounding your back.',
    ],
    avoid: [
      'Rocking your torso to move the weight.',
      'Shrugging your shoulders up.',
      'Rounding your lower back at the stretch.',
    ],
    image: '/exercises/seated-cable-row-start.jpg',
    endImage: '/exercises/seated-cable-row-end.jpg',
    photoLabel: 'Seated Cable Rows',
  },
  'neutral grip pulldown': {
    muscles: ['Lats', 'Biceps'],
    setup: [
      'Set the thigh pad snug so your legs are locked in.',
      'Take the neutral (palms facing) handles, sit tall and lean back slightly.',
    ],
    steps: [
      'Start by pulling your shoulder blades down.',
      'Drive your elbows to your sides and bring the handle to your upper chest, then pause.',
      'Let it rise slowly until your arms are fully stretched.',
    ],
    avoid: [
      'Swinging your torso back to yank the weight.',
      'Pulling with your hands instead of your elbows.',
      'Cutting the stretch short at the top.',
    ],
    photoLabel: 'V-Bar Pulldown (neutral grip)',
    image: '/exercises/neutral-grip-pulldown-start.jpg',
    endImage: '/exercises/neutral-grip-pulldown-end.jpg',
  },
  'seated machine shoulder press': {
    muscles: ['Shoulders', 'Triceps'],
    setup: [
      'Adjust the seat so the handles start around shoulder to ear height.',
      'Keep your back flat against the pad and your feet down.',
    ],
    steps: [
      'Press up until your arms are nearly straight, without slamming into lockout.',
      'Lower slowly until the handles are about ear level.',
      'Breathe out as you press.',
    ],
    avoid: [
      'Arching your lower back off the pad.',
      'Shrugging toward your ears.',
      'Letting the weight stack drop fast.',
    ],
    photoLabel: 'Leverage (machine) Shoulder Press',
    image: '/exercises/seated-machine-shoulder-press-start.jpg',
    endImage: '/exercises/seated-machine-shoulder-press-end.jpg',
  },
  'reverse pec deck': {
    muscles: ['Rear delts', 'Upper back'],
    setup: ['Face the pad with your chest against it.', 'Set the seat so the handles are at shoulder height.'],
    steps: [
      'Keep a slight bend in your elbows.',
      'Open your arms wide, leading with the elbows, until they are in line with your back.',
      'Pause, then return slowly.',
    ],
    avoid: ['Using too much weight and swinging.', 'Shrugging your shoulders.', 'Pulling past the line of your torso.'],
    image: '/exercises/reverse-pec-deck-start.jpg',
    endImage: '/exercises/reverse-pec-deck-end.jpg',
    photoLabel: 'Reverse Machine Flyes',
  },
  'lateral raise': {
    muscles: ['Side delts'],
    setup: ['Stand tall with a slight forward lean.', 'Hold the dumbbells at your sides with soft elbows.'],
    steps: [
      'Raise your arms out to the sides, leading with the elbows, until about shoulder height.',
      'Pause briefly at the top.',
      'Lower under control.',
    ],
    avoid: [
      'Swinging with your hips for momentum.',
      'Shrugging as you lift.',
      'Going heavy enough that form breaks down.',
    ],
    image: '/exercises/lateral-raise-start.jpg',
    endImage: '/exercises/lateral-raise-end.jpg',
    photoLabel: 'Side Lateral Raise',
  },
  'rope pressdown': {
    muscles: ['Triceps'],
    setup: [
      'Attach the rope to a high pulley and stand close.',
      'Pin your elbows to your sides with a slight forward lean.',
    ],
    steps: [
      'Push the rope down and split it apart at the bottom.',
      'Fully straighten your arms and squeeze.',
      'Return slowly until your forearms are just past parallel.',
    ],
    avoid: ['Letting the elbows drift forward.', 'Leaning your body weight onto the rope.', 'Short, partial reps.'],
    image: '/exercises/rope-pressdown-start.jpg',
    endImage: '/exercises/rope-pressdown-end.jpg',
    photoLabel: 'Triceps Pushdown, Rope',
  },
  'cable curl': {
    muscles: ['Biceps'],
    setup: ['Face a low pulley with a slightly staggered stance.', 'Keep your elbows at your sides and your chest up.'],
    steps: [
      'Curl the handle toward your shoulders and squeeze at the top.',
      'Lower slowly all the way until your arms are straight.',
      'Keep your upper arms still throughout.',
    ],
    avoid: [
      'Swinging your body to curl the weight.',
      'Letting the elbows drift forward.',
      'Stopping short at the bottom.',
    ],
    image: '/exercises/cable-curl-start.jpg',
    endImage: '/exercises/cable-curl-end.jpg',
    photoLabel: 'Standing Cable Curl',
  },
  'bulgarian split squat': {
    muscles: ['Quads', 'Glutes'],
    setup: [
      'Rest the top of your back foot on a bench behind you.',
      'Stand a long step in front of the bench so your front foot can stay flat.',
    ],
    steps: [
      'Lower straight down until your front thigh is about parallel to the floor.',
      'Keep your torso tall or leaning slightly forward and your front foot planted.',
      'Press through the whole front foot to stand back up.',
    ],
    avoid: [
      'Standing too close to the bench, which pushes the knee far past the toes.',
      'Letting the front knee cave inward.',
      'Pushing off the back foot.',
    ],
  },
  'cable lateral raise': {
    muscles: ['Side delts'],
    setup: [
      'Set the pulley low and stand side-on to it, holding the handle with the far hand.',
      'Stand tall with a soft elbow and a slight lean away from the stack.',
    ],
    steps: [
      'Raise your arm out to the side, leading with the elbow, to about shoulder height.',
      'Pause briefly at the top.',
      'Lower slowly and keep tension on the cable at the bottom.',
    ],
    avoid: ['Swinging your body to start the rep.', 'Shrugging the shoulder up.', 'Raising far above shoulder height.'],
  },
  'wide grip cable row': {
    muscles: ['Upper back', 'Rear delts', 'Lats'],
    setup: [
      'Attach a wide bar, sit with your feet braced and knees slightly bent.',
      'Sit tall with your arms straight and chest up.',
    ],
    steps: [
      'Pull the bar toward your lower chest, with your elbows flared out to the sides.',
      'Squeeze your shoulder blades together briefly.',
      'Return slowly until your arms are straight without rounding your back.',
    ],
    avoid: [
      'Leaning back to heave the weight.',
      'Shrugging toward your ears.',
      'Letting your shoulders round forward at the stretch.',
    ],
  },
  'calf raise': {
    muscles: ['Calves'],
    setup: [
      'Stand with the balls of your feet on a step or the machine platform, heels free.',
      'Hold something steady for balance if needed.',
    ],
    steps: [
      'Lower your heels slowly to a deep stretch.',
      'Press up onto your toes as high as you can.',
      'Pause briefly at the top, then lower under control.',
    ],
    avoid: [
      'Bouncing out of the bottom.',
      'Cutting the range short at the top or bottom.',
      'Letting your ankles roll outward.',
    ],
  },
  'chest supported row': {
    muscles: ['Mid back', 'Lats', 'Rear delts'],
    setup: [
      'Set the pad or incline bench so your chest is fully supported and your arms can hang straight.',
      'Keep your head in line with your spine.',
    ],
    steps: [
      'Pull the handles or dumbbells toward your hips, driving your elbows back.',
      'Squeeze your shoulder blades together briefly.',
      'Lower slowly until your arms are straight.',
    ],
    avoid: ['Lifting your chest off the pad to finish the rep.', 'Shrugging your shoulders.', 'Jerking the weight up.'],
  },
  'face pull': {
    muscles: ['Rear delts', 'Upper back'],
    setup: [
      'Set a rope on a pulley at about face height and step back with your arms straight.',
      'Stand tall with your ribs down and feet planted.',
    ],
    steps: [
      'Pull the rope toward your face, splitting the ends apart beside your ears.',
      'Finish with your elbows high and your shoulder blades squeezed.',
      'Return slowly with control.',
    ],
    avoid: [
      'Leaning back to pull the weight.',
      'Pulling with a heavy load that makes your shoulders shrug.',
      'Letting your elbows drop below your hands.',
    ],
  },
  'flat dumbbell bench press': {
    muscles: ['Chest', 'Front delts', 'Triceps'],
    setup: [
      'Sit with the dumbbells on your thighs and lie back, kicking them up to chest level.',
      'Pull your shoulder blades back and down, with your feet flat on the floor.',
    ],
    steps: [
      'Lower the dumbbells to the sides of your chest under control.',
      'Keep your elbows at roughly 45 to 60 degrees from your body.',
      'Press up until your arms are nearly straight.',
    ],
    avoid: [
      'Flaring your elbows straight out to the sides.',
      'Bouncing the weights off your chest.',
      'Letting your wrists bend back.',
    ],
  },
  'hammer curl': {
    muscles: ['Biceps', 'Forearms'],
    setup: [
      'Stand tall holding the dumbbells at your sides with palms facing each other.',
      'Keep your elbows by your ribs.',
    ],
    steps: [
      'Curl the dumbbells up, keeping your palms facing in.',
      'Squeeze at the top without lifting your elbows forward.',
      'Lower slowly until your arms are straight.',
    ],
    avoid: ['Swinging your torso.', 'Letting your elbows drift forward.', 'Turning the wrists as you lift.'],
  },
  'hip thrust machine': {
    muscles: ['Glutes', 'Hamstrings'],
    setup: [
      'Sit with your upper back against the pad and fasten the belt across your hips.',
      'Place your feet flat, about hip width apart, with your knees roughly over your ankles at the top.',
    ],
    steps: [
      'Drive through your heels to lift your hips until your torso is roughly level.',
      'Squeeze your glutes and tuck your chin slightly at the top.',
      'Lower slowly under control.',
    ],
    avoid: [
      'Arching your lower back to get extra height.',
      'Pushing through your toes.',
      'Letting your knees collapse inward.',
    ],
  },
  'incline chest press machine': {
    muscles: ['Upper chest', 'Front delts', 'Triceps'],
    setup: [
      'Adjust the seat so the handles line up with your upper chest.',
      'Keep your back flat against the pad and your shoulder blades pulled back.',
    ],
    steps: [
      'Press the handles up and forward until your arms are nearly straight.',
      'Pause briefly without locking your elbows hard.',
      'Return slowly until you feel a stretch across your chest.',
    ],
    avoid: [
      'Letting your shoulders roll forward.',
      'Lifting your hips off the seat.',
      'Letting the weight stack crash at the bottom.',
    ],
  },
  'lat pulldown': {
    muscles: ['Lats', 'Biceps'],
    setup: [
      'Set the thigh pad snug so your legs are locked in.',
      'Take the bar slightly wider than shoulder width and sit tall with a slight lean back.',
    ],
    steps: [
      'Pull your shoulder blades down, then drive your elbows toward your sides.',
      'Bring the bar to your upper chest and pause.',
      'Let it rise slowly until your arms are fully stretched.',
    ],
    avoid: [
      'Pulling the bar behind your neck.',
      'Swinging your torso to yank the weight.',
      'Pulling with your hands instead of your elbows.',
    ],
  },
  'leg curl': {
    muscles: ['Hamstrings'],
    setup: [
      'Adjust the pad so it sits just above your heels and your knees line up with the machine pivot.',
      'Hold the handles to keep your hips down.',
    ],
    steps: [
      'Curl your heels toward your glutes in a smooth motion.',
      'Squeeze your hamstrings at the end of the movement.',
      'Lower slowly until your legs are nearly straight.',
    ],
    avoid: [
      'Lifting your hips off the pad.',
      'Using momentum to swing the weight up.',
      'Dropping the weight quickly on the way down.',
    ],
  },
  'seated leg curl': {
    muscles: ['Hamstrings'],
    setup: [
      'Adjust the back pad and lap restraint so your knees line up with the machine pivot.',
      'Place the pad just above your heels and sit tall.',
    ],
    steps: [
      'Curl your heels down and back, squeezing your hamstrings.',
      'Pause briefly at the end of the range.',
      'Return slowly until your legs are almost straight.',
    ],
    avoid: [
      'Lifting your hips or leaning forward to cheat the rep.',
      'Letting the weight stack slam at the top.',
      'Cutting the range short.',
    ],
  },
  'leg extension': {
    muscles: ['Quads'],
    setup: [
      'Adjust the seat so your knees line up with the machine pivot and your back is supported.',
      'Place the pad just above your ankles.',
    ],
    steps: [
      'Extend your legs until they are nearly straight.',
      'Squeeze your quads briefly at the top.',
      'Lower slowly under control.',
    ],
    avoid: [
      'Kicking the weight up with momentum.',
      'Locking your knees hard at the top.',
      'Lifting your hips off the seat.',
    ],
  },
  'leg press': {
    muscles: ['Quads', 'Glutes', 'Hamstrings'],
    setup: [
      'Sit with your back and hips flat against the pad.',
      'Place your feet about shoulder width apart in the middle of the platform.',
    ],
    steps: [
      'Lower the platform until your knees are bent deeply while your lower back stays on the pad.',
      'Press through your whole foot to push the platform away.',
      'Stop just short of locking your knees.',
    ],
    avoid: [
      'Letting your hips curl off the seat at the bottom.',
      'Letting your knees cave inward.',
      'Locking your knees hard at the top.',
    ],
  },
  'machine chest press': {
    muscles: ['Chest', 'Front delts', 'Triceps'],
    setup: [
      'Adjust the seat so the handles line up with your mid chest.',
      'Keep your back flat against the pad and your shoulder blades pulled back.',
    ],
    steps: [
      'Press the handles forward until your arms are nearly straight.',
      'Pause briefly without locking your elbows hard.',
      'Return slowly until you feel a stretch across your chest.',
    ],
    avoid: [
      'Letting your shoulders roll forward.',
      'Bouncing the handles at the bottom.',
      'Lifting your back off the pad.',
    ],
  },
  'pallof press': {
    muscles: ['Core', 'Obliques'],
    setup: [
      'Set a cable at chest height and stand side-on to it with your feet about shoulder width apart.',
      'Hold the handle at your chest with both hands.',
    ],
    steps: [
      'Press the handle straight out in front of you, resisting the pull to rotate.',
      'Hold briefly with your arms straight.',
      'Bring it back to your chest with control.',
    ],
    avoid: [
      'Letting your torso twist toward the cable.',
      'Leaning away to counter the weight.',
      'Holding your breath.',
    ],
  },
  'supported split squat': {
    muscles: ['Quads', 'Glutes'],
    setup: [
      'Hold a stable support (rack or machine) with one hand.',
      'Take a long staggered stance with your back heel lifted and your front foot flat.',
    ],
    steps: [
      'Lower straight down until your front thigh is about parallel to the floor.',
      'Keep your torso upright and your front knee tracking over your toes.',
      'Press through the front foot to stand up.',
    ],
    avoid: [
      'Pulling yourself up with your arms.',
      'Letting your front knee cave inward.',
      'Taking too short a stance.',
    ],
  },
  'triceps pushdown': {
    muscles: ['Triceps'],
    setup: [
      'Attach a bar or rope to a high pulley and stand close with a slight forward lean.',
      'Pin your elbows to your sides.',
    ],
    steps: [
      'Push the attachment down until your arms are fully straight.',
      'Squeeze your triceps briefly at the bottom.',
      'Return slowly until your forearms are just past parallel to the floor.',
    ],
    avoid: [
      'Letting your elbows drift forward.',
      'Leaning your body weight onto the handle.',
      'Using short, partial reps.',
    ],
  },
}

const aliases = new Map<string, string>([
  ['cable rows seated', 'seated cable row'],
  ['cable rows wide', 'wide grip cable row'],
  ['chest supported row machine', 'chest supported row'],
  ['machine row', 'chest supported row'],
  ['incline dumbbell press machine', 'incline chest press machine'],
  ['triceps pressdown', 'triceps pushdown'],
  ['cable curls', 'cable curl'],
  ['dumbbell lateral raise', 'lateral raise'],
])

function normalizeGuidanceName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\bdb\b/g, 'dumbbell')
}

function singularLastWord(name: string): string {
  const parts = name.split(' ')
  const last = parts[parts.length - 1]
  if (last && last.length > 3 && last.endsWith('s') && !last.endsWith('ss')) {
    parts[parts.length - 1] = last.slice(0, -1)
  }
  return parts.join(' ')
}

export function resolveGuidanceKey(raw: string, known: Set<string>): string | undefined {
  const normalized = normalizeGuidanceName(raw)
  const singular = singularLastWord(normalized)
  const candidates = [normalized, singular, aliases.get(normalized), aliases.get(singular)]
  for (const candidate of candidates) {
    if (candidate && known.has(candidate)) return candidate
  }
  for (const candidate of candidates) {
    const alias = candidate && aliases.get(candidate)
    if (alias && known.has(alias)) return alias
  }
  return undefined
}

const knownGuidance = new Set(Object.keys(exerciseGuidance))

export function findExerciseGuidance(name: string): Guidance | null {
  const key = resolveGuidanceKey(name, knownGuidance)
  return key ? (exerciseGuidance[key] ?? null) : null
}
