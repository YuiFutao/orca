import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const WORK_REQUEST_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['agent', 'request', 'create'],
    summary: 'Create or repair a self-contained request in the current chat',
    usage: 'orca agent request create --input <UTF-8 JSON file> [--session <chat-id>] [--json]',
    allowedFlags: [...CLI_GLOBAL_FLAGS, 'input', 'session'],
    notes: [
      'JSON fields: kind (operation, decision, follow-up), purpose, findings, operation, choices [{label,description}]. A follow-up also requires followUpTo (the previous itemId).',
      'Missing fields return state=draft and the exact missing paths. Repair with the returned requestId and expectedRevision; do not create another request or ask the user for another message.',
      'Success means recorded, not displayed, read or performed. The application displays it and records rendering separately.'
    ]
  },
  {
    path: ['agent', 'request', 'state'],
    summary: 'Read creation, display, answer and result state for one saved request',
    usage: 'orca agent request state --request <item-id> [--session <chat-id>] [--json]',
    allowedFlags: [...CLI_GLOBAL_FLAGS, 'request', 'session']
  },
  {
    path: ['agent', 'request', 'verify'],
    summary: 'Record result verification with the actual subsequent evidence item',
    usage:
      'orca agent request verify --request <item-id> --evidence <item-id> [--session <chat-id>] [--json]',
    allowedFlags: [...CLI_GLOBAL_FLAGS, 'request', 'session', 'evidence'],
    notes: [
      'Requires an answer to this request and a later user or completed-tool record. Display alone is insufficient.'
    ]
  }
]
