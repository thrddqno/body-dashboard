export interface ExerciseImages {
  label: string
  source: 'free-exercise-db'
  start: string
  end: string
  note?: string
}

// Explicit aliases from training plans and workout history. Variant references
// are captioned where the source collection has no exact equipment match.
export const exerciseImages: Record<string, ExerciseImages> = {
  "inclinedumbbellpress": {
    "label": "Incline Dumbbell Press",
    "source": "free-exercise-db",
    "start": "/exercises/photos/incline-dumbbell-press-start.jpg",
    "end": "/exercises/photos/incline-dumbbell-press-end.jpg"
  },
  "inclinedbpress": {
    "label": "Incline Dumbbell Press",
    "source": "free-exercise-db",
    "start": "/exercises/photos/incline-dumbbell-press-start.jpg",
    "end": "/exercises/photos/incline-dumbbell-press-end.jpg"
  },
  "inclinedumbbellpressmachine": {
    "label": "Leverage Incline Chest Press",
    "source": "free-exercise-db",
    "start": "/exercises/photos/plate-loaded-incline-chest-press-start.jpg",
    "end": "/exercises/photos/plate-loaded-incline-chest-press-end.jpg",
    "note": "Machine incline press reference for this stored exercise label."
  },
  "seatedcablerow": {
    "label": "Seated Cable Rows",
    "source": "free-exercise-db",
    "start": "/exercises/photos/seated-cable-row-start.jpg",
    "end": "/exercises/photos/seated-cable-row-end.jpg"
  },
  "cablerowsseated": {
    "label": "Seated Cable Rows",
    "source": "free-exercise-db",
    "start": "/exercises/photos/seated-cable-row-start.jpg",
    "end": "/exercises/photos/seated-cable-row-end.jpg"
  },
  "cablerowswide": {
    "label": "Seated Cable Rows",
    "source": "free-exercise-db",
    "start": "/exercises/photos/wide-grip-seated-cable-row-start.jpg",
    "end": "/exercises/photos/wide-grip-seated-cable-row-end.jpg",
    "note": "Seated cable row reference; the photographed grip is narrower."
  },
  "chestsupportedrow": {
    "label": "Leverage Iso Row",
    "source": "free-exercise-db",
    "start": "/exercises/photos/machine-row-start.jpg",
    "end": "/exercises/photos/machine-row-end.jpg"
  },
  "chestsupportedrowmachine": {
    "label": "Leverage Iso Row",
    "source": "free-exercise-db",
    "start": "/exercises/photos/machine-row-start.jpg",
    "end": "/exercises/photos/machine-row-end.jpg"
  },
  "neutralgrippulldown": {
    "label": "V-Bar Pulldown",
    "source": "free-exercise-db",
    "start": "/exercises/photos/close-grip-lat-pulldown-end.jpg",
    "end": "/exercises/photos/close-grip-lat-pulldown-start.jpg"
  },
  "latpulldown": {
    "label": "Wide-Grip Lat Pulldown",
    "source": "free-exercise-db",
    "start": "/exercises/photos/lat-pulldown-start.jpg",
    "end": "/exercises/photos/lat-pulldown-end.jpg"
  },
  "latpulldowns": {
    "label": "Wide-Grip Lat Pulldown",
    "source": "free-exercise-db",
    "start": "/exercises/photos/lat-pulldown-start.jpg",
    "end": "/exercises/photos/lat-pulldown-end.jpg"
  },
  "seatedmachineshoulderpress": {
    "label": "Leverage Shoulder Press",
    "source": "free-exercise-db",
    "start": "/exercises/photos/shoulder-press-machine-start.jpg",
    "end": "/exercises/photos/shoulder-press-machine-end.jpg"
  },
  "reversepecdeck": {
    "label": "Reverse Machine Flyes",
    "source": "free-exercise-db",
    "start": "/exercises/photos/reverse-pec-deck-start.jpg",
    "end": "/exercises/photos/reverse-pec-deck-end.jpg"
  },
  "lateralraise": {
    "label": "Side Lateral Raise",
    "source": "free-exercise-db",
    "start": "/exercises/photos/lateral-raises-start.jpg",
    "end": "/exercises/photos/lateral-raises-end.jpg"
  },
  "dblateralraises": {
    "label": "Side Lateral Raise",
    "source": "free-exercise-db",
    "start": "/exercises/photos/lateral-raises-start.jpg",
    "end": "/exercises/photos/lateral-raises-end.jpg"
  },
  "cablelateralraises": {
    "label": "Standing Low-Pulley Deltoid Raise",
    "source": "free-exercise-db",
    "start": "/exercises/photos/cable-lateral-raise-end.jpg",
    "end": "/exercises/photos/cable-lateral-raise-start.jpg"
  },
  "ropepressdown": {
    "label": "Triceps Pushdown - Rope Attachment",
    "source": "free-exercise-db",
    "start": "/exercises/photos/tricep-pushdowns-start.jpg",
    "end": "/exercises/photos/tricep-pushdowns-end.jpg"
  },
  "tricepspressdown": {
    "label": "Triceps Pushdown",
    "source": "free-exercise-db",
    "start": "/exercises/photos/triceps-pushdown-start.jpg",
    "end": "/exercises/photos/triceps-pushdown-end.jpg"
  },
  "tricepspushdown": {
    "label": "Triceps Pushdown",
    "source": "free-exercise-db",
    "start": "/exercises/photos/triceps-pushdown-start.jpg",
    "end": "/exercises/photos/triceps-pushdown-end.jpg"
  },
  "cablecurl": {
    "label": "Standing Biceps Cable Curl",
    "source": "free-exercise-db",
    "start": "/exercises/photos/cable-curl-start.jpg",
    "end": "/exercises/photos/cable-curl-end.jpg"
  },
  "cablecurls": {
    "label": "Standing Biceps Cable Curl",
    "source": "free-exercise-db",
    "start": "/exercises/photos/cable-curl-start.jpg",
    "end": "/exercises/photos/cable-curl-end.jpg"
  },
  "hammercurls": {
    "label": "Hammer Curls",
    "source": "free-exercise-db",
    "start": "/exercises/photos/hammer-curls-start.jpg",
    "end": "/exercises/photos/hammer-curls-end.jpg"
  },
  "facepull": {
    "label": "Face Pull",
    "source": "free-exercise-db",
    "start": "/exercises/photos/face-pulls-start.jpg",
    "end": "/exercises/photos/face-pulls-end.jpg"
  },
  "flatdbbenchpress": {
    "label": "Dumbbell Bench Press",
    "source": "free-exercise-db",
    "start": "/exercises/photos/dumbbell-chest-press-start.jpg",
    "end": "/exercises/photos/dumbbell-chest-press-end.jpg"
  },
  "machinechestpress": {
    "label": "Machine Bench Press",
    "source": "free-exercise-db",
    "start": "/exercises/photos/chest-press-machine-start.jpg",
    "end": "/exercises/photos/chest-press-machine-end.jpg"
  },
  "legpress": {
    "label": "Leg Press",
    "source": "free-exercise-db",
    "start": "/exercises/photos/leg-press-start.jpg",
    "end": "/exercises/photos/leg-press-end.jpg"
  },
  "legcurl": {
    "label": "Lying Leg Curls",
    "source": "free-exercise-db",
    "start": "/exercises/photos/leg-curl-start.jpg",
    "end": "/exercises/photos/leg-curl-end.jpg"
  },
  "seatedlegcurl": {
    "label": "Seated Leg Curl",
    "source": "free-exercise-db",
    "start": "/exercises/photos/seated-leg-curl-start.jpg",
    "end": "/exercises/photos/seated-leg-curl-end.jpg"
  },
  "legextension": {
    "label": "Leg Extensions",
    "source": "free-exercise-db",
    "start": "/exercises/photos/leg-extension-start.jpg",
    "end": "/exercises/photos/leg-extension-end.jpg"
  },
  "hipthrustmachine": {
    "label": "Barbell Hip Thrust",
    "source": "free-exercise-db",
    "start": "/exercises/photos/hip-thrust-machine-start.jpg",
    "end": "/exercises/photos/hip-thrust-machine-end.jpg",
    "note": "Barbell hip thrust reference; machine setup differs."
  },
  "calfraise": {
    "label": "Standing Calf Raises",
    "source": "free-exercise-db",
    "start": "/exercises/photos/standing-calf-raise-machine-start.jpg",
    "end": "/exercises/photos/standing-calf-raise-machine-end.jpg"
  },
  "pallofpress": {
    "label": "Pallof Press",
    "source": "free-exercise-db",
    "start": "/exercises/photos/pallof-press-start.jpg",
    "end": "/exercises/photos/pallof-press-end.jpg"
  },
  "bulgariansplitsquat": {
    "label": "Split Squat with Dumbbells",
    "source": "free-exercise-db",
    "start": "/exercises/photos/bulgarian-split-squat-start.jpg",
    "end": "/exercises/photos/bulgarian-split-squat-end.jpg"
  },
  "supportedsplitsquat": {
    "label": "Dumbbell Lunges",
    "source": "free-exercise-db",
    "start": "/exercises/photos/split-squat-start.jpg",
    "end": "/exercises/photos/split-squat-end.jpg",
    "note": "Lunge stance reference; stationary hand support is not shown."
  }
}
