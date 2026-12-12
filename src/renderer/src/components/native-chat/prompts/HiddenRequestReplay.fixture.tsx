import { useRef } from 'react'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { NativeChatStructuredPromptCard } from './NativeChatStructuredPromptCard'
import { NativeChatResolutionReceipt } from './NativeChatResolutionReceipt'
import type { StructuredPromptItem } from '../../../../../shared/agent-session/view/structured-agent-session-message-projection'
import { nativeChatAppearanceStyle } from '../appearance/native-chat-appearance-style'

const prompt: StructuredPromptItem = {
  itemId: 'replay-request',
  revision: 1,
  sequence: 1,
  observedAt: 1,
  body: {
    kind: 'question',
    question:
      '目的：試験ページの操作が記録されるか確かめます。確認結果：設定ファイルの内容は確認できました。\n\n操作：試験ページを開き、試験用ボタンを1回押してください。結果を以下から選択してください。',
    options: [
      { id: 'done', label: '1. 操作できた', description: 'AIが記録結果を確認します。' },
      {
        id: 'failed',
        label: '2. 操作できない',
        description: 'AIが同じ依頼の内容と表示を調べます。'
      }
    ],
    resolution: { state: 'pending', selectedOptionId: null, resolvedAt: null, resolvedBy: null }
  }
}

function Replay({ hideDock = false }: { hideDock?: boolean }) {
  const answerInputRef = useRef<HTMLTextAreaElement>(null)
  return (
    <div
      data-native-chat-root="true"
      className="native-chat-appearance relative space-y-4 bg-chat-canvas p-4"
      style={{ ...nativeChatAppearanceStyle({}), ...(hideDock ? { height: 640 } : {}) }}
    >
      {prompt.body.kind === 'question' ? <NativeChatResolutionReceipt body={prompt.body} /> : null}
      {hideDock ? (
        <style>{'[data-hidden-replay] [data-native-chat-question-card] { display: none; }'}</style>
      ) : null}
      <div data-hidden-replay>
        <NativeChatStructuredPromptCard
          prompt={prompt}
          promptResponse={{ holds: () => false, respond: async () => null }}
          onCancel={() => {}}
          shouldFocus={false}
          answerInputRef={answerInputRef}
        />
      </div>
    </div>
  )
}

export const foldedHistory = defineFixture({ width: 640, render: () => <Replay /> })
export const missingButtons = defineFixture({
  width: 640,
  render: () => <Replay hideDock />,
  interact: async (frame) => {
    await new Promise((resolve) => setTimeout(resolve, 1800))
    if (
      !frame.querySelector(
        '[data-native-chat-request-delivery].absolute [data-native-chat-question-card]'
      )
    ) {
      throw new Error(
        JSON.stringify({
          visibility: frame.ownerDocument.visibilityState,
          boundary: frame.querySelector('[data-native-chat-request-delivery]')?.className
        })
      )
    }
  }
})
