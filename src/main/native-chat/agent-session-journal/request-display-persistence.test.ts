import { saveStructuredWorkRequest } from '../agent-session-wire/operations/structured-agent-work-request'
import {
  readStructuredRequestObservations,
  readStructuredRequestSavedAt
} from '../agent-session-wire/operations/structured-agent-request-observations'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { codexProviderHandle } from '../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle-encoding'
import { createTrackedJournalOpener } from './store-lifecycle/journal-host-database-test-support'
import {
  REQUEST_DELIVERY_PRESENTATION,
  requestContentKey,
  requestLifecycle
} from '../../../shared/agent-session/requests/prompts/agent-request-lifecycle'

it('keeps a pending request and its display receipt across journal close and reopen without inventing an answer', async () => {
  const journals = createTrackedJournalOpener()
  const root = await mkdtemp(join(tmpdir(), 'orca-request-display-'))
  try {
    const options = {
      identity: {
        sessionId: 'chat',
        workspaceId: 'workspace',
        hostId: 'local',
        agent: 'codex',
        providerHandle: codexProviderHandle('thread')
      },
      stateDirectory: root
    }
    const first = await journals.open(options)
    const saved = await first.appendItem(
      { provider: 'orca', clientMessageId: 'request' },
      {
        kind: 'question',
        question: 'Purpose and operation. Select the recorded result.',
        options: [{ id: 'done', label: 'Operation done', description: 'AI verifies the result.' }],
        resolution: { state: 'pending', selectedOptionId: null, resolvedAt: null, resolvedBy: null }
      },
      { fence: 1, turnScope: { kind: 'thread' } }
    )
    const request = (await first.reads.item(saved.itemId))!
    await first.appendItem(
      { provider: 'orca', clientMessageId: 'display' },
      {
        kind: 'status',
        presentation: REQUEST_DELIVERY_PRESENTATION,
        text: JSON.stringify({
          requestId: saved.itemId,
          contentKey: requestContentKey(request),
          event: 'displayed',
          at: 10
        })
      },
      { fence: 1, turnScope: { kind: 'thread' } }
    )
    await first.close()
    const reopened = await journals.open({ ...options, keptWriter: true })
    const frame = await reopened.history({ direction: 'tail' })
    expect(frame.result.ok).toBe(true)
    if (!frame.result.ok) {
      return
    }
    const restored = frame.result.page.items.find((item) => item.itemId === saved.itemId)!
    expect(restored.body).toEqual(request.body)
    expect(requestLifecycle(restored, frame.result.page.items)).toEqual({
      requestId: saved.itemId,
      created: true,
      display: 'displayed',
      answered: false,
      resultConfirmed: false
    })
    const draft = await saveStructuredWorkRequest(reopened, 'chat', 1, {
      requestId: 'stable',
      kind: 'operation',
      operation: 'Perform this operation.'
    })
    expect(draft.state).toBe('draft')
    expect(draft.requestRecord).toBeNull()
    expect(draft.missing).toEqual(['purpose', 'findings', 'choices'])
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1800000000000)
    const repaired = await saveStructuredWorkRequest(reopened, 'chat', 1, {
      requestId: draft.requestId,
      expectedRevision: draft.revision,
      kind: 'operation',
      purpose: 'Verify the recording.',
      findings: 'Configuration was checked.',
      operation: 'Select the test button once.',
      choices: [{ label: 'Done', description: 'AI verifies the stored result.' }]
    })
    clock.mockRestore()
    expect(repaired.requestRecord?.observedAt).toBe(1800000000000)
    expect(
      await readStructuredRequestSavedAt(reopened, (await reopened.reads.item(repaired.itemId))!)
    ).toBe(1800000000000)
    expect(repaired.state).toBe('created')
    expect(repaired.itemId).toBe(draft.itemId)
    expect(repaired.requestRecord?.questions).toEqual([
      {
        question:
          'Verify the recording.\n\nConfiguration was checked.\n\nSelect the test button once.',
        multiSelect: false,
        options: [{ label: 'Done', description: 'AI verifies the stored result.' }]
      }
    ])
    expect(repaired.requestRecord?.contentKey).toBe(
      JSON.stringify(repaired.requestRecord?.questions)
    )
    await reopened.appendItem(
      { provider: 'orca', clientMessageId: 'clarification' },
      { kind: 'message', role: 'user', blocks: [{ type: 'text', text: 'Explain the request.' }] },
      { fence: 1, turnScope: { kind: 'thread' } }
    )
    expect((await reopened.reads.statusState(1)).summary.openAsyncQuestion?.itemId).toBe(
      repaired.itemId
    )
    expect(
      (await reopened.reads.statusState(1)).summary.openAsyncQuestion?.questions?.[0]?.options[0]
        ?.label
    ).toBe('Done')
    const followUp = await saveStructuredWorkRequest(reopened, 'chat', 1, {
      requestId: 'follow-up',
      kind: 'follow-up',
      purpose: 'Check outcome.',
      findings: 'No matching answer.',
      operation: 'Was the operation done?',
      choices: [{ label: 'Done', description: 'Continue.' }],
      followUpTo: repaired.itemId
    })
    expect(followUp.state).toBe('draft')
    expect(followUp.missing).toContain('followUpTo.displayed-and-answered')
    const answeredRequest = (await reopened.reads.item(repaired.itemId))!
    const evidence = await reopened.appendItem(
      { provider: 'orca', clientMessageId: 'actual-answer' },
      { kind: 'message', role: 'user', blocks: [{ type: 'text', text: 'Done' }] },
      { fence: 1, turnScope: { kind: 'thread' } }
    )
    for (const event of ['displayed', 'answered', 'result-confirmed'] as const) {
      await reopened.appendItem(
        { provider: 'orca', clientMessageId: `delivery-${event}` },
        {
          kind: 'status',
          presentation: REQUEST_DELIVERY_PRESENTATION,
          text: JSON.stringify({
            requestId: repaired.itemId,
            contentKey: requestContentKey(answeredRequest),
            event,
            at: 20,
            evidenceItemId: evidence.itemId
          })
        },
        { fence: 1, turnScope: { kind: 'thread' } }
      )
    }
    for (let index = 0; index < 1005; index++) {
      await reopened.appendItem(
        { provider: 'orca', clientMessageId: `later-${index}` },
        { kind: 'status', text: 'Later activity.' },
        { fence: 1, turnScope: { kind: 'thread' } }
      )
    }
    await reopened.close()
    const longConversation = await journals.open({ ...options, keptWriter: true })
    const retainedRequest = (await longConversation.reads.item(repaired.itemId))!
    expect((await longConversation.reads.statusState(1)).summary.openAsyncQuestion).toBeUndefined()
    expect(await readStructuredRequestSavedAt(longConversation, retainedRequest)).toBe(
      repaired.requestRecord?.observedAt
    )
    expect(
      requestLifecycle(
        retainedRequest,
        await readStructuredRequestObservations(longConversation, retainedRequest)
      )
    ).toEqual({
      requestId: repaired.itemId,
      created: true,
      display: 'displayed',
      answered: true,
      resultConfirmed: true
    })
    await expect(
      saveStructuredWorkRequest(longConversation, 'chat', 1, {
        requestId: repaired.requestId,
        expectedRevision: repaired.revision,
        kind: 'operation',
        purpose: 'Changed after answering.',
        findings: 'Original answer must remain binding.',
        operation: 'Select again.',
        choices: [{ label: 'Done', description: 'Continue.' }]
      })
    ).rejects.toThrow('An answered request is immutable')
    const linked = await saveStructuredWorkRequest(longConversation, 'chat', 1, {
      requestId: 'long-follow-up',
      kind: 'follow-up',
      purpose: 'Check the recorded outcome.',
      findings: 'The parent has display and answer evidence.',
      operation: 'Select the result.',
      choices: [{ label: 'Done', description: 'Continue.' }],
      followUpTo: repaired.itemId
    })
    expect(linked.state).toBe('created')
  } finally {
    vi.restoreAllMocks()
    await journals.closeAll()
    await rm(root, { recursive: true, force: true })
  }
})
