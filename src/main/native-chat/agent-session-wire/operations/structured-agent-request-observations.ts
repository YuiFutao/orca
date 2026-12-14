import type { SqlAgentSessionJournal } from '../../agent-session-journal/journal-sql-store'
import type { AgentJournalRenderItem } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import { agentJournalItemKey } from '../../../../shared/agent-session/journal/agent-session-journal-item-key'
import {
  readRequestDeliveryEvent,
  requestContentKey,
  type RequestObservation
} from '../../../../shared/agent-session/requests/prompts/agent-request-lifecycle'

export function structuredRequestRevisionIdentity(itemId: string, revision: number) {
  return {
    provider: 'orca' as const,
    clientMessageId: `work-request-revision:${itemId}:${revision}`
  }
}

export async function readStructuredRequestSavedAt(
  journal: Pick<SqlAgentSessionJournal, 'reads'>,
  request: AgentJournalRenderItem
): Promise<number> {
  const receipt = await journal.reads.item(
    agentJournalItemKey(structuredRequestRevisionIdentity(request.itemId, request.revision))
  )
  if (receipt?.body.kind === 'status' && receipt.body.presentation === 'work-request-saved') {
    try {
      const content: unknown = JSON.parse(receipt.body.text)
      if (
        content &&
        typeof content === 'object' &&
        'contentKey' in content &&
        content.contentKey === requestContentKey(request)
      ) {
        return receipt.observedAt
      }
    } catch {
      // Older requests retain their original observation time.
    }
  }
  return request.observedAt
}

/** Visit saved status pages so later conversation activity cannot erase a request's evidence. */
export async function readStructuredRequestObservations(
  journal: Pick<SqlAgentSessionJournal, 'reads'>,
  request: AgentJournalRenderItem
): Promise<AgentJournalRenderItem[]> {
  const contentKey = requestContentKey(request)
  const latest = new Map<RequestObservation, AgentJournalRenderItem>()
  await journal.reads.visitItems({ kinds: ['status'] }, (_id, _sequence, _body, _scope, item) => {
    const event = readRequestDeliveryEvent(item)
    if (
      event?.requestId === request.itemId &&
      event.contentKey === contentKey &&
      ((event.event !== 'answered' && event.event !== 'result-confirmed') || event.evidenceItemId)
    ) {
      latest.set(event.event, item)
    }
  })
  return [...latest.values()]
}
