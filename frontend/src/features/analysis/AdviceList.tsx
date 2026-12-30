import { AiBadge } from './AiBadge'
import { AnalysisMarkdown } from './AnalysisMarkdown'
import { adviceOf } from './text'

/** One numbered action each, in one card or as a tile of its own. */
export function AdviceList({ items, tiles }: { items: string[]; tiles?: boolean }) {
  return (
    <ol className={tiles ? 'advice advice-tiles' : 'advice'} aria-label="What to do">
      {items.map((text, index) => {
        const { cue, action } = adviceOf(text)
        return (
          <li key={index} className={tiles ? 'panel' : undefined}>
            {tiles && <AiBadge />}
            <div>
              {cue && <strong>{cue}</strong>}
              <AnalysisMarkdown>{action}</AnalysisMarkdown>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
