import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import { agentJournalSubmissionKey } from '../../../../../shared/agent-session/journal/agent-session-journal-item-key'
import {
  NativeChatRequestDelivery,
  type NativeChatRequestDestination
} from './NativeChatRequestDelivery'
import { requestContentKey } from '../../../../../shared/agent-session/requests/prompts/agent-request-lifecycle'
import type { AgentJournalRenderItem } from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import { asyncQuestionSourceScope } from '../../../../../shared/native-chat/input/native-chat-ask'
import { structuredAgentSessionHostKey } from '../../../runtime/native-chat/host-capabilities/structured-agent-session-host-capability'
import type { NativeChatStructuredViewProps } from '../native-chat-view-types'
import type { useStructuredAgentSession } from '../session/structured/use-structured-agent-session'
import { nativeChatAskDismissKey } from '../../../../../shared/native-chat/input/questions/native-chat-ask-dismiss-key'
import { useEffect, useMemo, useState } from 'react'
import {
  KEPT_PROMPT_VIEWS,
  useNativeChatViewState
} from '../pane/ownership/native-chat-view-memory'
import type { QueuedMessageCard } from '../../../../../shared/agent-session/view/structured-agent-session-queued-cards'
import type { AgentJournalSubmission } from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import {
  type NativeChatAnswerOperation,
  formatAskAnswer
} from '../../../../../shared/native-chat/input/questions/native-chat-ask-answer'
import { createNativeChatAnswerGivenBackHook } from '../../../../../shared/native-chat/input/questions/use-native-chat-answer-given-back'
import { nativeChatAnswerSendIntent } from '../../../../../shared/native-chat/input/composer/native-chat-follow-up-behavior'
import type { NativeChatStructuredComposerTransport } from '../composer/submit/native-chat-structured-composer-transport'
import { NativeChatQuestionCard } from './NativeChatQuestionCard'
import type { NativeChatLiveSession } from '../session/terminal/read/native-chat-live-session-contract'
import { useNativeChatAsyncQuestions } from './use-native-chat-async-questions'
import {
  useStructuredAgentSessionAsyncQuestionSkip,
  type StructuredAgentSessionAsyncQuestionSkip
} from './use-structured-agent-session-async-question-skip'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { chatPaneKey } from '../../../../../shared/agent-session/view/structured-agent-session-projection'

const NO_SUBMISSIONS: readonly AgentJournalSubmission[] = []

const useNativeChatAnswerGivenBack = createNativeChatAnswerGivenBackHook({ useEffect, useMemo })

type PromptAnswerOperation = NativeChatAnswerOperation & { promptKey: string }

/** Async questions leave the composer usable; the next ordinary send answers them, and Skip hides
 *  them on every device where the host saves it, else on this screen only. */
export function NativeChatStructuredAsyncQuestion({
  paneKey,
  skip,
  session,
  sourceKey,
  sourceScope,
  blocked = false,
  send,
  sendFollowUp,
  queuedCards,
  submissions = NO_SUBMISSIONS,
  working = false,
  delivery
}: {
  paneKey: string
  /** The host's saved Skip; absent on a host that keeps none. */
  skip?: StructuredAgentSessionAsyncQuestionSkip
  sourceKey: string
  sourceScope: string
  blocked?: boolean
  session: Pick<NativeChatLiveSession, 'messages' | 'readPhase'>
  send: NativeChatStructuredComposerTransport['send']
  sendFollowUp?: NativeChatStructuredComposerTransport['sendFollowUp']
  queuedCards?: readonly Pick<QueuedMessageCard, 'messageId' | 'text' | 'hold'>[]
  submissions?: readonly AgentJournalSubmission[]
  working?: boolean
  delivery?: {
    target: RuntimeClientTarget
    sessionId: string
    items: readonly AgentJournalRenderItem[]
  }
}): React.JSX.Element | null {
  // Kept with the chat tab: a chat released mid-send returns still holding its answer. Each rewind starts a
  // new scope, so only the newest few settled ones are kept.
  const [operation, setOperation] = useNativeChatViewState<PromptAnswerOperation | null>(
    `async-answer:${sourceScope}`,
    null,
    KEPT_PROMPT_VIEWS
  )
  const [deliveryError, setDeliveryError] = useState<string | null>(null)
  const queuedTexts = useMemo(() => queuedCards?.map((card) => card.text), [queuedCards])
  const { prompt, dismiss, ownerKey, answerPending } = useNativeChatAsyncQuestions({
    paneKey,
    sourceKey,
    sourceScope,
    viewKey: paneKey,
    messages: session.messages,
    settled: session.readPhase === 'ready' && !blocked,
    queuedTexts,
    skip
  })
  const givenBack = useNativeChatAnswerGivenBack([operation, setOperation], {
    submissions,
    queuedCards,
    working
  })
  const destinations = useMemo((): NativeChatRequestDestination[] => {
    if (!delivery || !prompt) {
      return []
    }
    const rowIds = new Set(
      (prompt.occurrenceIds ?? []).flatMap((id) => {
        try {
          const parts = JSON.parse(id)
          return Array.isArray(parts) && typeof parts[2] === 'string' ? [parts[2]] : []
        } catch {
          return []
        }
      })
    )
    const addresses = delivery.items.flatMap((item) => {
      const contentKey = rowIds.has(item.itemId) ? requestContentKey(item) : null
      return contentKey
        ? [
            {
              target: delivery.target,
              sessionId: delivery.sessionId,
              itemId: item.itemId,
              contentKey
            }
          ]
        : []
    })
    const awaiting = skip?.awaiting
    if (
      awaiting?.contentKey &&
      rowIds.has(awaiting.itemId) &&
      !addresses.some((address) => address.itemId === awaiting.itemId)
    ) {
      addresses.push({
        target: delivery.target,
        sessionId: delivery.sessionId,
        itemId: awaiting.itemId,
        contentKey: awaiting.contentKey
      })
    }
    return addresses
  }, [delivery, prompt, skip?.awaiting])
  if (!prompt) {
    return null
  }
  const promptKey = JSON.stringify([ownerKey, nativeChatAskDismissKey(prompt)])
  return (
    <NativeChatRequestDelivery key={promptKey} destinations={destinations}>
      {deliveryError ? (
        <p role="status" className="text-sm text-chat-warning">
          {deliveryError}
        </p>
      ) : null}
      <NativeChatQuestionCard
        key={promptKey}
        prompt={prompt}
        memoryKey={`async-question:${promptKey}`}
        isSubmitting={answerPending || (operation?.promptKey === promptKey && !givenBack)}
        onAnswer={(selections) => {
          const current: PromptAnswerOperation = { promptKey, inFlight: true }
          const sent = send(formatAskAnswer(prompt, selections), [], {
            ...nativeChatAnswerSendIntent(sendFollowUp),
            callerKeepsText: true,
            onCreated: (id) => {
              current.clientMessageId = id
            },
            onSettled: (outcome) => {
              if (outcome === 'recorded' && current.clientMessageId) {
                for (const destination of destinations) {
                  void callStructuredAgentSession(
                    destination.target,
                    'agentSession.recordRequestObservation',
                    {
                      sessionId: destination.sessionId,
                      itemId: destination.itemId,
                      contentKey: destination.contentKey,
                      event: 'answered',
                      evidenceItemId: agentJournalSubmissionKey(current.clientMessageId)
                    }
                  ).catch((error) => setDeliveryError(String(error)))
                }
              }
              setOperation((active) => {
                // By its message: a queued card's sighting replaces the kept object.
                if (active === null || active.clientMessageId !== current.clientMessageId) {
                  return active
                }
                // With no message to wait on, its question comes back.
                if (active.clientMessageId === undefined) {
                  return null
                }
                if (outcome === 'unconfirmed') {
                  return { ...active, inFlight: false, unconfirmed: true }
                }
                // A returned or dropped answer never reached the host, so its question comes back.
                return outcome === 'recorded' ? { ...active, inFlight: false } : null
              })
            }
          })
          if (sent) {
            setOperation(current)
          }
        }}
        onCancel={dismiss}
      />
    </NativeChatRequestDelivery>
  )
}

function NativeChatHostAsyncQuestion({
  target,
  sessionId,
  ...props
}: Omit<React.ComponentProps<typeof NativeChatStructuredAsyncQuestion>, 'skip'> & {
  target: RuntimeClientTarget
  sessionId: string
}): React.JSX.Element | null {
  const skip = useStructuredAgentSessionAsyncQuestionSkip(target, sessionId)
  return <NativeChatStructuredAsyncQuestion {...props} skip={skip} />
}

export function nativeChatStructuredAsyncQuestion(
  props: Pick<NativeChatStructuredViewProps, 'target' | 'agent' | 'sessionId' | 'tabId'>,
  controller: Pick<
    ReturnType<typeof useStructuredAgentSession>,
    'epoch' | 'prompts' | 'submissions' | 'isWorking'
  > & { journalItems?: readonly AgentJournalRenderItem[] },
  session: Pick<NativeChatLiveSession, 'messages' | 'readPhase'>,
  transport: Pick<NativeChatStructuredComposerTransport, 'send' | 'sendFollowUp'>,
  submits: {
    queuedMessages: { cards: readonly Pick<QueuedMessageCard, 'messageId' | 'text' | 'hold'>[] }
  }
): React.JSX.Element {
  const { agent, sessionId } = props
  const { epoch } = controller
  return (
    <NativeChatHostAsyncQuestion
      delivery={
        controller.journalItems
          ? { target: props.target, sessionId, items: controller.journalItems }
          : undefined
      }
      target={props.target}
      sessionId={sessionId}
      paneKey={chatPaneKey(sessionId)}
      session={session}
      submissions={controller.submissions}
      working={controller.isWorking}
      send={transport.send}
      sendFollowUp={transport.sendFollowUp}
      queuedCards={submits.queuedMessages.cards}
      blocked={controller.prompts[0] != null}
      sourceKey={JSON.stringify([
        'journal',
        structuredAgentSessionHostKey(props.target),
        agent,
        sessionId,
        epoch
      ])}
      sourceScope={asyncQuestionSourceScope({ kind: 'journal', agent, sessionId, epoch })}
    />
  )
}
