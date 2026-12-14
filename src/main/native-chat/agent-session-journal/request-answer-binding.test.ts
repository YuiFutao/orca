import { expect, it } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createTrackedJournalOpener } from './store-lifecycle/journal-host-database-test-support'
import { codexProviderHandle } from '../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle-encoding'
import { createStructuredRequestRecords } from '../agent-session-wire/host/structured-agent-request-records'

it('binds answers to the current saved request across repair, unrelated replies and journal reopen', async () => {
  const journals = createTrackedJournalOpener()
  const root = await mkdtemp(join(tmpdir(), 'orca-answer-binding-'))
  const options = {
    identity: {
      sessionId: 'chat',
      workspaceId: 'workspace',
      hostId: 'local',
      agent: 'codex' as const,
      providerHandle: codexProviderHandle('thread')
    },
    stateDirectory: root
  }
  let journal = await journals.open(options)
  type Context = ReturnType<Parameters<typeof createStructuredRequestRecords>[0]>
  const records = createStructuredRequestRecords(
    () =>
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: request records only read this fixture's lease and real journal.
      ({
        deps: { store: { getRecord: () => ({ lease: { runtimeFence: 1 } }) } },
        sessions: new Map([['chat', { journal }]]),
        serialize: async <T>(_id: string, task: () => Promise<T>) => task(),
        conversation: async () => ({ journal })
      }) as unknown as Context
  )
  const draft = {
    requestId: 'stable',
    kind: 'operation' as const,
    purpose: 'Purpose.',
    findings: 'Checked.',
    operation: 'Choose.',
    choices: [
      { label: 'Done', description: 'Verify.' },
      { label: 'Refuse', description: 'Stop.' }
    ]
  }
  const append = (id: string, text: string) =>
    journal.appendItem(
      { provider: 'orca', clientMessageId: id },
      { kind: 'message', role: 'user', blocks: [{ type: 'text', text }] },
      { fence: 1, turnScope: { kind: 'thread' } }
    )
  try {
    const first = await records.upsertWorkRequest('chat', draft)
    const oldAnswer = await append('old-answer', '> Purpose. Checked. Choose.\n\nDone')
    const revised = await records.upsertWorkRequest('chat', {
      ...draft,
      expectedRevision: first.revision,
      operation: 'Choose the revised result.'
    })
    const contentKey = revised.requestRecord!.contentKey!
    const observe = (event: 'displayed' | 'display-failed' | 'answered', evidenceItemId?: string) =>
      records.recordRequestObservation('chat', revised.itemId, {
        contentKey,
        event,
        ...(evidenceItemId ? { evidenceItemId } : {})
      })
    await observe('display-failed')
    expect((await records.requestLifecycle('chat', revised.itemId))?.lifecycle?.display).toBe(
      'failed'
    )
    await observe('displayed')
    await expect(observe('answered', oldAnswer.itemId)).rejects.toThrow()
    const unrelated = await append('explain', 'Explain this request.')
    await expect(observe('answered', unrelated.itemId)).rejects.toThrow()
    const other = await records.upsertWorkRequest('chat', {
      ...draft,
      requestId: 'other',
      purpose: 'Other purpose.'
    })
    const otherAnswer = await append('other-answer', '> Other purpose. Checked. Choose.\n\nDone')
    await records.recordRequestObservation('chat', other.itemId, {
      contentKey: other.requestRecord!.contentKey!,
      event: 'displayed'
    })
    await records.recordRequestObservation('chat', other.itemId, {
      contentKey: other.requestRecord!.contentKey!,
      event: 'answered',
      evidenceItemId: otherAnswer.itemId
    })
    await expect(observe('answered', otherAnswer.itemId)).rejects.toThrow()
    expect((await journal.reads.statusState(1)).summary.openAsyncQuestion?.itemId).toBe(
      revised.itemId
    )
    for (let index = 0; index < 1005; index++) {
      await journal.appendItem(
        { provider: 'orca', clientMessageId: `later:${index}` },
        { kind: 'status', text: 'Later activity.' },
        { fence: 1, turnScope: { kind: 'thread' } }
      )
    }
    await journal.close()
    journal = await journals.open({ ...options, keptWriter: true })
    const state = await records.requestLifecycle('chat', revised.itemId)
    expect(state?.observedAt).toBe(revised.requestRecord!.observedAt)
    expect(state?.contentKey).toBe(contentKey)
    const answer = await append(
      'actual-answer',
      '> Purpose. Checked. Choose the revised result.\n\nRefuse'
    )
    await observe('answered', answer.itemId)
    const completed = await records.requestLifecycle('chat', revised.itemId)
    expect(completed?.lifecycle).toMatchObject({
      display: 'displayed',
      answered: true,
      resultConfirmed: false
    })
    expect(completed?.answerEvidence?.text).toBe(
      '> Purpose. Checked. Choose the revised result.\n\nRefuse'
    )
    expect((await journal.reads.statusState(1)).summary.openAsyncQuestion).toBeUndefined()
  } finally {
    await journals.closeAll()
    await rm(root, { recursive: true, force: true })
  }
})
