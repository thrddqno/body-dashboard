import { Badge } from '../../components/ui'
import { TextLink } from '../../components/shared'
import { AnalysisMarkdown } from '../analysis/AnalysisMarkdown'

function recommendationBody(text: string) {
  // The list supplies its own numbering. Preserve emphasis around a numbered title.
  return text.replace(/^\s*(?:\*\*|__)\d+[.)](?:\*\*|__)\s+/, '').replace(/^(\s*(?:\*\*|__)?)(?:\d+[.)]\s+)/, '$1')
}

function AdviceItem({ text, number }: { text: string; number: number }) {
  return (
    <li>
      <span className="next-up-number" aria-hidden="true">
        {number}
      </span>
      <div className="next-up-advice-copy">
        <AnalysisMarkdown>{recommendationBody(text)}</AnalysisMarkdown>
      </div>
    </li>
  )
}

export function AiAdvice({ recommendations }: { recommendations: string[] }) {
  return (
    <section className="next-up-group" aria-label="AI advice">
      <h3 className="next-up-label">
        AI advice <Badge tone="accent">AI</Badge>
      </h3>
      {recommendations.length ? (
        <ol className="next-up-recommendations" aria-label="AI recommendations">
          {recommendations.map((recommendation, index) => (
            <AdviceItem key={index} text={recommendation} number={index + 1} />
          ))}
        </ol>
      ) : (
        <p className="muted next-up-empty">No recommendations in this analysis.</p>
      )}
      <TextLink to="/progress/analysis">Read full weekly analysis</TextLink>
    </section>
  )
}
