import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export const RequestObservationParams = lazyZodSchema(() =>
  z
    .object({
      sessionId: z.string().min(1).max(512),
      itemId: z.string().min(1).max(512),
      contentKey: z.string().min(1).max(524288),
      event: z.enum(['displayed', 'display-failed', 'answered', 'result-confirmed']),
      evidenceItemId: z.string().min(1).max(512).optional()
    })
    .strict()
)

export const RequestLifecycleParams = lazyZodSchema(() =>
  z
    .object({
      sessionId: z.string().min(1).max(512),
      itemId: z.string().min(1).max(512)
    })
    .strict()
)
