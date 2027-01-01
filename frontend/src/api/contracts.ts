export type WorkoutStatus = 'PLANNED' | 'COMPLETED' | 'MISSED'
export const energyLevels = ['VERY_LOW', 'LOW', 'AVERAGE', 'HIGH', 'VERY_HIGH'] as const
export type Energy = (typeof energyLevels)[number]
export const lateReasons = ['CODING', 'PHONE', 'GAMING', 'WORK', 'SOCIAL', 'CANT_SLEEP', 'OTHER'] as const
export type LateReason = (typeof lateReasons)[number]
/** What got in the way of a workout. Not the same as a late reason, which is about a bedtime. */
export const missedReasons = ['SLEPT_LATE', 'LOW_ENERGY', 'NO_TIME', 'SICK_OR_SORE', 'OTHER'] as const
export type MissedReason = (typeof missedReasons)[number]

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

export const weekdays = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const
export type Weekday = (typeof weekdays)[number]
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
  /** Local date-times. The log's date is the date of `wakeTime`. Missing from a server that does not have them yet. */
  sleepStart?: string | null
  wakeTime?: string | null
  lateReason?: LateReason | null
}

export interface DailyLog extends DailyLogInput {
  id: number
  date: string
  createdAt: string
  updatedAt: string
  /** Fields filled from Mi Fitness and not changed since. */
  importedFields?: string[]
}

/** Averages of the seven days before a day. Null when too few of them have a value. */
export interface UsualDay extends DateRange {
  sleepMinutes: number | null
  steps: number | null
}

/** As they stood on a day. Nothing recorded for a later day is in it. */
export interface DayTrends {
  date: string
  weight: {
    /** Of the weigh-ins in the seven days up to the date. */
    averageKg: number | null
    weekBeforeKg: number | null
    /** The weigh-ins of the last three weeks, oldest first. */
    points: { date: string; weightKg: number; averageKg: number | null }[]
  }
  /** The last three days, oldest first, also those without times. */
  nights: { date: string; sleepStart: string | null; wakeTime: string | null; sleepMinutes: number | null }[]
  /** Of the week so far, like the steps. */
  averageSleepMinutes: number | null
  /** Monday to the date. Null was not recorded, which is not zero. */
  steps: { average: number | null; weekBefore: number | null; days: { date: string; steps: number | null }[] }
}

export interface SleepTiming extends DateRange {
  /** Days with at least one of the two times, oldest first. */
  nights: (Pick<DailyLog, 'date' | 'sleepMinutes'> & { sleepStart: string | null; wakeTime: string | null })[]
  /** Clock times, or null without any wake time. */
  averageWakeTime: string | null
  earliestWakeTime: string | null
  latestWakeTime: string | null
  /** Days up to today without both times. */
  nightsMissingTimes: number
}

/** Clock times for one day of waking up. A bedtime that is not before the wake time is the evening before. */
export type SleepTarget = { bedtime: string; wakeTime: string }

export interface HabitTargetsInput {
  sleep: Partial<Record<Weekday, SleepTarget>>
  dailySteps: number | null
}
/** Applies from `startsOn` until the next set starts. */
export interface HabitTargets extends HabitTargetsInput {
  startsOn: string
}

export type HabitType = 'LATE_BEDTIME' | 'IRREGULAR_WAKE' | 'SHORT_SLEEP' | 'LOW_STEPS' | 'MISSED_WORKOUTS'

/** What was recorded on a day that counts toward a habit. Only the fields of that habit are present. */
export interface HabitDay {
  date: string
  sleepStart?: string
  targetBedtime?: string
  wakeTime?: string
  targetWakeTime?: string
  minutesOff?: number
  lateReason?: LateReason
  sleepMinutes?: number
  targetSleepMinutes?: number
  steps?: number
  targetSteps?: number
  workoutType?: string
}
export interface HabitWeek extends DateRange {
  status: 'ACTIVE' | 'CLEAR' | 'NOT_ENOUGH_DATA'
  daysWithData: number
  days: HabitDay[]
}
export interface Habit {
  type: HabitType
  status: HabitWeek['status']
  trend: 'NEW' | 'CONTINUING' | 'IMPROVING' | 'RESOLVED' | 'UNKNOWN' | null
  current: HabitWeek
  previous: HabitWeek
}
export interface Habits {
  date: string
  habits: Habit[]
}

export interface DateRange {
  from: string
  to: string
}

export type DayStatus = 'DONE' | 'MISSED' | 'TODAY' | 'PLANNED' | 'REST' | 'MOVED' | 'NO_PLAN'

/** A gym day done on a later rest day of the same week. */
export interface WorkoutMove {
  fromDate: string
  toDate: string
  workoutType: string
}

/** Something active outside the gym. It never counts as a gym day. */
export interface ActivityInput {
  date: string
  name: string
  minutes: number | null
  note: string | null
}
export interface Activity extends ActivityInput {
  id: string
}

export interface DayReason {
  date: string
  reason: MissedReason | null
}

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
  movedTo: string | null
  movedFrom: string | null
  /** The day to offer for a missed workout, or null when it cannot move. */
  canMoveTo: string | null
  /** Only on a missed day. */
  missedReason: MissedReason | null
  activities: Activity[]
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
    /** How many the whole week holds. A moved one counts once. */
    scheduledWorkouts: number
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
