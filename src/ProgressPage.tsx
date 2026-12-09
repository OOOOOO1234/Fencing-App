import { SparkLine } from './components/Charts'
import { formatPct } from './lib/stats'
import { buildActionTrends, buildTouchTrend, type ActionTrend } from './lib/trends'
import type { Bout } from './types'

interface ProgressPageProps {
  bouts: Bout[]
  onAnalyze: () => void
}

export function ProgressPage({ bouts, onAnalyze }: ProgressPageProps) {
  const touchTrend = buildTouchTrend(bouts)
  const trends = buildActionTrends(bouts)

  return (
    <section className="history" aria-labelledby="progress-title">
      <div className="history-head">
        <h2 id="progress-title">Progress</h2>
        <p>Touch win rate and action success over time. X-axis uses filmed date when set.</p>
      </div>

      {touchTrend.length < 2 ? (
        <div className="history-empty">
          <p>Save at least 2 bouts with touches to see your progress.</p>
          <button type="button" className="text-btn" onClick={onAnalyze}>
            Analyze a video
          </button>
        </div>
      ) : (
        <div className="trend-list">
          <article className="trend-block">
            <header className="trend-block-head">
              <h3>Touch win rate</h3>
              <p className="muted">
                Touches won out of touches scored · {touchTrend.length} bouts
              </p>
            </header>
            <SparkLine
              title="Touches won"
              points={touchTrend.map((p) => ({
                label: p.label,
                value: p.winRate,
                hint: `${p.pointsFor}–${p.pointsAgainst}`,
              }))}
            />
          </article>
          {trends.map((trend) => (
            <ActionTrendBlock key={trend.action} trend={trend} />
          ))}
        </div>
      )}
    </section>
  )
}

function ActionTrendBlock({ trend }: { trend: ActionTrend }) {
  return (
    <article className="trend-block">
      <header className="trend-block-head">
        <h3>{trend.action}</h3>
        <p className="muted">
          {trend.totalAttempts} tries · {trend.points.length} bout
          {trend.points.length === 1 ? '' : 's'}
        </p>
      </header>

      <div className="trend-charts">
        <SparkLine
          title="Usage share"
          points={trend.points.map((p) => ({
            label: p.label,
            value: p.usageRate,
            hint: p.attempts ? `${p.attempts}/${p.totalAttempts}` : '0',
          }))}
        />
        <SparkLine
          title="Success rate"
          points={trend.points.map((p) => ({
            label: p.label,
            value: p.attempts > 0 ? p.successRate : null,
            hint: p.attempts ? `${p.attempts} try` : '—',
          }))}
          format={(v) => formatPct(v)}
        />
      </div>
    </article>
  )
}
