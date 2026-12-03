import { describe, expect, it } from 'vitest'
import {
  nativeChatTurnFold,
  nativeChatTurnFoldRow
} from '../../shared/native-chat/transcript/native-chat-turn-fold'
import type { NativeChatMessage } from '../../shared/native-chat/native-chat-types'
import {
  codexItemBody,
  codexStreamingJournalItem,
  type CodexThreadItem
} from './codex-structured-item-translation'

describe('Codex final answer identity', () => {
  it('keeps the delivered document and post-hook answer visible after persistence and default folding', () => {
    const texts = [
      '依頼内容を整理します。',
      '変更した設定が残っているか確認してください。',
      '依頼は完了しています。'
    ]
    const messages: NativeChatMessage[] = texts.map((text, index) => {
      const body = codexItemBody({
        type: 'agentMessage',
        id: String(index),
        text,
        phase: index === 0 ? 'commentary' : 'final_answer'
      })
      if (body?.kind !== 'message') {
        throw new Error('Expected translated message')
      }
      return JSON.parse(
        JSON.stringify({
          id: String(index),
          source: 'transcript',
          timestamp: index,
          role: body.role,
          blocks: body.blocks
        })
      )
    })
    const { foldedRows } = nativeChatTurnFold({
      rows: messages.map((message) => nativeChatTurnFoldRow(message, 'turn', false)),
      settledTurnKeys: new Set(['turn']),
      expandedTurnKeys: new Set()
    })
    expect([...foldedRows]).toEqual([0])
    expect(
      messages.filter((_, index) => !foldedRows.has(index)).map((message) => message.blocks[0])
    ).toEqual([
      { type: 'text', text: texts[1], presentation: 'final-answer' },
      { type: 'text', text: texts[2], presentation: 'final-answer' }
    ])
  })

  it.each(['final_answer', 'commentary', undefined])(
    'preserves phase %s in live and restored messages',
    (phase) => {
      const item: CodexThreadItem = { type: 'agentMessage', id: 'answer', text: '本文', phase }
      const expected = phase === 'final_answer' ? { presentation: 'final-answer' } : {}
      expect(codexItemBody(item)).toEqual({
        kind: 'message',
        role: 'assistant',
        blocks: [{ type: 'text', text: '本文', ...expected }]
      })
      expect(codexStreamingJournalItem(item, '本文').body).toEqual(codexItemBody(item))
    }
  )
})
