import { expect, it } from 'vitest'
import type { AgentJournalRenderItem } from '../../journal/agent-session-journal-types'
import {
  REQUEST_DELIVERY_PRESENTATION,
  requestContentKey,
  requestLifecycle
} from './agent-request-lifecycle'

function question(itemId: string): AgentJournalRenderItem {
  return {
    itemId,
    revision: 1,
    observedAt: 1,
    sequence: 1,
    body: {
      kind: 'question',
      question: 'Purpose, findings, and required operation.',
      options: [{ id: 'yes', label: 'Done', description: 'The operation succeeded.' }],
      resolution: { state: 'pending', selectedOptionId: null, resolvedBy: null, resolvedAt: null }
    }
  }
}

it('keeps display, answer and result separate through serialization and isolates identical questions by occurrence and content', () => {
  const first = question('first')
  const second = question('second')
  const event: AgentJournalRenderItem = {
    itemId: 'receipt',
    revision: 1,
    observedAt: 2,
    sequence: 2,
    body: {
      kind: 'status',
      presentation: REQUEST_DELIVERY_PRESENTATION,
      text: JSON.stringify({
        requestId: 'first',
        contentKey: requestContentKey(first),
        event: 'displayed',
        at: 2
      })
    }
  }
  const restored: AgentJournalRenderItem[] = JSON.parse(JSON.stringify([first, second, event]))
  expect(requestLifecycle(restored[0]!, restored)).toEqual({
    requestId: 'first',
    created: true,
    display: 'displayed',
    answered: false,
    resultConfirmed: false
  })
  expect(requestLifecycle(second, restored)?.display).toBe('unknown')
  const revised = question('first')
  if (revised.body.kind === 'question') {
    revised.body.question = 'Different operation.'
  }
  expect(requestLifecycle(revised, restored)?.display).toBe('unknown')
  const failed: AgentJournalRenderItem = {
    ...event,
    body: {
      kind: 'status',
      presentation: REQUEST_DELIVERY_PRESENTATION,
      text: JSON.stringify({
        requestId: 'second',
        contentKey: requestContentKey(second),
        event: 'display-failed',
        at: 3
      })
    }
  }
  expect(requestLifecycle(second, [failed])?.display).toBe('failed')
  expect(requestLifecycle(second, [failed])?.answered).toBe(false)
})
