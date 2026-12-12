import type { RequestObservation } from '../../../../shared/agent-session/requests/prompts/agent-request-lifecycle'
import type { RpcCallerIdentity } from './rpc-caller-identity'

/** Model/CLI calls may cite result evidence, but cannot assert that the renderer drew a card. */
export function canRecordRequestObservation(
  caller: RpcCallerIdentity | undefined,
  event: RequestObservation
): boolean {
  return (
    event === 'result-confirmed' ||
    caller?.kind === 'desktop' ||
    (caller?.kind === 'paired-device' && caller.agent !== true)
  )
}
