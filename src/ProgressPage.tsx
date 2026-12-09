import { SparkLine } from './components/Charts'
import { buildTouchTrend } from './lib/trends'
import type { Bout } from './types'

interface ProgressPageProps {
  bouts: Bout[]
  onAnalyze: () => void
}

export function ProgressPage({ bouts, onAnalyze }: ProgressPageProps) {
  const touchTrend = buildTouchTrend(bouts)

  return (
    <section className="history" aria-labelledby="progress-title">
      <div className="history-head">
        <h2 id="progress-title">Progress</h2>
        <p>Share of touches won in each bout over time. X-axis uses filmed date when set.</p>
      </div>

      {touchTrend.length < 2 ? (
        <div className="history-empty">
          <p>Save at least 2 bouts with touches to see your progress.</p>
          <button type="button" className="text-btn" onClick={onAnalyze}>
            Analyze a video
          </button>
        </div>
      ) : (
        <article className="trend-list trend-block">
          <p className="muted">
            Touches won out of touches scored · {touchTrend.length} bouts
          </p>
          <SparkLine
            title="Touches won"
            points={touchTrend.map((p) => ({
              label: p.label,
              value: p.winRate,
              hint: `${p.pointsFor}–${p.pointsAgainst}`,
            }))}
          />
        </article>
      )}
    </section>
  )
}
