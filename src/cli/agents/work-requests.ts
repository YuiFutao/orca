import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { CommandHandler } from '../dispatch/dispatch'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'

export const WORK_REQUEST_HANDLERS: Record<string, CommandHandler> = {
  'agent request create': async ({ flags, client, json, cwd }) => {
    const draft = JSON.parse(
      await readFile(resolve(cwd, getRequiredStringFlag(flags, 'input')), 'utf8')
    )
    const sessionId = getOptionalStringFlag(flags, 'session') ?? process.env.ORCA_AGENT_SESSION_ID
    if (!sessionId) {
      throw new Error('Specify the current chat with --session.')
    }
    const result = await client.call('agentSession.upsertWorkRequest', { ...draft, sessionId })
    printResult(result, json, (value) => JSON.stringify(value, null, 2))
  },
  'agent request state': async ({ flags, client, json }) => {
    const sessionId = getOptionalStringFlag(flags, 'session') ?? process.env.ORCA_AGENT_SESSION_ID
    if (!sessionId) {
      throw new Error('Specify the current chat with --session.')
    }
    printResult(
      await client.call('agentSession.requestLifecycle', {
        sessionId,
        itemId: getRequiredStringFlag(flags, 'request')
      }),
      json,
      (value) => JSON.stringify(value, null, 2)
    )
  },
  'agent request verify': async ({ flags, client, json }) => {
    const sessionId = getOptionalStringFlag(flags, 'session') ?? process.env.ORCA_AGENT_SESSION_ID
    if (!sessionId) {
      throw new Error('Specify the current chat with --session.')
    }
    const itemId = getRequiredStringFlag(flags, 'request')
    const state = await client.call<{ contentKey: string | null }>(
      'agentSession.requestLifecycle',
      { sessionId, itemId }
    )
    if (!state.result?.contentKey) {
      throw new Error('The saved request is unavailable.')
    }
    printResult(
      await client.call('agentSession.recordRequestObservation', {
        sessionId,
        itemId,
        contentKey: state.result.contentKey,
        event: 'result-confirmed',
        evidenceItemId: getRequiredStringFlag(flags, 'evidence')
      }),
      json,
      (value) => JSON.stringify(value, null, 2)
    )
  }
}
