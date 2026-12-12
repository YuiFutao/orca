import { isClaudeNarrationSignature } from './claude-narration-signature'
import { describe, expect, it } from 'vitest'
import { readClaudeMessageEnvelope } from './claude-structured-item-translation'
import { createClaudeStreamedThinking } from './claude-streamed-thinking'
import {
  codexItemBody,
  codexStreamingJournalItem
} from '../../../codex/structured/items/codex-structured-item-translation'
import {
  nativeChatTurnFold,
  nativeChatTurnFoldRow
} from '../../../../shared/native-chat/transcript/folding/native-chat-turn-fold'
import type { NativeChatMessage } from '../../../../shared/native-chat/native-chat-types'

describe('hidden request incident replay', () => {
  it('separates marked narration from private reasoning on saved-frame replay', () => {
    const thinking = createClaudeStreamedThinking({
      sink: {
        appendItem: () => {
          throw new Error('Unexpected streamed write')
        },
        appendTombstone: () => {
          throw new Error('Unexpected tombstone')
        },
        publish: () => {}
      },
      producer: {
        linkageFor: () => ({ kind: 'linked', linkage: {} }),
        settledLinkageFor: () => ({ kind: 'linked', linkage: {} })
      },
      turnScope: () => ({ kind: 'thread' })
    })
    const envelope = readClaudeMessageEnvelope({
      type: 'assistant',
      session_id: 'session',
      uuid: 'saved',
      narration_block_indexes: [1],
      message: {
        role: 'assistant',
        id: 'message',
        content: [
          { type: 'thinking', thinking: 'Private deliberation.' },
          { type: 'thinking', thinking: 'Open the test page and select the reward once.' }
        ]
      }
    })!
    const finals = thinking.finalize(envelope, 100)
    expect(finals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          body: expect.objectContaining({
            role: 'reasoning',
            blocks: [expect.objectContaining({ text: 'Private deliberation.' })]
          })
        }),
        expect.objectContaining({
          body: expect.objectContaining({
            role: 'assistant',
            blocks: [
              expect.objectContaining({ text: 'Open the test page and select the reward once.' })
            ]
          })
        })
      ])
    )
    expect(finals).toHaveLength(2)
    thinking.dispose()
  })

  it('retains both explicit Codex answers across intervening work with the fold closed', () => {
    const first = codexItemBody({
      id: 'first',
      type: 'agentMessage',
      phase: 'final_answer',
      text: 'Required operation and purpose.'
    })!
    const second = codexStreamingJournalItem(
      { id: 'second', type: 'agentMessage', phase: 'final_answer' },
      'Result after send-back.'
    ).body!
    expect(first.kind).toBe('message')
    expect(second.kind).toBe('message')
    if (first.kind !== 'message' || second.kind !== 'message') {
      return
    }
    const messages: NativeChatMessage[] = [
      {
        id: 'first',
        role: 'assistant',
        blocks: first.blocks,
        source: 'transcript',
        timestamp: null
      },
      {
        id: 'work',
        role: 'tool',
        blocks: [{ type: 'tool-result', output: 'Stop sent back; checking.' }],
        source: 'transcript',
        timestamp: null
      },
      {
        id: 'second',
        role: 'assistant',
        blocks: second.blocks,
        source: 'transcript',
        timestamp: null
      }
    ]
    const fold = nativeChatTurnFold({
      rows: messages.map((message) => nativeChatTurnFoldRow(message, 'turn', undefined)),
      settledTurnKeys: new Set(['turn']),
      expandedTurnKeys: new Set()
    })
    expect([...fold.foldedRows]).toEqual([1])
  })
})

it('reads only the explicit signature metadata enum and leaves malformed or unmarked reasoning private', () => {
  const field = (tag: number, value: Buffer): Buffer =>
    Buffer.concat([Buffer.from([tag, value.length]), value])
  const signature = field(18, field(10, field(66, Buffer.from('narration')))).toString('base64')
  expect(isClaudeNarrationSignature(signature)).toBe(true)
  expect(isClaudeNarrationSignature(Buffer.from('narration').toString('base64'))).toBe(false)
  expect(
    isClaudeNarrationSignature(
      field(18, field(10, field(74, Buffer.from('narration')))).toString('base64')
    )
  ).toBe(false)
  expect(isClaudeNarrationSignature(signature.slice(0, -4))).toBe(false)
  const envelope = readClaudeMessageEnvelope({
    type: 'assistant',
    session_id: 'saved',
    uuid: 'u',
    message: {
      role: 'assistant',
      content: [{ type: 'thinking', thinking: 'Operation request.', signature }]
    }
  })!
  expect(envelope.narrationBlockIndexes).toEqual([0])
})
