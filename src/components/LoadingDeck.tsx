export function LoadingDeck() {
  return (
    <div className="loading-deck" aria-label="Loading your channels">
      <div className="loading-card">
        <div className="skeleton loading-media" />
        <div className="loading-details">
          <div className="loading-title-row">
            <div className="skeleton loading-avatar" />
            <div>
              <div className="skeleton loading-title" />
              <div className="skeleton loading-subtitle" />
            </div>
          </div>
          <div className="skeleton loading-line" />
          <div className="skeleton loading-line loading-line-short" />
        </div>
      </div>
      <p>Loading channels...</p>
    </div>
  )
}
