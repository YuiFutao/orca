import { useEffect, useRef, useState } from 'react'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { NativeChatStructuredAsyncQuestion } from './NativeChatStructuredAsyncQuestion'
import { projectStructuredItemsToNativeChat } from '../../../../../shared/agent-session/view/structured-agent-session-projection'
import type { AgentJournalRenderItem } from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import { requestContentKey } from '../../../../../shared/agent-session/requests/prompts/agent-request-lifecycle'

function request(revision: number): AgentJournalRenderItem {
  return {
    itemId: 'orca:work-request%3Ajourney',
    sequence: 1,
    revision,
    observedAt: revision,
    body: {
      kind: 'message',
      role: 'assistant',
      blocks: [
        {
          type: 'tool-call',
          name: 'request_user_input_async',
          callId: 'journey',
          input: {
            questions: [
              {
                title: `目的：検証 ${revision}。\n\n確認結果：保存済み。\n\n操作：結果を選択してください。`,
                options: [
                  { label: '1. 完了', description: '記録を確認します。' },
                  { label: '2. 拒否', description: '実行を止めます。' }
                ]
              }
            ]
          }
        }
      ]
    }
  }
}

function Journey({ rejectFirst = false }: { rejectFirst?: boolean }) {
  const [revision, setRevision] = useState(1)
  const [outside, setOutside] = useState(false)
  const [clarified, setClarified] = useState(false)
  const [sent, setSent] = useState('')
  const [sending, setSending] = useState(false)
  const [answered, setAnswered] = useState(false)
  const [skipped, setSkipped] = useState(false)
  const attempts = useRef(0)
  useEffect(() => {
    const observe = () => setAnswered(true)
    document.addEventListener('fixture-request-answer', observe)
    return () => document.removeEventListener('fixture-request-answer', observe)
  }, [])
  const item = request(revision)
  const items: AgentJournalRenderItem[] = outside ? [] : [item]
  if (clarified) {
    items.push({
      itemId: 'clarification',
      revision: 1,
      sequence: 2,
      observedAt: 3,
      body: {
        kind: 'message',
        role: 'user',
        blocks: [{ type: 'text', text: '説明してください。' }]
      }
    })
  }
  return (
    <div data-native-chat-root className="relative h-[700px] bg-chat-canvas p-4">
      <button onClick={() => setClarified(true)}>説明を追加</button>
      <button onClick={() => setRevision(2)}>同IDを更新</button>
      <button onClick={() => setOutside(true)}>履歴外へ</button>
      <output data-sent>{sent}</output>
      {skipped ? <p data-skipped>スキップ済み。返答記録なし。</p> : null}
      {answered ? (
        <p data-completed>返答記録済み。表示・返答・操作結果は別々です。</p>
      ) : (
        <NativeChatStructuredAsyncQuestion
          paneKey="journey"
          sourceKey="journey"
          sourceScope="journey"
          session={{ messages: projectStructuredItemsToNativeChat(items), readPhase: 'ready' }}
          delivery={{ target: { kind: 'local' }, sessionId: 'fixture', items }}
          skip={{
            awaiting: {
              itemId: item.itemId,
              text: 'Saved request',
              contentKey: requestContentKey(item)!,
              questions: [
                {
                  question: `目的：検証 ${revision}。\n\n確認結果：保存済み。\n\n操作：結果を選択してください。`,
                  multiSelect: false,
                  options: [
                    { label: '1. 完了', description: '記録を確認します。' },
                    { label: '2. 拒否', description: '実行を止めます。' }
                  ]
                }
              ]
            },
            skippedThrough: skipped ? item.itemId : undefined,
            save: async () => setSkipped(true)
          }}
          send={(text, _attachments, options) => {
            if (sending) {
              return false
            }
            attempts.current++
            if (rejectFirst && attempts.current === 1) {
              return false
            }
            setSending(true)
            options?.onCreated?.('fixture-answer')
            setSent(text)
            setTimeout(() => {
              options?.onSettled?.('recorded')
              setSending(false)
            }, 120)
            return true
          }}
        />
      )}
    </div>
  )
}

const setup = () => {
  window.api.runtime.call = async ({ params }) => {
    if (params && typeof params === 'object' && 'event' in params && params.event === 'answered') {
      document.dispatchEvent(new Event('fixture-request-answer'))
    }
    return {
      id: 'fixture',
      ok: true,
      result: { recorded: true },
      _meta: { runtimeId: 'fixture' }
    }
  }
}

export const repairOutsideHistory = defineFixture({
  width: 640,
  setup,
  render: () => <Journey />,
  interact: async (frame) => {
    const wait = () => new Promise((resolve) => setTimeout(resolve, 350))
    const click = (text: string) => {
      const button = [...frame.querySelectorAll('button')].find((b) =>
        b.textContent?.includes(text)
      )
      if (!button) {
        throw new Error(`Missing control: ${text}`)
      }
      button.click()
    }
    click('説明を追加')
    await wait()
    if (!frame.textContent?.includes('目的：検証 1')) {
      throw new Error('Clarification lost the request')
    }
    click('同IDを更新')
    await wait()
    if (
      !frame.textContent?.includes('目的：検証 2') ||
      frame.textContent.includes('目的：検証 1')
    ) {
      throw new Error('Same-ID repair is stale')
    }
    click('履歴外へ')
    await wait()
    if (!frame.textContent?.includes('2. 拒否')) {
      throw new Error('Outside-history restore lost choices')
    }
    click('2. 拒否')
    await new Promise((resolve) => setTimeout(resolve, 900))
    if (
      !frame
        .querySelector('[data-sent]')
        ?.textContent?.includes(
          '> 目的：検証 2。 確認結果：保存済み。 操作：結果を選択してください。\n\n2. 拒否'
        )
    ) {
      throw new Error('Answer used stale text or choices')
    }
    if (
      !frame.querySelector('[data-completed]') ||
      frame.querySelector('[data-native-chat-question-card]')
    ) {
      throw new Error('Answer did not settle the card')
    }
  }
})

export const skippedWithoutAnswer = defineFixture({
  width: 640,
  setup,
  render: () => <Journey />,
  interact: async (frame) => {
    const skip = [...frame.querySelectorAll('button')].find((button) =>
      /スキップ|Skip/.test(button.textContent ?? '')
    )
    if (!skip) {
      throw new Error('Skip is missing')
    }
    skip.click()
    await new Promise((resolve) => setTimeout(resolve, 350))
    if (!frame.querySelector('[data-skipped]') || frame.querySelector('[data-sent]')?.textContent) {
      throw new Error('Skip became an answer')
    }
  }
})

export const returnedSendCanRetry = defineFixture({
  width: 640,
  setup,
  render: () => <Journey rejectFirst />,
  interact: async (frame) => {
    const pick = () => {
      const button = [...frame.querySelectorAll('button')].find((candidate) =>
        candidate.textContent?.includes('2. 拒否')
      )
      if (!button || button.disabled) {
        throw new Error('Returned answer cannot be retried')
      }
      button.click()
    }
    pick()
    await new Promise((resolve) => setTimeout(resolve, 500))
    if (frame.querySelector('[data-sent]')?.textContent) {
      throw new Error('Rejected send was recorded')
    }
    const retry = [...frame.querySelectorAll('button')].find((button) =>
      /送信|Submit/.test(button.textContent ?? '')
    )
    if (!retry || retry.disabled) {
      throw new Error('Retry control is unavailable')
    }
    retry.click()
    await new Promise((resolve) => setTimeout(resolve, 900))
    if (!frame.querySelector('[data-completed]')) {
      throw new Error('Retried send never settled')
    }
  }
})
