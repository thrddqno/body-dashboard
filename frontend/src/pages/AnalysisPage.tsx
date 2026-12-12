import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Sparkles } from 'lucide-react'
import Markdown from 'react-markdown'
import { api } from '../api/client'
import { queries } from '../api/queries'
import { Empty, ErrorState, Loading, PageHeader, Panel } from '../components/shared'
import { Badge, Button } from '../components/ui'
import { timestamp } from '../utils/format'
import { useSave } from '../utils/useSave'

const analysisSections = [
  ['Interpretation', 'interpretation'], ['Strengths', 'strengths'], ['Concerns', 'concerns'],
  ['Recommendations', 'recommendations'],
] as const

function AnalysisCopy({ children }: { children: string }) {
  return <Markdown skipHtml allowedElements={['p', 'em', 'strong', 'ul', 'ol', 'li', 'br', 'code', 'blockquote']} unwrapDisallowed>
    {children}
  </Markdown>
}

export function AnalysisPage() {
  const analysis = useQuery(queries.analysis())
  const cache = useQueryClient()
  const save = useSave({
    save: api.generateAnalysis,
    success: 'Weekly analysis saved.',
    onCommitted: result => {
      void cache.cancelQueries({ queryKey: queries.analysis().queryKey })
      cache.setQueryData(queries.analysis().queryKey, result)
    },
  })
  const result = analysis.data
  return <>
    <PageHeader context="Coaching" title="AI analysis" description={result &&
      <time dateTime={result.generatedAt}>Generated {timestamp(result.generatedAt)}</time>}
      action={<Button variant="primary" onClick={() => save.submit(undefined)} disabled={save.isPending}>
        <Sparkles size={16} aria-hidden="true" />{save.isPending ? 'Generating…' : 'Generate weekly analysis'}
      </Button>} />
    {save.isError && <ErrorState error={save.error} retry={save.retry} />}
    {save.isPending && <p className="muted analysis-pending" role="status">Generating a weekly analysis…</p>}
    {analysis.isPending ? <Loading label="Loading analysis" /> : analysis.isError
      ? <ErrorState error={analysis.error} retry={() => void analysis.refetch()} />
      : result ? <div className="analysis-grid">
        <Panel title="Recorded facts" subtitle="Snapshot at generation" className="analysis-facts">
          {result.knownFacts.length ? <ul className="facts-list">{result.knownFacts.map((item, index) => <li key={index}>{item}</li>)}</ul>
            : <Empty message="The snapshot contains no recorded facts." />}
          {result.dataGaps.length > 0 && <section className="analysis-section">
            <h3>Data gaps</h3><ul className="prose-list">{result.dataGaps.map((item, index) => <li key={index}>{item}</li>)}</ul>
          </section>}
        </Panel>
        <Panel title="AI observations" action={<Badge tone="accent"><Sparkles size={13} />AI</Badge>} className="ai-panel analysis-prose">
          {result.summary && <section className="analysis-section"><h3>Summary</h3><AnalysisCopy>{result.summary}</AnalysisCopy></section>}
          {analysisSections.map(([title, field]) => result[field].length > 0 && <section key={field} className="analysis-section">
            <h3>{title}</h3><ul className="prose-list">{result[field].map((item, index) => <li key={index}><AnalysisCopy>{item}</AnalysisCopy></li>)}</ul>
          </section>)}
          {!result.summary && analysisSections.every(([, field]) => result[field].length === 0) &&
            <Empty message="The saved analysis contains no observations." />}
        </Panel>
      </div> : <section className="panel"><Empty message="No weekly analysis has been generated yet." /></section>}
  </>
}
