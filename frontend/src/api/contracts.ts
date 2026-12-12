export type WorkoutStatus = 'PLANNED' | 'COMPLETED' | 'MISSED'
export type Energy = 'VERY_LOW' | 'LOW' | 'AVERAGE' | 'HIGH' | 'VERY_HIGH'

export interface SetInput {
  setNumber: number
  weightKg: number
  reps: number
  rir: number | null
  warmup: boolean
}

export interface ExerciseInput {
  exerciseName: string
  orderIndex: number
  sets: SetInput[]
}

export interface WorkoutInput {
  date: string
  workoutType: string
  status: WorkoutStatus
  notes: string | null
  exercises: ExerciseInput[]
}

export interface WorkoutExercise extends Omit<ExerciseInput, 'sets'> {
  id: number
  sets: (SetInput & { id: number })[]
}

export interface WorkoutSummary extends Omit<WorkoutInput, 'exercises'> {
  id: number
  createdAt: string
  updatedAt: string
}

export interface Workout extends WorkoutSummary {
  exercises: WorkoutExercise[]
}

export interface WorkoutPage {
  workouts: Workout[]
  page: number
  pageSize: number
  totalElements: number
  totalPages: number
}

export interface PlanExercise {
  name: string
  sets: number | null
  setPrescription: string | null
  reps: string | null
  rir: string | null
  rest: string | null
  notes: string | null
}

export interface TrainingPlan {
  date: string
  dayOfWeek: string
  workoutType: string
  type: string
  title: string
  subtitle: string | null
  warmup: string[]
  exercises: PlanExercise[]
  guardrails: string[]
  optional: string[]
}

export interface MeasurementInput {
  date: string
  weightKg: number
  waistCm: number | null
  bodyFatPercentage: number | null
}

export interface Measurement extends MeasurementInput {
  id: number
  createdAt: string
}

export interface DailyLogInput {
  sleepMinutes: number | null
  steps: number | null
  energy: Energy | null
  painNotes: string | null
  recoveryNotes: string | null
  estimatedCalories: number | null
  estimatedProteinGrams: number | null
}

export interface DailyLog extends DailyLogInput {
  id: number
  date: string
  createdAt: string
  updatedAt: string
}

export interface DateRange { from: string; to: string }

export interface Dashboard {
  today: { date: string; dailyLog: DailyLog | null }
  body: {
    currentWeightKg: number | null
    activeTargetKg: number
    weightRemainingKg: number | null
    goal: {
      baselineDate: string
      baselineWeightKg: number
      stage1TargetKg: number
      stage2MinKg: number
      stage2MaxKg: number
      calorieTargetKcal: number
      estimatedMaintenanceMinKcal: number
      estimatedMaintenanceMaxKcal: number
      minWeightLossKgPerWeek: number
      maxWeightLossKgPerWeek: number
    }
    recentMetrics: Measurement[]
  }
  training: {
    latestWorkout: WorkoutSummary | null
    completedThisWeek: number
    missedThisWeek: number
  }
}

export interface WeeklyAnalytics {
  period: { start: string; end: string }
  body: { latestWeightKg: number | null; weightChangeKg: number | null }
  recovery: { averageSleepHours: number | null; averageSteps: number | null }
  training: { completedWorkouts: number; missedWorkouts: number; adherencePercentage: number | null }
  decision: { verdict: string; sufficientData: boolean; factors: string[] }
}

export interface Analysis {
  summary: string
  knownFacts: string[]
  interpretation: string[]
  strengths: string[]
  concerns: string[]
  recommendations: string[]
  dataGaps: string[]
  generatedAt: string
}
