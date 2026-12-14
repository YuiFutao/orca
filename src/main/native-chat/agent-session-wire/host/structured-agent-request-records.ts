import { saveStructuredWorkRequest } from '../operations/structured-agent-work-request'
import type { WorkRequestDraft } from '../../../../shared/agent-session/requests/prompts/work-request-content'
import { readAgentSessionHistoryFrame } from '../publication/history/agent-session-history-page'
import { agentJournalItemKey } from '../../../../shared/agent-session/journal/agent-session-journal-item-key'
import { createHash } from 'node:crypto'
import {
  journalRequestContent,
  requestContentKey,
  readRequestDeliveryEvent,
  requestLifecycle,
  REQUEST_DELIVERY_PRESENTATION,
  type RequestDeliveryEvent
} from '../../../../shared/agent-session/requests/prompts/agent-request-lifecycle'
import type {
  StructuredAgentSessionHostDeps,
  StructuredAgentSessionHostSession
} from './structured-agent-session-host-types'

type RequestContext = {
  deps: Pick<StructuredAgentSessionHostDeps, 'store'>
  sessions: Map<string, StructuredAgentSessionHostSession>
  serialize: <T>(id: string, task: () => Promise<T>) => Promise<T>
  conversation: (id: string) => Promise<StructuredAgentSessionHostSession>
}

export function createStructuredRequestRecords(context: () => RequestContext) {
  const journalOf = async (id: string) => (await context().conversation(id)).journal
  return {
    upsertWorkRequest: async (sessionId: string, draft: WorkRequestDraft) => {
      await context().conversation(sessionId)
      return context().serialize(sessionId, async () => {
        const journal = context().sessions.get(sessionId)?.journal
        const record = context().deps.store.getRecord(sessionId)
        if (!journal || !record) {
          throw new Error('Conversation is unavailable.')
        }
        return saveStructuredWorkRequest(journal, sessionId, record.lease.runtimeFence, draft)
      })
    },
    requestLifecycle: async (sessionId: string, itemId: string) => {
      const journal = await journalOf(sessionId)
      const item = await journal.reads.item(itemId)
      if (!item) {
        return null
      }
      const frame = await readAgentSessionHistoryFrame(
        journal,
        { sessionId, direction: 'tail', limit: 1000 },
        { scope: 'own-agent', acceptedUnopened: true }
      )
      const contentKey = requestContentKey(item)
      const answer = frame.result.page.items
        .map(readRequestDeliveryEvent)
        .findLast(
          (event) =>
            event?.requestId === itemId &&
            event.contentKey === contentKey &&
            event.event === 'answered'
        )
      const evidence = answer?.evidenceItemId
        ? await journal.reads.item(answer.evidenceItemId)
        : null
      const answerEvidence =
        evidence?.body.kind === 'message' && evidence.body.role === 'user'
          ? {
              itemId: evidence.itemId,
              text: evidence.body.blocks
                .flatMap((block) => (block.type === 'text' ? [block.text] : []))
                .join('\n')
            }
          : null
      return {
        observedAt: item.observedAt,
        contentKey,
        answerEvidence,
        lifecycle: requestLifecycle(item, frame.result.page.items),
        limited: frame.result.page.hasOlder
      }
    },
    recordRequestObservation: async (
      sessionId: string,
      itemId: string,
      observation: Omit<RequestDeliveryEvent, 'requestId' | 'at'>
    ) => {
      await context().conversation(sessionId)
      return context().serialize(sessionId, async () => {
        const { deps, sessions } = context()
        const journal = sessions.get(sessionId)?.journal
        const record = deps.store.getRecord(sessionId)
        const item = await journal?.reads.item(itemId)
        if (
          !journal ||
          !record ||
          !item ||
          (item.body.kind === 'status' && item.body.presentation === 'work-request-draft') ||
          requestContentKey(item) !== observation.contentKey
        ) {
          throw new Error('Request is missing or its contents changed; reload this same request.')
        }
        if (observation.event === 'result-confirmed' || observation.event === 'answered') {
          let answered = journalRequestContent(item)?.answered === true
          if (observation.event === 'result-confirmed' && !answered) {
            const frame = await readAgentSessionHistoryFrame(
              journal,
              { sessionId, direction: 'tail', limit: 1000 },
              { scope: 'own-agent', acceptedUnopened: true }
            )
            answered = requestLifecycle(item, frame.result.page.items)?.answered === true
          }
          const evidence = observation.evidenceItemId
            ? await journal.reads.item(observation.evidenceItemId)
            : null
          if (
            (observation.event === 'result-confirmed' && !answered) ||
            !evidence ||
            evidence.sequence <= item.sequence ||
            !(
              (observation.event === 'result-confirmed' &&
                evidence.body.kind === 'tool-call' &&
                evidence.body.state === 'completed') ||
              (evidence.body.kind === 'message' && evidence.body.role === 'user')
            )
          ) {
            throw new Error(
              'Result confirmation requires this request answer and subsequent user or completed-tool evidence.'
            )
          }
        }
        const at = Date.now()
        const event: RequestDeliveryEvent = { ...observation, requestId: itemId, at }
        const key = createHash('sha256')
          .update(JSON.stringify([itemId, observation]))
          .digest('hex')
        const identity = { provider: 'orca' as const, clientMessageId: `request-delivery:${key}` }
        const existing = await journal.reads.item(agentJournalItemKey(identity))
        if (existing) {
          return { recorded: true as const }
        }
        await journal.appendItem(
          identity,
          {
            kind: 'status',
            presentation: REQUEST_DELIVERY_PRESENTATION,
            text: JSON.stringify(event)
          },
          {
            fence: record.lease.runtimeFence,
            observedAt: at,
            turnScope: item.turnScope ?? { kind: 'thread' }
          }
        )
        return { recorded: true as const }
      })
    }
  }
}
