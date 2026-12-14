import { expect, it } from 'vitest'
import type { AgentJournalRenderItem } from '../../journal/agent-session-journal-types'
import { projectStructuredItemsToNativeChat } from '../../view/structured-agent-session-projection'
import {
  newestOpenStructuredAgentSessionAsyncQuestion,
  shownStructuredAgentSessionAsyncQuestions
} from '../../view/structured-agent-session-async-questions'
import { scanPendingAsks } from '../../../native-chat/input/native-chat-ask'
import { requestContentKey } from './agent-request-lifecycle'

it('keeps a repaired work request pending across clarification messages until its matching answer is recorded', () => {
  const request: AgentJournalRenderItem = {
    itemId: 'orca:work-request%3Astable',
    revision: 3,
    sequence: 1,
    observedAt: 10,
    body: {
      kind: 'message',
      role: 'assistant',
      blocks: [
        {
          type: 'tool-call',
          name: 'request_user_input_async',
          callId: 'stable',
          input: { questions: [{ title: 'Updated request.', options: ['Done', 'Missing'] }] }
        }
      ]
    }
  }
  const clarification: AgentJournalRenderItem = {
    itemId: 'orca:clarification',
    revision: 1,
    sequence: 2,
    observedAt: 20,
    body: {
      kind: 'message',
      role: 'user',
      blocks: [{ type: 'text', text: 'What does that mean?' }]
    }
  }
  const saved: AgentJournalRenderItem = {
    itemId: 'orca:revision',
    revision: 1,
    sequence: 3,
    observedAt: 30,
    body: { kind: 'status', presentation: 'work-request-saved', text: 'internal save receipt' }
  }
  const items = [request, clarification, saved]
  expect(
    scanPendingAsks(projectStructuredItemsToNativeChat(items)).contributors.map(
      (x) => x.sourceRowId
    )
  ).toEqual([request.itemId])
  expect(newestOpenStructuredAgentSessionAsyncQuestion(items, [])?.itemId).toBe(request.itemId)
  const awaiting = newestOpenStructuredAgentSessionAsyncQuestion(items, [])!
  const recovered = shownStructuredAgentSessionAsyncQuestions(
    [],
    projectStructuredItemsToNativeChat([clarification]),
    { awaiting }
  )
  expect(recovered[0]?.questions[0]?.options.map((option) => option.label)).toEqual([
    'Done',
    'Missing'
  ])
  expect(awaiting.contentKey).toBe(requestContentKey(request))
  expect(projectStructuredItemsToNativeChat(items).some((x) => x.id === saved.itemId)).toBe(false)
  const actualAnswer: AgentJournalRenderItem = {
    itemId: 'orca:actual-answer',
    revision: 1,
    sequence: 4,
    observedAt: 40,
    body: {
      kind: 'message',
      role: 'user',
      blocks: [{ type: 'text', text: '> Updated request.\n\nDone' }]
    }
  }
  items.push(actualAnswer)
  expect(scanPendingAsks(projectStructuredItemsToNativeChat(items)).contributors).toHaveLength(1)
  const answered: AgentJournalRenderItem = {
    itemId: 'orca:answer-event',
    revision: 1,
    sequence: 5,
    observedAt: 50,
    body: {
      kind: 'status',
      presentation: 'request-delivery',
      text: JSON.stringify({
        requestId: request.itemId,
        contentKey: 'old content',
        event: 'answered',
        at: 40,
        evidenceItemId: actualAnswer.itemId
      })
    }
  }
  expect(
    scanPendingAsks(projectStructuredItemsToNativeChat([...items, answered])).contributors
  ).toHaveLength(1)
  answered.body = {
    kind: 'status',
    presentation: 'request-delivery',
    text: JSON.stringify({
      requestId: request.itemId,
      contentKey: requestContentKey(request),
      event: 'answered',
      at: 40,
      evidenceItemId: actualAnswer.itemId
    })
  }
  expect(
    scanPendingAsks(projectStructuredItemsToNativeChat([...items, answered])).contributors
  ).toHaveLength(0)
  expect(newestOpenStructuredAgentSessionAsyncQuestion([...items, answered], [])).toBeUndefined()
  const ordinary = { ...request, itemId: 'codex:ordinary' }
  expect(
    scanPendingAsks(projectStructuredItemsToNativeChat([ordinary, clarification])).contributors
  ).toHaveLength(0)
})
