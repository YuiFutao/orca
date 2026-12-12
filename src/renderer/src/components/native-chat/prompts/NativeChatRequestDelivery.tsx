import { createPortal } from 'react-dom'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

export type NativeChatRequestDestination = {
  target: RuntimeClientTarget
  sessionId: string
  itemId: string
  contentKey: string
}

function visiblyDraws(element: HTMLElement): boolean {
  const bounds = element.getBoundingClientRect()
  return (
    bounds.width > 0 &&
    bounds.height > 0 &&
    element.checkVisibility({ visibilityProperty: true, opacityProperty: true })
  )
}

/** A failed dock is replaced using the same saved content and answer callback, once. */
export function NativeChatRequestDelivery({
  destination,
  destinations,
  paused = false,
  children
}: {
  destination?: NativeChatRequestDestination
  destinations?: readonly NativeChatRequestDestination[]
  paused?: boolean
  children: ReactNode
}): React.JSX.Element {
  const root = useRef<HTMLSpanElement>(null)
  const recoveredRoot = useRef<HTMLDivElement>(null)
  const [recoverySurface, setRecoverySurface] = useState<HTMLElement | null>(null)
  const [recovered, setRecovered] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const addressKey = JSON.stringify(destinations ?? (destination ? [destination] : []))
  useEffect(() => {
    if (paused) {
      return
    }
    const element = root.current
    if (!element) {
      return
    }
    let active = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const report = async (event: 'displayed' | 'display-failed') => {
      const addresses: NativeChatRequestDestination[] = JSON.parse(addressKey)
      for (const address of addresses) {
        try {
          await callStructuredAgentSession(
            address.target,
            'agentSession.recordRequestObservation',
            {
              sessionId: address.sessionId,
              itemId: address.itemId,
              contentKey: address.contentKey,
              event
            }
          )
        } catch (error) {
          if (active) {
            setFailure(String(error))
          }
        }
      }
    }
    const check = () => {
      if (!active || document.visibilityState !== 'visible') {
        return
      }
      const surface = element.closest<HTMLElement>('[data-native-chat-root]')
      if (surface && !visiblyDraws(surface)) {
        return
      }
      const card = (
        recovered ? recoveredRoot.current : element.parentElement
      )?.querySelector<HTMLElement>('[data-native-chat-question-card]')
      const controls = card && [
        ...card.querySelectorAll<HTMLElement>(
          Number(card.dataset.nativeChatQuestionOptions) > 0
            ? '.native-chat-question-card-options button'
            : 'textarea, input'
        )
      ]
      if (card && visiblyDraws(card) && controls?.some(visiblyDraws)) {
        void report('displayed')
      } else {
        void report('display-failed')
        if (!recovered) {
          setRecoverySurface(element.closest<HTMLElement>('[data-native-chat-root]'))
          setRecovered(true)
        } else {
          setFailure('The saved request could not be displayed. Its answer has not been recorded.')
        }
      }
    }
    const schedule = () => {
      clearTimeout(timer)
      timer = setTimeout(check, 1000)
    }
    document.addEventListener('visibilitychange', schedule)
    schedule()
    return () => {
      active = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [addressKey, paused, recovered])
  const content = (
    <div
      ref={recoveredRoot}
      data-native-chat-request-delivery={destination?.itemId ?? ''}
      data-native-chat-request-recovered="true"
      className="scrollbar-sleek absolute inset-x-3 bottom-3 z-50 max-h-full overflow-y-auto rounded-xl border border-border bg-card text-card-foreground shadow-floating"
    >
      {failure ? (
        <p role="status" className="p-3 text-sm text-chat-warning">
          {failure}
        </p>
      ) : null}
      {children}
    </div>
  )
  return (
    <>
      <span ref={root} hidden data-native-chat-request-anchor />
      {recovered ? (recoverySurface ? createPortal(content, recoverySurface) : content) : children}
    </>
  )
}
