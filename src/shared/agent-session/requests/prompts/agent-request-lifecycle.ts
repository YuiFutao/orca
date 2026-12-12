import type { AgentJournalRenderItem } from '../../journal/agent-session-journal-types'
import { agentSessionPromptQuestions } from './agent-session-question-answer'
import { parseCodexAsyncQuestionsInput } from '../../../native-chat/input/questions/codex-async-question-input'

export const REQUEST_DELIVERY_PRESENTATION = 'request-delivery'
export type RequestObservation = 'displayed' | 'display-failed' | 'answered' | 'result-confirmed'
export type RequestDeliveryEvent = {
  requestId: string
  contentKey: string
  event: RequestObservation
  at: number
  evidenceItemId?: string
}

export function journalRequestContent(item: AgentJournalRenderItem) {
  const body = item.body
  if (body.kind === 'status' && body.presentation === 'work-request-draft') {
    return { questions: [], answered: false }
  }
  if (body.kind === 'question') {
    return {
      questions: agentSessionPromptQuestions(body),
      answered: body.resolution.state === 'resolved'
    }
  }
  if (body.kind === 'message' && body.role === 'assistant') {
    for (const block of body.blocks) {
      if (block.type === 'tool-call' && block.name === 'request_user_input_async') {
        const prompt = parseCodexAsyncQuestionsInput(block.input)
        if (prompt) {
          return { questions: prompt.questions, answered: false }
        }
      }
    }
  }
  if (body.kind === 'tool-call' && body.name === 'request_user_input_async') {
    const prompt = parseCodexAsyncQuestionsInput(body.input)
    if (prompt) {
      return { questions: prompt.questions, answered: false }
    }
  }
  return null
}

export function requestContentKey(item: AgentJournalRenderItem): string | null {
  const request = journalRequestContent(item)
  return request ? JSON.stringify(request.questions) : null
}

export function readRequestDeliveryEvent(
  item: AgentJournalRenderItem
): RequestDeliveryEvent | null {
  if (item.body.kind !== 'status' || item.body.presentation !== REQUEST_DELIVERY_PRESENTATION) {
    return null
  }
  try {
    const value: unknown = JSON.parse(item.body.text)
    if (!value || typeof value !== 'object') {
      return null
    }
    if (
      !('requestId' in value) ||
      typeof value.requestId !== 'string' ||
      !('contentKey' in value) ||
      typeof value.contentKey !== 'string' ||
      !('at' in value) ||
      typeof value.at !== 'number' ||
      !Number.isFinite(value.at) ||
      !('event' in value) ||
      !(
        value.event === 'displayed' ||
        value.event === 'display-failed' ||
        value.event === 'answered' ||
        value.event === 'result-confirmed'
      )
    ) {
      return null
    }
    return {
      requestId: value.requestId,
      contentKey: value.contentKey,
      at: value.at,
      event: value.event,
      ...('evidenceItemId' in value && typeof value.evidenceItemId === 'string'
        ? { evidenceItemId: value.evidenceItemId }
        : {})
    }
  } catch {
    return null
  }
}

/** Absence of display evidence stays unknown; display is never a read or an operation. */
export function requestLifecycle(
  item: AgentJournalRenderItem,
  observations: readonly AgentJournalRenderItem[]
) {
  const request = journalRequestContent(item)
  if (!request) {
    return null
  }
  const contentKey = requestContentKey(item)
  const events = observations.flatMap((row) => {
    const event = readRequestDeliveryEvent(row)
    return event?.requestId === item.itemId && event.contentKey === contentKey ? [event] : []
  })
  const answered =
    request.answered ||
    events.some((event) => event.event === 'answered' && event.evidenceItemId !== undefined)
  const displayed = events.some((event) => event.event === 'displayed')
  return {
    requestId: item.itemId,
    created: true,
    display: displayed
      ? ('displayed' as const)
      : events.some((event) => event.event === 'display-failed')
        ? ('failed' as const)
        : ('unknown' as const),
    answered,
    resultConfirmed:
      answered &&
      events.some(
        (event) => event.event === 'result-confirmed' && event.evidenceItemId !== undefined
      )
  }
}
