export interface Guidance {
  muscles: string[]
  setup: string[]
  steps: string[]
  avoid: string[]
  image?: string
  endImage?: string
  photoLabel?: string
}

export const normalizeExercise = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '')

// Guidance and embedded photos supplied in the user's reference guide.
// Photos are attributed there to free-exercise-db under the Unlicense.
export const exerciseGuidance: Record<string, Guidance> = {
  "inclinedumbbellpress": {
    "muscles": [
      "Upper chest",
      "Front delts",
      "Triceps"
    ],
    "setup": [
      "Set the bench to a low incline, about 30 degrees.",
      "Sit with the dumbbells on your thighs, kick them up, then pull your shoulder blades back and down. Feet flat on the floor."
    ],
    "steps": [
      "Lower the dumbbells to chest level over 2 to 3 seconds, elbows about 45 to 60 degrees from your body.",
      "Press up and slightly inward until your arms are almost straight.",
      "Keep your wrists stacked over your elbows the whole way."
    ],
    "avoid": [
      "Flaring the elbows out to 90 degrees.",
      "Bouncing the weights off the bottom.",
      "Lifting your hips or shoulders off the bench."
    ],
    "photoLabel": "Incline Dumbbell Press",
    "image": "/exercises/incline-dumbbell-press-start.jpg",
    "endImage": "/exercises/incline-dumbbell-press-end.jpg"
  },
  "seatedcablerow": {
    "muscles": [
      "Mid back",
      "Lats",
      "Rear delts"
    ],
    "setup": [
      "Sit with your feet on the platform and knees slightly bent.",
      "Grab the handle and sit tall with your chest up and arms straight."
    ],
    "steps": [
      "Pull the handle to your lower ribs, driving your elbows back.",
      "Squeeze your shoulder blades together for 1 second.",
      "Return slowly until your arms are straight, letting your shoulders stretch forward without rounding your back."
    ],
    "avoid": [
      "Rocking your torso to move the weight.",
      "Shrugging your shoulders up.",
      "Rounding your lower back at the stretch."
    ],
    "image": "/exercises/seated-cable-row-start.jpg",
    "endImage": "/exercises/seated-cable-row-end.jpg",
    "photoLabel": "Seated Cable Rows"
  },
  "neutralgrippulldown": {
    "muscles": [
      "Lats",
      "Biceps"
    ],
    "setup": [
      "Set the thigh pad snug so your legs are locked in.",
      "Take the neutral (palms facing) handles, sit tall and lean back slightly."
    ],
    "steps": [
      "Start by pulling your shoulder blades down.",
      "Drive your elbows to your sides and bring the handle to your upper chest, then pause.",
      "Let it rise slowly until your arms are fully stretched."
    ],
    "avoid": [
      "Swinging your torso back to yank the weight.",
      "Pulling with your hands instead of your elbows.",
      "Cutting the stretch short at the top."
    ],
    "photoLabel": "V-Bar Pulldown (neutral grip)",
    "image": "/exercises/neutral-grip-pulldown-start.jpg",
    "endImage": "/exercises/neutral-grip-pulldown-end.jpg"
  },
  "seatedmachineshoulderpress": {
    "muscles": [
      "Shoulders",
      "Triceps"
    ],
    "setup": [
      "Adjust the seat so the handles start around shoulder to ear height.",
      "Keep your back flat against the pad and your feet down."
    ],
    "steps": [
      "Press up until your arms are nearly straight, without slamming into lockout.",
      "Lower slowly until the handles are about ear level.",
      "Breathe out as you press."
    ],
    "avoid": [
      "Arching your lower back off the pad.",
      "Shrugging toward your ears.",
      "Letting the weight stack drop fast."
    ],
    "photoLabel": "Leverage (machine) Shoulder Press",
    "image": "/exercises/seated-machine-shoulder-press-start.jpg",
    "endImage": "/exercises/seated-machine-shoulder-press-end.jpg"
  },
  "reversepecdeck": {
    "muscles": [
      "Rear delts",
      "Upper back"
    ],
    "setup": [
      "Face the pad with your chest against it.",
      "Set the seat so the handles are at shoulder height."
    ],
    "steps": [
      "Keep a slight bend in your elbows.",
      "Open your arms wide, leading with the elbows, until they are in line with your back.",
      "Pause, then return slowly."
    ],
    "avoid": [
      "Using too much weight and swinging.",
      "Shrugging your shoulders.",
      "Pulling past the line of your torso."
    ],
    "image": "/exercises/reverse-pec-deck-start.jpg",
    "endImage": "/exercises/reverse-pec-deck-end.jpg",
    "photoLabel": "Reverse Machine Flyes"
  },
  "lateralraise": {
    "muscles": [
      "Side delts"
    ],
    "setup": [
      "Stand tall with a slight forward lean.",
      "Hold the dumbbells at your sides with soft elbows."
    ],
    "steps": [
      "Raise your arms out to the sides, leading with the elbows, until about shoulder height.",
      "Pause briefly at the top.",
      "Lower over 2 to 3 seconds."
    ],
    "avoid": [
      "Swinging with your hips for momentum.",
      "Shrugging as you lift.",
      "Going heavy enough that form breaks down."
    ],
    "image": "/exercises/lateral-raise-start.jpg",
    "endImage": "/exercises/lateral-raise-end.jpg",
    "photoLabel": "Side Lateral Raise"
  },
  "ropepressdown": {
    "muscles": [
      "Triceps"
    ],
    "setup": [
      "Attach the rope to a high pulley and stand close.",
      "Pin your elbows to your sides with a slight forward lean."
    ],
    "steps": [
      "Push the rope down and split it apart at the bottom.",
      "Fully straighten your arms and squeeze.",
      "Return slowly until your forearms are just past parallel."
    ],
    "avoid": [
      "Letting the elbows drift forward.",
      "Leaning your body weight onto the rope.",
      "Short, partial reps."
    ],
    "image": "/exercises/rope-pressdown-start.jpg",
    "endImage": "/exercises/rope-pressdown-end.jpg",
    "photoLabel": "Triceps Pushdown, Rope"
  },
  "cablecurl": {
    "muscles": [
      "Biceps"
    ],
    "setup": [
      "Face a low pulley with a slightly staggered stance.",
      "Keep your elbows at your sides and your chest up."
    ],
    "steps": [
      "Curl the handle toward your shoulders and squeeze at the top.",
      "Lower slowly all the way until your arms are straight.",
      "Keep your upper arms still throughout."
    ],
    "avoid": [
      "Swinging your body to curl the weight.",
      "Letting the elbows drift forward.",
      "Stopping short at the bottom."
    ],
    "image": "/exercises/cable-curl-start.jpg",
    "endImage": "/exercises/cable-curl-end.jpg",
    "photoLabel": "Standing Cable Curl"
  }
}
