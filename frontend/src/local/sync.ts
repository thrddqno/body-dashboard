import type { Reply, Store } from './store'

export type Server = { url: string; token: string; certificate: string }
/** Resolves with the server's answer; rejects when it cannot be reached or its certificate is not the paired one. */
export type Send = (server: Server, body: string) => Promise<{ status: number; body: string }>

/** Set on errors from before anything was sent, such as no connection or the wrong certificate. */
export const notSentCode = 'NOT_SENT'

// shortcut: well under the server's 500 changes and 4 MB per request; send by size if workouts ever get that large.
export const batchSize = 100

/** Reads the code printed by deploy/pair-phone.sh. */
export function readPairingCode(code: string): Server {
  let server: Partial<Server>
  try {
    server = JSON.parse(atob(code.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/'))) as Partial<Server>
  } catch {
    throw new Error('That is not a pairing code. Copy the whole code and try again.')
  }
  const { url, token, certificate } = server
  if (
    typeof url !== 'string' ||
    !/^https:\/\/[a-z0-9.-]+:\d+$/i.test(url) ||
    typeof token !== 'string' ||
    !/^[\x21-\x7e]{32,}$/.test(token) ||
    typeof certificate !== 'string' ||
    !/^[0-9a-f]{64}$/i.test(certificate)
  )
    throw new Error('That pairing code is incomplete. Copy the whole code and try again.')
  return { url, token, certificate }
}

function readReply(body: string): Reply | null {
  try {
    const reply = JSON.parse(body) as Reply
    const lists = [reply.results, reply.workouts, reply.dailyLogs, reply.bodyMetrics, reply.routines, reply.schedule]
    return lists.every(Array.isArray) && reply.goal && reply.weekly && reply.workoutClientIds && reply.generatedAt
      ? reply
      : null
  } catch {
    return null
  }
}

/** Applies a reply the background worker received while the app was closed. Returns how many changes were refused. */
export async function applySavedReply(store: Store, body: string): Promise<number> {
  const reply = readReply(body)
  if (!reply) return 0
  const waiting = new Set((await store.outbox()).map((row) => row.op.id))
  await store.acknowledge(reply)
  return reply.results.filter((result) => result.status !== 'APPLIED' && waiting.has(result.id)).length
}

/** Sends waiting changes and takes the server's records. Returns how many need attention, or null when not paired. */
export async function syncOnce(store: Store, send: Send): Promise<number | null> {
  const { url, token, certificate } = await store.meta()
  if (!url || !token || !certificate) return null
  let refused = 0
  let waiting = true
  while (waiting) {
    const { ops, newlySent } = await store.takeWaiting(batchSize)
    const { status, body } = await send({ url, token, certificate }, JSON.stringify({ ops })).catch(
      async (error: unknown) => {
        if ((error as { code?: string }).code === notSentCode) await store.notSent(newlySent)
        throw error
      },
    )
    if (status === 401) throw new Error('The server did not accept this phone. Pair it again.')
    if (status === 404) throw new Error('Sync is turned off on the server.')
    const reply = status === 200 ? readReply(body) : null
    if (!reply) throw new Error(`The server gave an unexpected answer (${status}). Your changes are still saved here.`)
    const answered = new Set(reply.results.map((result) => result.id))
    if (!ops.every((op) => answered.has(op.id)))
      throw new Error('The server did not answer every change. Your changes are still saved here.')
    refused += reply.results.filter((result) => result.status !== 'APPLIED').length
    waiting = await store.acknowledge(reply)
  }
  return refused
}
