import { canRecordRequestObservation } from '../../../callers/request-observation-caller'
import { WorkRequestParams } from '../../../../../../shared/rpc-contract/structured-agent-session/work-request-params'
import {
  RequestObservationParams,
  RequestLifecycleParams
} from '../../../../../../shared/rpc-contract/structured-agent-session/request-observation-params'
import { SkipAsyncQuestionsParams } from '../../../../../../shared/rpc-contract/structured-agent-session/skip-async-questions-params'
import { defineMethod } from '../../../core'
import { requireInstalledStructuredHost } from '../creation/structured-agent-session-gate'

export const STRUCTURED_AGENT_SESSION_SKIP_ASYNC_QUESTIONS_METHODS = [
  defineMethod({
    name: 'agentSession.upsertWorkRequest',
    permission: 'workspace',
    params: WorkRequestParams,
    handler: async ({ sessionId, ...draft }, ctx) =>
      (await requireInstalledStructuredHost(ctx, sessionId)).reads.upsertWorkRequest(
        sessionId,
        draft
      )
  }),
  defineMethod({
    name: 'agentSession.requestDisplayHealth',
    permission: 'workspace',
    params: null,
    handler: async () =>
      (await import('../../../../../updater/request-display-release')).requestDisplayReleaseHealth()
  }),
  defineMethod({
    name: 'agentSession.requestLifecycle',
    permission: 'workspace',
    params: RequestLifecycleParams,
    handler: async ({ sessionId, itemId }, ctx) =>
      (await requireInstalledStructuredHost(ctx, sessionId)).reads.requestLifecycle(
        sessionId,
        itemId
      )
  }),
  defineMethod({
    name: 'agentSession.recordRequestObservation',
    permission: 'workspace',
    params: RequestObservationParams,
    handler: async ({ sessionId, itemId, ...observation }, ctx) => {
      if (!canRecordRequestObservation(ctx.caller, observation.event)) {
        throw new Error('Display and answer receipts require an authenticated application screen.')
      }
      const host = await requireInstalledStructuredHost(ctx, sessionId)
      return host.reads.recordRequestObservation(sessionId, itemId, observation)
    }
  }),
  defineMethod({
    name: 'agentSession.skipAsyncQuestions',
    permission: 'workspace',
    params: SkipAsyncQuestionsParams,
    handler: async (params, ctx) => {
      const host = await requireInstalledStructuredHost(ctx, params.sessionId)
      await host.skipAsyncQuestions(params.sessionId, params.itemId)
      return { ok: true as const }
    }
  })
]
