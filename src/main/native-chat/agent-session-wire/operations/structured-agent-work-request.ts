import { randomUUID } from 'node:crypto'
import type { SqlAgentSessionJournal } from '../../agent-session-journal/journal-sql-store'
import { agentJournalItemKey } from '../../../../shared/agent-session/journal/agent-session-journal-item-key'
import {
  missingWorkRequestFields,
  workRequestQuestion,
  type WorkRequestDraft
} from '../../../../shared/agent-session/requests/prompts/work-request-content'
import {
  journalRequestContent,
  requestContentKey,
  requestLifecycle
} from '../../../../shared/agent-session/requests/prompts/agent-request-lifecycle'
import {
  readStructuredRequestObservations,
  structuredRequestRevisionIdentity
} from './structured-agent-request-observations'

/** Caller serializes this conversation; repairs retain the same identity and require its revision. */
export async function saveStructuredWorkRequest(
  journal: SqlAgentSessionJournal,
  sessionId: string,
  fence: number,
  draft: WorkRequestDraft
) {
  const requestId = draft.requestId ?? randomUUID()
  const identity = { provider: 'orca' as const, clientMessageId: `work-request:${requestId}` }
  const itemId = agentJournalItemKey(identity)
  const existing = await journal.reads.item(itemId)
  if (existing && existing.revision !== draft.expectedRevision) {
    throw new Error(`Repair this same request with expectedRevision=${existing.revision}.`)
  }
  if (
    existing &&
    requestLifecycle(existing, await readStructuredRequestObservations(journal, existing))?.answered
  ) {
    throw new Error('An answered request is immutable. Create a linked follow-up instead.')
  }
  const missing = missingWorkRequestFields(draft)
  if (draft.kind === 'follow-up' && draft.followUpTo) {
    const previous = await journal.reads.item(draft.followUpTo)
    const state = previous
      ? requestLifecycle(previous, await readStructuredRequestObservations(journal, previous))
      : null
    if (!state || state.display !== 'displayed' || !state.answered) {
      missing.push('followUpTo.displayed-and-answered')
    }
  }
  const at = Date.now()
  const saved = await journal.appendItem(
    identity,
    missing.length
      ? {
          kind: 'status',
          presentation: 'work-request-draft',
          text: JSON.stringify({ ...draft, requestId, missing })
        }
      : {
          kind: 'message',
          role: 'assistant',
          blocks: [
            {
              type: 'tool-call',
              name: 'request_user_input_async',
              callId: requestId,
              input: { questions: [{ title: workRequestQuestion(draft), options: draft.choices }] }
            }
          ]
        },
    { fence, observedAt: at, turnScope: existing?.turnScope ?? { kind: 'thread' } }
  )
  const recorded = missing.length ? null : await journal.reads.item(itemId)
  if (recorded) {
    await journal.appendItem(
      structuredRequestRevisionIdentity(itemId, recorded.revision),
      {
        kind: 'status',
        presentation: 'work-request-saved',
        text: JSON.stringify({ contentKey: requestContentKey(recorded) })
      },
      { fence, observedAt: at, turnScope: recorded.turnScope ?? { kind: 'thread' } }
    )
  }
  return {
    requestId,
    itemId,
    revision: saved.revision,
    state: missing.length ? ('draft' as const) : ('created' as const),
    missing,
    display: 'unknown' as const,
    answered: false,
    resultConfirmed: false,
    requestRecord: recorded
      ? {
          itemId,
          sessionId,
          observedAt: at,
          contentKey: requestContentKey(recorded),
          questions: journalRequestContent(recorded)?.questions ?? []
        }
      : null
  }
}
