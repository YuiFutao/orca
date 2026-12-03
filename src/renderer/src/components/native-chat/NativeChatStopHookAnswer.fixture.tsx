import { defineFixture } from '../../component-fixtures/component-fixture'
import { NativeChatMessageList } from './NativeChatMessageList'
import type { NativeChatLiveSession } from './use-native-chat-live-session'

const body =
  'テスターへの依頼文\n\n1. 説明書を見てインストールしてください。\n2. 変更した設定が残っているか確認してください。\n3. 結果を報告してください。未実施の項目も記入してください。'

function Reply({ retained }: { retained: boolean }) {
  const session: NativeChatLiveSession = {
    messages: [
      {
        id: 'prompt',
        role: 'user',
        timestamp: 1000,
        source: 'transcript',
        blocks: [{ type: 'text', text: 'テスト依頼の内容を固めてください。' }]
      },
      {
        id: 'work',
        role: 'assistant',
        timestamp: 1100,
        source: 'transcript',
        blocks: [{ type: 'text', text: '依頼内容を整理します。' }]
      },
      {
        id: 'body',
        role: 'assistant',
        timestamp: 2000,
        source: 'transcript',
        blocks: [
          { type: 'text', text: body, ...(retained ? { presentation: 'final-answer' } : {}) }
        ]
      },
      {
        id: 'followup',
        role: 'assistant',
        timestamp: 34000,
        source: 'transcript',
        blocks: [
          {
            type: 'text',
            text: '依頼は完了しています。',
            ...(retained ? { presentation: 'final-answer' } : {})
          }
        ]
      }
    ],
    status: 'ready',
    sessionId: 'stop-repro',
    agent: 'codex',
    hasMore: false,
    loadingEarlier: false,
    olderHistoryGeneration: 0,
    loadEarlier: async () => 'exhausted',
    readPhase: 'ready'
  }
  return (
    <div style={{ height: 700 }}>
      <NativeChatMessageList
        session={session}
        isWorking={false}
        expandSignal={false}
        settledTurns={new Map([['prompt', { startedAt: 1000, workedSeconds: 33 }]])}
      />
    </div>
  )
}

export const before = defineFixture({ width: 960, render: () => <Reply retained={false} /> })
export const after = defineFixture({ width: 960, render: () => <Reply retained /> })
