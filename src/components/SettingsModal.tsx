import { AlertTriangle, CalendarDays, Clock3, Database, Eye, HelpCircle, Pause, Play, RefreshCw, Settings, ShieldCheck, ThumbsDown, Trash2, Video, X } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import type { CardMetric, ChannelCandidate, ChannelMatchSettings, CollectionPreferences } from '../types/youtube'

interface ProgressState {
  running: boolean
  completed: number
  total: number
}

interface SettingsModalProps {
  settings: ChannelMatchSettings
  collectionPreferences: CollectionPreferences
  subscriptions: ChannelCandidate[]
  automationProgress: ProgressState
  detailsProgress: ProgressState
  onChange: (settings: ChannelMatchSettings) => void
  onClose: () => void
  onReviewInactive: (channels: ChannelCandidate[]) => void
  onAutomate: (channels: ChannelCandidate[]) => void
  onLoadDetails: () => void
  onToggleCollection: () => void
  onRefreshChannels: () => void
  onClearLocalData: () => void
  onShowTutorial: () => void
  onOpenSupport: () => void
}

const metricOptions: Array<{ value: CardMetric; label: string; description: string; icon: typeof Video }> = [
  { value: 'videos', label: 'Total videos', description: 'Show how many videos the channel has.', icon: Video },
  { value: 'joined', label: 'Joined YouTube', description: 'Show when the channel was created.', icon: CalendarDays },
  { value: 'tracked', label: 'First found', description: 'Show when this device first found the channel.', icon: Clock3 },
]

const inactivityOptions = [
  { days: 90, label: '3 months' },
  { days: 180, label: '6 months' },
  { days: 365, label: '1 year' },
  { days: 730, label: '2 years' },
]

const discoverPassOptions: Array<{
  value: ChannelMatchSettings['discoverPassAction']
  label: string
  description: string
}> = [
  { value: 'pass-only', label: 'Pass only', description: 'Remove the card from your review without sending feedback to YouTube.' },
  { value: 'not-interested', label: 'Not interested', description: 'Ask YouTube to show fewer recommendations like the source video.' },
  { value: 'dont-recommend-channel', label: "Don't recommend channel", description: 'Ask YouTube to stop recommending videos from this channel.' },
]

export function SettingsModal({
  settings,
  collectionPreferences,
  subscriptions,
  automationProgress,
  detailsProgress,
  onChange,
  onClose,
  onReviewInactive,
  onAutomate,
  onLoadDetails,
  onToggleCollection,
  onRefreshChannels,
  onClearLocalData,
  onShowTutorial,
  onOpenSupport,
}: SettingsModalProps) {
  const { inactive, unknown } = useMemo(() => {
    const cutoff = Date.now() - settings.inactivityDays * 86_400_000
    const known = subscriptions.filter((channel) => channel.videos[0]?.publishedAt)
    return {
      inactive: known.filter((channel) => new Date(channel.videos[0].publishedAt).getTime() < cutoff),
      unknown: subscriptions.length - known.length,
    }
  }, [settings.inactivityDays, subscriptions])

  const busy = automationProgress.running || detailsProgress.running

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [busy, onClose])

  return (
    <div className="settings-backdrop" role="presentation" onMouseDown={busy ? undefined : onClose}>
      <section className="settings-modal" role="dialog" aria-modal="true" aria-label="Channel Match settings" onMouseDown={(event) => event.stopPropagation()}>
        <header className="settings-header">
          <div><Settings size={19} /><h2>Settings</h2></div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close settings"><X size={20} /></button>
        </header>

        <div className="settings-content custom-scrollbar">
          <section className="settings-section">
            <div className="settings-section-heading">
              <div><Eye size={18} /><span><strong>Display</strong><small>Choose what appears on cards and how they move.</small></span></div>
            </div>
            <div className="metric-options">
              {metricOptions.map((option) => {
                const Icon = option.icon
                return (
                  <button type="button" key={option.value} className={settings.cardMetric === option.value ? 'active' : ''} onClick={() => onChange({ ...settings, cardMetric: option.value })}>
                    <Icon size={18} /><span><strong>{option.label}</strong><small>{option.description}</small></span>
                  </button>
                )
              })}
            </div>
            <label className="settings-toggle">
              <span><strong>Reduce motion</strong><small>Use shorter card and screen animations.</small></span>
              <input type="checkbox" checked={settings.reducedMotion} onChange={(event) => onChange({ ...settings, reducedMotion: event.target.checked })} />
            </label>
            <p className="settings-note">YouTube does not show the date you subscribed. First found means the first time this device saved the channel.</p>
          </section>

          <section className="settings-section">
            <div className="settings-section-heading">
              <div><ThumbsDown size={18} /><span><strong>Discover pass behavior</strong><small>Choose whether Pass also sends recommendation feedback to YouTube.</small></span></div>
            </div>
            <fieldset className="pass-behavior-options">
              <legend>When I pass a Discover card</legend>
              {discoverPassOptions.map((option) => (
                <label key={option.value} className={settings.discoverPassAction === option.value ? 'active' : ''}>
                  <input
                    type="radio"
                    name="discover-pass-action"
                    value={option.value}
                    checked={settings.discoverPassAction === option.value}
                    onChange={() => onChange({ ...settings, discoverPassAction: option.value })}
                  />
                  <span><strong>{option.label}</strong><small>{option.description}</small></span>
                </label>
              ))}
            </fieldset>
            <p className="settings-note">YouTube feedback uses the original recommendation on an open YouTube page. If that card is no longer available, Channel Match restores the Discover card so you can try again.</p>
          </section>

          <section className="settings-section">
            <div className="settings-section-heading">
              <div><Database size={18} /><span><strong>YouTube collection</strong><small>Control when Channel Match reads channels from YouTube pages.</small></span></div>
            </div>
            <div className={`collection-status ${collectionPreferences.enabled ? 'enabled' : 'paused'}`}>
              <span />
              <strong>{collectionPreferences.enabled ? 'Collection is on' : 'Collection is paused'}</strong>
              <small>{collectionPreferences.enabled ? 'Visible channels can be saved on this device.' : 'No channel information is collected while paused.'}</small>
            </div>
            <div className="automation-actions">
              <button type="button" className="settings-secondary" onClick={onToggleCollection} disabled={busy}>
                {collectionPreferences.enabled ? <Pause size={15} /> : <Play size={15} />}
                {collectionPreferences.enabled ? 'Pause collection' : 'Resume collection'}
              </button>
              <button type="button" className="settings-secondary" onClick={onRefreshChannels} disabled={busy || !collectionPreferences.enabled}>
                <RefreshCw size={15} />Refresh channels
              </button>
              <button type="button" className="settings-danger" onClick={onClearLocalData} disabled={busy}>
                <Trash2 size={15} />Clear local data
              </button>
            </div>
          </section>

          <section className="settings-section automation-section">
            <div className="settings-section-heading">
              <div><AlertTriangle size={18} /><span><strong>Subscription cleanup</strong><small>Find subscriptions that have not posted recently.</small></span></div>
            </div>
            <label className="settings-select">
              <span>No upload for at least</span>
              <select value={settings.inactivityDays} onChange={(event) => onChange({ ...settings, inactivityDays: Number(event.target.value) })} disabled={busy}>
                {inactivityOptions.map((option) => <option key={option.days} value={option.days}>{option.label}</option>)}
              </select>
            </label>
            <div className="automation-summary">
              <strong>{inactive.length}</strong><span>inactive subscriptions</span>
              <small>{unknown ? `${unknown} still need recent upload details` : 'Recent upload details are available for every saved subscription'}</small>
            </div>
            {inactive.length > 0 && (
              <div className="automation-preview">
                {inactive.slice(0, 5).map((channel) => <span key={channel.channelId}>{channel.title}</span>)}
                {inactive.length > 5 && <span>and {inactive.length - 5} more</span>}
              </div>
            )}
            {detailsProgress.running && <p className="settings-progress">Loading channel details {detailsProgress.completed} of {detailsProgress.total}</p>}
            {automationProgress.running && <p className="settings-progress">Unsubscribing {automationProgress.completed} of {automationProgress.total}</p>}
            <div className="automation-actions">
              <button type="button" className="settings-secondary" onClick={onLoadDetails} disabled={busy || subscriptions.length === 0}>
                <RefreshCw size={15} className={detailsProgress.running ? 'is-spinning' : ''} />Load channel details
              </button>
              <button type="button" className="settings-secondary" onClick={() => onReviewInactive(inactive)} disabled={busy || inactive.length === 0}>Review inactive channels</button>
              <button
                type="button"
                className="settings-danger"
                onClick={() => onAutomate(inactive)}
                disabled={busy || inactive.length === 0}
                aria-label={`Unsubscribe from ${inactive.length} inactive subscriptions`}
              >
                Unsubscribe from {inactive.length}
              </button>
            </div>
            <p className="settings-note">Bulk cleanup always asks for confirmation and processes one YouTube channel at a time.</p>
          </section>

          <section className="settings-section">
            <div className="settings-section-heading">
              <div><HelpCircle size={18} /><span><strong>Help</strong><small>Tutorial, privacy, and extension information.</small></span></div>
            </div>
            <div className="help-details">
              <ShieldCheck size={17} />
              <p><strong>Your channel information stays on this device.</strong> Channel Match has no account, analytics, ads, or external server. Clearing local data removes saved channels and review history.</p>
            </div>
            <div className="automation-actions">
              <button type="button" className="settings-secondary" onClick={onShowTutorial}>Show tutorial again</button>
              <button type="button" className="settings-secondary" onClick={onOpenSupport}>Support and troubleshooting</button>
            </div>
            <p className="settings-note">Channel Match for YouTube beta, version 0.2.0.</p>
          </section>
        </div>
      </section>
    </div>
  )
}
