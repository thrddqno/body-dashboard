import { back, bodyShape, front, mainMuscles } from './muscles'

/** Front and back of the body. The harder a muscle works, the darker it is. */
export function MuscleMap({ heat }: { heat: Record<string, number> }) {
  return (
    <svg className="muscle-map" viewBox="0 0 230 220" role="img" aria-label={mainMuscles(heat) || 'No muscles yet'}>
      {[front, back].map((shapes, side) =>
        // Only the right half is drawn; the left is its mirror image.
        ['', 'matrix(-1 0 0 1 100 0)'].map((mirror) => (
          <g key={`${side}${mirror}`} transform={`translate(${side * 130} 0) ${mirror}`}>
            {bodyShape.map((path) => (
              <path key={path} className="body-shape" d={path} />
            ))}
            {Object.entries(shapes).flatMap(([name, paths]) =>
              paths.map((path) => (
                <path
                  key={path}
                  d={path}
                  className="muscle"
                  style={
                    heat[name]
                      ? { fill: `color-mix(in srgb, var(--accent) ${20 + heat[name] * 80}%, var(--accent-soft))` }
                      : undefined
                  }
                />
              )),
            )}
          </g>
        )),
      )}
    </svg>
  )
}
