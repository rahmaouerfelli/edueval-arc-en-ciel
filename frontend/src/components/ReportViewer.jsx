import { getBriefChartInterpretation } from '../utils/reportFormatting'

function formatScore(value) {
  const numeric = Number(value || 0)
  return Number.isInteger(numeric) ? `${numeric}` : numeric.toFixed(1)
}

export default function ReportViewer({ result, aiReport, chartExplanation, student, promotionEligible, hideReport = false }) {
  if (!result) return null

  const pct = result.percentage
  const color = pct >= 70 ? '#1D9E75' : pct >= 50 ? '#EF9F27' : '#E24B4A'
  const label = pct >= 70 ? 'Excellent' : pct >= 50 ? 'En progression' : 'Nécessite un soutien'
  const thresholdReached = result.promotion_eligible ?? promotionEligible
  const thresholdAttainment = Math.min(result.threshold_attainment_pct ?? 0, 999)
  const briefChartExplanation = getBriefChartInterpretation(chartExplanation)
  const hasPedagogicalReport = Boolean(aiReport || briefChartExplanation)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Score summary */}
      <div style={{
        background: '#fff', borderRadius: 12, padding: 20,
        boxShadow: '0 1px 6px rgba(0,0,0,0.08)', borderLeft: `5px solid ${color}`,
      }}>
        <h2 style={{ margin: '0 0 12px', fontSize: 17 }}>{student?.name}</h2>
        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: 36, fontWeight: 700, color }}>{pct.toFixed(1)}%</div>
            <div style={{ fontSize: 13, color: '#888' }}>{label}</div>
          </div>
          <div style={{ borderLeft: '1px solid #eee', paddingLeft: 20 }}>
            <div style={{ fontSize: 22, fontWeight: 600, color: '#333' }}>
              {formatScore(result.total_score)}<span style={{ fontSize: 14, color: '#888' }}>/{formatScore(result.max_possible)}</span>
            </div>
            <div style={{ fontSize: 13, color: '#888' }}>Score obtenu</div>
          </div>
          <div style={{ borderLeft: '1px solid #eee', paddingLeft: 20 }}>
            <div style={{ fontSize: 22, fontWeight: 600, color: '#333' }}>
              {formatScore(result.required_score)}<span style={{ fontSize: 14, color: '#888' }}>/{formatScore(result.max_possible)}</span>
            </div>
            <div style={{ fontSize: 13, color: '#888' }}>Seuil requis Excel</div>
          </div>
        </div>

        <div style={{ fontSize: 13, color: '#5f6368', lineHeight: 1.7, marginBottom: 12 }}>
          Moyenne obtenue : {result.avg_score.toFixed(2)}/5
          {' • '}
          Seuil attendu : {result.required_avg_score.toFixed(2)}/5
          {' • '}
          Critères au niveau attendu : {result.criteria_met}/{result.criteria_count}
          {' • '}
          Atteinte du seuil : {thresholdAttainment.toFixed(0)}%
        </div>

        {thresholdReached ? (
          <div style={{
            background: '#EAF3DE', color: '#27500A', borderRadius: 8,
            padding: '8px 14px', fontSize: 13, fontWeight: 600,
          }}>
            ✅ Seuil Excel atteint — l'élève peut être proposé au passage de niveau
          </div>
        ) : (
          <div style={{
            background: '#FEF2F2', color: '#B42318', borderRadius: 8,
            padding: '8px 14px', fontSize: 13, fontWeight: 600,
          }}>
            ⚠ Seuil Excel non atteint — consolidation du niveau actuel recommandée
          </div>
        )}
      </div>

      {/* AI Report */}
      {!hideReport && hasPedagogicalReport && (
        <div style={{ background: '#EEEDFE', borderRadius: 12, padding: 20, boxShadow: '0 1px 6px rgba(0,0,0,0.06)' }}>
          <h3 style={{ fontSize: 14, marginBottom: 6, color: '#26215C' }}>🤖 Rapport pédagogique</h3>
          <p style={{ fontSize: 12, color: '#5d5890', marginBottom: 10, lineHeight: 1.6 }}>
            Analyse éducative approfondie, avec une lecture graphique brièvement intégrée au même rapport.
          </p>
          {briefChartExplanation && (
            <div style={{
              marginBottom: aiReport ? 12 : 0,
              padding: '10px 12px',
              borderRadius: 10,
              background: 'rgba(255,255,255,0.45)',
              fontSize: 12,
              color: '#4c467b',
              lineHeight: 1.7,
            }}>
              <strong>Lecture graphique :</strong> {briefChartExplanation}
            </div>
          )}
          {aiReport && (
            <p style={{ fontSize: 13, color: '#333', lineHeight: 1.8, whiteSpace: 'pre-line' }}>{aiReport}</p>
          )}
        </div>
      )}
    </div>
  )
}
