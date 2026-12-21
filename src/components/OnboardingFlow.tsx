import { ArrowLeft, ArrowRight, Check, Compass, Database, Hand, Home, LockKeyhole, MousePointer2, Play, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import type { OnboardingState } from '../types/youtube'
import { openExternal } from '../lib/browser'
import { Brand } from './Brand'

interface OnboardingFlowProps {
  state: OnboardingState
  onAcceptCollection: () => Promise<void>
  onComplete: () => Promise<void>
  onClose?: () => void
}

const steps = [
  { eyebrow: 'Welcome', title: 'A faster way to review YouTube channels' },
  { eyebrow: 'Find channels', title: 'Browse YouTube, then bring channels here' },
  { eyebrow: 'Make choices', title: 'Swipe through one channel at a time' },
]

export function OnboardingFlow({ state, onAcceptCollection, onComplete, onClose }: OnboardingFlowProps) {
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const accepted = Boolean(state.disclosureAcceptedAt)

  const acceptAndContinue = async () => {
    setBusy(true)
    try {
      if (!accepted) await onAcceptCollection()
      setStep(1)
    } finally {
      setBusy(false)
    }
  }

  const finish = async () => {
    setBusy(true)
    try {
      await onComplete()
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="onboarding-shell">
      <span className="onboarding-glow onboarding-glow-one" />
      <span className="onboarding-glow onboarding-glow-two" />
      <section className="onboarding-card" aria-labelledby="onboarding-title">
        <div className="onboarding-topline">
          <Brand />
          {onClose && <button type="button" className="onboarding-close" onClick={onClose}>Close</button>}
        </div>
        <div className="onboarding-steps" aria-label={`Step ${step + 1} of ${steps.length}`}>
          {steps.map((_, index) => <span key={index} className={index <= step ? 'active' : ''} />)}
        </div>

        {step === 0 && (
          <>
            <div className="onboarding-icon"><Play size={28} fill="currentColor" /></div>
            <p className="eyebrow">{steps[0].eyebrow}</p>
            <h1 id="onboarding-title">{steps[0].title}</h1>
            <p className="onboarding-lead">Review subscriptions you may no longer want and discover channels from your YouTube Home page.</p>
            <div className="privacy-disclosure">
              <ShieldCheck size={22} />
              <div>
                <strong>Enable local collection</strong>
                <p>Channel Match reads channel names, links, images, subscriber counts, and recent upload details from YouTube pages you visit. This information is stored only on this device. It is not sent to us or any outside service.</p>
              </div>
            </div>
            <div className="permission-list">
              <div><LockKeyhole size={17} /><span>No YouTube API key or separate sign-in</span></div>
              <div><Database size={17} /><span>Delete saved channel information from Settings at any time</span></div>
            </div>
            <button type="button" className="onboarding-primary" onClick={acceptAndContinue} disabled={busy}>
              {accepted ? 'Continue' : 'Enable local collection'}
              <ArrowRight size={17} />
            </button>
          </>
        )}

        {step === 1 && (
          <>
            <div className="onboarding-icon"><Home size={28} /></div>
            <p className="eyebrow">{steps[1].eyebrow}</p>
            <h1 id="onboarding-title">{steps[1].title}</h1>
            <p className="onboarding-lead">Open either page and scroll through it. Channel Match saves the channels that appear on screen so you can review them locally.</p>
            <div className="onboarding-destinations">
              <button type="button" onClick={() => openExternal('https://www.youtube.com/')}>
                <Home size={19} /><span><strong>YouTube Home</strong><small>Find channels for Discover</small></span>
              </button>
              <button type="button" onClick={() => openExternal('https://www.youtube.com/feed/subscriptions')}>
                <Compass size={19} /><span><strong>Subscriptions</strong><small>Find channels you already follow</small></span>
              </button>
            </div>
            <p className="onboarding-callout">Scroll for a moment, return to Channel Match, then choose Refresh channels.</p>
            <div className="onboarding-footer">
              <button type="button" className="onboarding-back" onClick={() => setStep(0)}><ArrowLeft size={16} />Back</button>
              <button type="button" className="onboarding-primary" onClick={() => setStep(2)}>Next<ArrowRight size={17} /></button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="onboarding-icon"><Hand size={28} /></div>
            <p className="eyebrow">{steps[2].eyebrow}</p>
            <h1 id="onboarding-title">{steps[2].title}</h1>
            <div className="walkthrough-actions">
              <div><XMark /><span><strong>Subscriptions</strong><small>Left unsubscribes. Right keeps the subscription.</small></span></div>
              <div><Check size={20} /><span><strong>Discover</strong><small>Left passes. Right subscribes to the channel.</small></span></div>
              <div><MousePointer2 size={20} /><span><strong>Choose your control</strong><small>Drag the card, click a button, or use the arrow keys.</small></span></div>
            </div>
            <p className="onboarding-callout">A short reminder appears on your first real card. You can show this tutorial again from Settings.</p>
            <div className="onboarding-footer">
              <button type="button" className="onboarding-back" onClick={() => setStep(1)}><ArrowLeft size={16} />Back</button>
              <button type="button" className="onboarding-primary" onClick={finish} disabled={busy}>Start reviewing<ArrowRight size={17} /></button>
            </div>
          </>
        )}
      </section>
    </main>
  )
}

function XMark() {
  return <span className="tutorial-x" aria-hidden="true">X</span>
}
