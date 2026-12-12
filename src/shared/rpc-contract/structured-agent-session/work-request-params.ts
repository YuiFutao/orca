import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export const WorkRequestParams = lazyZodSchema(() =>
  z
    .object({
      sessionId: z.string().min(1).max(512),
      requestId: z
        .string()
        .regex(/^[a-zA-Z0-9-]{1,128}$/)
        .optional(),
      expectedRevision: z.number().int().positive().optional(),
      kind: z.enum(['operation', 'decision', 'follow-up']),
      purpose: z.string().max(65536).optional(),
      findings: z.string().max(65536).optional(),
      operation: z.string().max(65536).optional(),
      choices: z
        .array(
          z.object({ label: z.string().max(1024), description: z.string().max(8192) }).strict()
        )
        .max(64)
        .optional(),
      followUpTo: z.string().min(1).max(512).optional()
    })
    .strict()
)
