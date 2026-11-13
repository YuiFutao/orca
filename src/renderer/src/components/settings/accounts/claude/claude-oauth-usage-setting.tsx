import { useTranslate } from '@/i18n/use-translate'
import { Label } from '../../../ui/label'
import { Switch } from '../../../ui/switch'
import { SearchableSetting } from '../../section-layout/SearchableSetting'
import type { AccountsPaneSectionModel } from '../accounts-pane-types'

type ClaudeOAuthUsageSettingProps = Pick<
  AccountsPaneSectionModel,
  'settings' | 'updateSettings' | 'recordFeatureInteraction'
>

export function ClaudeOAuthUsageSetting({
  settings,
  updateSettings,
  recordFeatureInteraction
}: ClaudeOAuthUsageSettingProps): React.JSX.Element {
  const t = useTranslate()
  const title = t('accounts.claude.oauthUsage.title', 'Claude usage polling')
  const description = t(
    'accounts.claude.oauthUsage.description',
    'Uses your Claude Code sign-in to check usage, credits, and inactive accounts. Turn off to use live terminal readings only.'
  )
  return (
    <SearchableSetting
      title={title}
      description={description}
      keywords={['claude', 'usage', 'oauth', 'credentials', 'rate limit', 'status bar']}
      className="flex items-center justify-between gap-4 py-3"
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <Label htmlFor="claude-oauth-usage">{title}</Label>
        <p
          id="claude-oauth-usage-description"
          className="text-settings-detail text-muted-foreground"
        >
          {description}
        </p>
      </div>
      <Switch
        id="claude-oauth-usage"
        aria-describedby="claude-oauth-usage-description"
        checked={settings.claudeOAuthUsageEnabled !== false}
        onCheckedChange={(checked) => {
          recordFeatureInteraction('usage-tracking')
          updateSettings({ claudeOAuthUsageEnabled: checked })
        }}
      />
    </SearchableSetting>
  )
}
