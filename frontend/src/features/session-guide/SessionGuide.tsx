import { lightPalette } from '../../utils/palette'
import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { dateLabel, fullDate } from '../../utils/format'
import type { guideModel } from './model'

export type GuideModel = ReturnType<typeof guideModel>
export interface GuideAssets {
  regularFont: string
  boldFont: string
  images: Record<string, string>
}

const colors = {
  paper: lightPalette.canvas,
  ink: lightPalette.ink,
  copper: lightPalette.accent,
  muted: lightPalette.muted,
  line: lightPalette.line,
  badge: lightPalette.accentSoft,
  white: lightPalette.onAccent,
}
const styles = StyleSheet.create({
  page: {
    backgroundColor: colors.paper,
    color: colors.ink,
    fontFamily: 'Guide Sans',
    fontSize: 11,
    padding: 22,
    paddingBottom: 35,
  },
  cover: { paddingTop: 0, paddingLeft: 0, paddingRight: 0 },
  band: { backgroundColor: colors.copper, padding: 22, paddingTop: 25, paddingBottom: 25, color: colors.white },
  eyebrow: { fontSize: 9, fontWeight: 700, marginBottom: 9 },
  coverTitle: { fontSize: 46, fontWeight: 700, marginBottom: 5 },
  subtitle: { fontSize: 14, marginBottom: 11 },
  date: { fontSize: 11.5 },
  order: { padding: 22, paddingTop: 23, paddingBottom: 0 },
  sectionLabel: { fontSize: 9, fontWeight: 700, color: colors.copper, marginBottom: 4 },
  orderRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  orderName: { flexGrow: 1, flexShrink: 1, fontSize: 11.5 },
  orderSets: { width: 53, textAlign: 'right', fontSize: 10, fontWeight: 700, color: colors.muted },
  marker: {
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: colors.copper,
    color: colors.white,
    fontSize: 9,
    fontWeight: 700,
    textAlign: 'center',
    paddingTop: 2,
    flexShrink: 0,
  },
  intro: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 10,
    marginTop: 5,
    fontSize: 9,
    color: colors.muted,
  },
  credit: { fontSize: 7, color: colors.muted, marginTop: 10 },
  progress: { flexDirection: 'row', gap: 4, marginBottom: 11 },
  segment: { flexGrow: 1, flexBasis: 0, height: 4, borderRadius: 2, backgroundColor: colors.line },
  activeSegment: { backgroundColor: colors.copper },
  exerciseCount: { fontSize: 8.5, color: colors.muted, fontWeight: 700, marginBottom: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 5 },
  title: { fontSize: 21, fontWeight: 700, width: 200 },
  sets: {
    backgroundColor: colors.badge,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    fontSize: 11,
    color: colors.copper,
    fontWeight: 700,
    width: 70,
    textAlign: 'center',
  },
  muscles: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 8 },
  muscle: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 11,
    backgroundColor: colors.white,
    paddingVertical: 3,
    paddingHorizontal: 8,
    fontSize: 9,
    color: colors.muted,
  },
  photos: { flexDirection: 'row', gap: 8 },
  photoCard: {
    flexGrow: 1,
    flexBasis: 0,
    height: 74,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: colors.white,
  },
  photo: { width: '100%', height: '100%', objectFit: 'contain' },
  photoLabel: {
    position: 'absolute',
    top: 5,
    left: 5,
    backgroundColor: colors.copper,
    color: colors.white,
    borderRadius: 7,
    paddingVertical: 2,
    paddingHorizontal: 6,
    fontSize: 6.5,
    fontWeight: 700,
  },
  caption: { fontSize: 7.5, color: colors.muted, marginTop: 3 },
  photoBlock: { marginBottom: 2 },
  section: { marginTop: 4 },
  instruction: { flexDirection: 'row', gap: 8, marginBottom: 3 },
  instructionText: { flexGrow: 1, flexShrink: 1 },
  symbol: { width: 16, flexShrink: 0, textAlign: 'center', color: colors.copper, fontWeight: 700, fontSize: 12 },
  stepMarker: { width: 16, height: 16, fontSize: 8, paddingTop: 2 },
  plan: { backgroundColor: colors.badge, borderRadius: 8, padding: 10, marginTop: 8 },
  footerTitle: { position: 'absolute', top: 551, left: 22, width: 230, height: 12, color: colors.muted, fontSize: 7 },
  footerNumber: {
    position: 'absolute',
    top: 551,
    left: 262,
    width: 40,
    height: 12,
    textAlign: 'right',
    color: colors.muted,
    fontSize: 7,
  },
})

function Footer({ model }: { model: GuideModel }) {
  return (
    <>
      <Text style={styles.footerTitle} fixed>
        {model.name} | {dateLabel(model.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
      </Text>
      <Text style={styles.footerNumber} fixed render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}>
        {' '}
      </Text>
    </>
  )
}

function Instructions({ title, items, kind }: { title: string; items: string[]; kind: 'setup' | 'steps' | 'avoid' }) {
  if (!items.length) return null
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel} minPresenceAhead={30}>
        {title}
      </Text>
      {items.map((item, index) => (
        <View style={styles.instruction} key={index}>
          <Text style={kind === 'steps' ? [styles.marker, styles.stepMarker] : styles.symbol}>
            {kind === 'steps' ? String(index + 1) : kind === 'avoid' ? '×' : '•'}
          </Text>
          <Text style={styles.instructionText} orphans={2} widows={2}>
            {item}
          </Text>
        </View>
      ))}
    </View>
  )
}

function ExercisePhotos({ exercise, assets }: { exercise: GuideModel['exercises'][number]; assets: GuideAssets }) {
  if (!exercise.images) return null
  const photos = [
    { label: 'START', src: assets.images[exercise.images.start] },
    { label: 'END', src: assets.images[exercise.images.end] },
  ].filter((photo) => photo.src)
  if (!photos.length) return null
  return (
    <View style={styles.photoBlock} wrap={false}>
      <View style={styles.photos}>
        {photos.map((photo) => (
          <View style={styles.photoCard} key={photo.label}>
            <Image style={styles.photo} src={photo.src} />
            <Text style={styles.photoLabel}>{photo.label}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.caption}>Reference photo: {exercise.images.label}</Text>
      {exercise.images.note && <Text style={styles.caption}>{exercise.images.note}</Text>}
    </View>
  )
}

export function SessionGuide({
  model,
  assets,
  fallback = false,
}: {
  model: GuideModel
  assets: GuideAssets
  fallback?: boolean
}) {
  return (
    <Document title={`Today's Session Guide - ${model.name}`} author="Body Dashboard" language="en">
      <Page size={[324, 576]} style={[styles.page, styles.cover, ...(fallback ? [{ fontFamily: 'Helvetica' }] : [])]}>
        <Footer model={model} />
        <View style={styles.band} wrap={false}>
          <Text style={styles.eyebrow}>TODAY'S SESSION</Text>
          <Text style={styles.coverTitle}>{model.name}</Text>
          {model.description && <Text style={styles.subtitle}>{model.description}</Text>}
          <Text style={styles.date}>{fullDate(model.date)}</Text>
        </View>
        <View style={styles.order}>
          <Text style={styles.sectionLabel} minPresenceAhead={30}>
            TODAY'S ORDER
          </Text>
          {model.exercises.map((exercise, index) => (
            <View style={styles.orderRow} key={index} wrap={false}>
              <Text style={styles.marker}>{index + 1}</Text>
              <Text style={styles.orderName}>{exercise.name}</Text>
              {exercise.sets && <Text style={styles.orderSets}>{exercise.sets}</Text>}
            </View>
          ))}
          <Text style={styles.intro}>
            Swipe through for how to set up, perform and avoid mistakes on each lift. Follow your session's prescribed
            warm-up and working sets. Enter your sets in Body Dashboard afterwards.
          </Text>
          {model.exercises.some((exercise) => exercise.images) && (
            <Text style={styles.credit}>Photos: free-exercise-db (public domain, Unlicense).</Text>
          )}
        </View>
      </Page>
      {model.exercises.map((exercise, index) => (
        <Page key={index} size={[324, 576]} style={[styles.page, ...(fallback ? [{ fontFamily: 'Helvetica' }] : [])]}>
          <Footer model={model} />
          <View style={styles.progress}>
            {model.exercises.map((_, position) => (
              <View
                key={position}
                style={position <= index ? [styles.segment, styles.activeSegment] : styles.segment}
              />
            ))}
          </View>
          <View wrap={false}>
            <Text style={styles.exerciseCount}>
              EXERCISE {index + 1} OF {model.exercises.length}
            </Text>
            <View style={styles.titleRow}>
              <Text style={styles.title}>{exercise.name}</Text>
              {exercise.sets && <Text style={styles.sets}>{exercise.sets}</Text>}
            </View>
            {Boolean(exercise.guidance?.muscles.length) && (
              <View style={styles.muscles}>
                {exercise.guidance?.muscles.map((muscle) => (
                  <Text key={muscle} style={styles.muscle}>
                    {muscle}
                  </Text>
                ))}
              </View>
            )}
          </View>
          <ExercisePhotos exercise={exercise} assets={assets} />
          {exercise.guidance ? (
            <>
              <Instructions title="SET UP" items={exercise.guidance.setup} kind="setup" />
              <Instructions title="DO IT" items={exercise.guidance.steps} kind="steps" />
              <Instructions title="AVOID" items={exercise.guidance.avoid} kind="avoid" />
            </>
          ) : (
            <Text>No guidance available yet.</Text>
          )}
        </Page>
      ))}
    </Document>
  )
}
