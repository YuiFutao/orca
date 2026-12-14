import type { SqlAgentSessionJournal } from '../../agent-session-journal/journal-sql-store'
import type { AgentJournalRenderItem } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import {
  readRequestDeliveryEvent,
  requestContentKey,
  type RequestObservation
} from '../../../../shared/agent-session/requests/prompts/agent-request-lifecycle'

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
