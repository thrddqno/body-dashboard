export type WorkoutStatus = 'PLANNED' | 'COMPLETED' | 'MISSED'
export const energyLevels = ['VERY_LOW', 'LOW', 'AVERAGE', 'HIGH', 'VERY_HIGH'] as const
export type Energy = (typeof energyLevels)[number]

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
  durationMinutes?: number | null
}

/** A UUID for workouts created in the phone app. */
export type WorkoutId = number | string

export interface LastExercise {
  workoutId: WorkoutId
  date: string
  sets: WorkoutExercise['sets']
}

export interface WorkoutExercise extends Omit<ExerciseInput, 'sets'> {
  id: number
  sets: (SetInput & { id: number })[]
}

export interface WorkoutSummary extends Omit<WorkoutInput, 'exercises'> {
  id: WorkoutId
  createdAt: string
  updatedAt: string
}

export interface Workout extends WorkoutSummary {
  exercises: WorkoutExercise[]
  sets: number
  volumeKg: number
  /** Exercises whose heaviest set beats every earlier workout's. */
  newRecords: number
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

export interface RoutineInput {
  /** Saved as the workout type of a session. UPPER_A and "Upper A" are the same name. */
  name: string
  exercises: PlanExercise[]
  /** Deleted. Kept because past days may still point to it. */
  archived: boolean
}

export interface Routine extends RoutineInput {
  id: string
  title: string
  subtitle: string | null
  warmup: string[]
  guardrails: string[]
  optional: string[]
}

export type Weekday = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY'
/** Routine IDs by weekday. Null means rest. */
export type Schedule = Partial<Record<Weekday, string | null>>

export interface TrainingDay {
  date: string
  sets: number
  volumeKg: number
}
export interface TrainingDays {
  /** The first completed training ever. */
  firstDate: string | null
  /** Oldest first. */
  days: TrainingDay[]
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
  /** Fields filled from Mi Fitness and not changed since. */
  importedFields?: string[]
}

export interface DateRange {
  from: string
  to: string
}

export type DayStatus = 'DONE' | 'MISSED' | 'TODAY' | 'PLANNED' | 'REST' | 'NO_PLAN'

export interface DashboardDay {
  date: string
  status: DayStatus
  plannedWorkoutType: string | null
  workoutType: string | null
  session: WorkoutSummary | null
  sleepMinutes: number | null
  steps: number | null
  estimatedCalories: number | null
  weightKg: number | null
}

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
  week: DashboardDay[]
}

export interface WeeklyAnalytics {
  /** Set by the phone app, which shows these figures as of its last sync. */
  syncedAt?: string
  period: { start: string; end: string }
  body: { latestWeightKg: number | null; weightChangeKg: number | null }
  recovery: {
    averageSleepHours: number | null
    averageSteps: number | null
    sleepDaysLogged: number
    stepsDaysLogged: number
  }
  /** Scheduled workouts only. Extra ones are finished workouts beyond the schedule. */
  training: {
    completedWorkouts: number
    missedWorkouts: number
    adherencePercentage: number | null
    extraWorkouts: number
  }
  decision: { verdict: string; sufficientData: boolean; factors: string[] }
}

export type DataGapCode =
  | 'NO_BODY_WEIGHT'
  | 'SEVEN_DAY_WEIGHT_CHANGE_UNAVAILABLE'
  | 'AVERAGE_SLEEP_UNAVAILABLE'
  | 'AVERAGE_STEPS_UNAVAILABLE'
  | 'ADHERENCE_UNAVAILABLE'
  | 'NO_RECENT_DAILY_LOGS'
  | 'NO_RECENT_WORKOUTS'
  | 'UNKNOWN'

export interface DataGap {
  code: DataGapCode
  message: string
}

export interface Analysis {
  summary: string
  knownFacts: string[]
  interpretation: string[]
  strengths: string[]
  concerns: string[]
  recommendations: string[]
  dataGaps: DataGap[]
  generatedAt: string
  freshness: { previousWeek: boolean; updatedSinceGenerated: boolean }
}

export type Provider = 'NONE' | 'CLAUDE_CODE' | 'CODEX' | 'OPENAI_COMPATIBLE'
export type ConnectorOptions = {
  provider: Provider
  claudeModel: string
  codexModel: string
  apiModel: string
  apiBaseUrl: string
  apiTimeoutSeconds: number
  cliTimeoutSeconds: number
}
export type Settings = { config: ConnectorOptions; apiKeyConfigured: boolean; source: 'saved' | 'environment' }
export type SettingsUpdate = { config: ConnectorOptions; apiKey?: string; clearApiKey: boolean }
export type ConnectionCheck = { provider: string; status: string; message: string }
