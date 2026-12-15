import type { Provider } from '../../api/contracts'
export const providers: { value: Provider; label: string; description: string }[] = [
  { value: 'CODEX', label: 'Codex', description: 'Use the Codex CLI and its existing sign-in.' },
  { value: 'CLAUDE_CODE', label: 'Claude Code', description: 'Use the Claude Code CLI and its existing sign-in.' },
  {
    value: 'OPENAI_COMPATIBLE',
    label: 'API connector',
    description: 'Connect an OpenAI-compatible service using an API key.',
  },
  { value: 'NONE', label: 'Disabled', description: 'Keep tracking and analytics available without AI.' },
]
