import { getBriefChartInterpretation } from '../utils/reportFormatting'

function formatDate(value) {
  if (!value) return 'Date inconnue'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat('fr-TN', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date)
}

function formatScore(value) {
  const numeric = Number(value || 0)
  return Number.isInteger(numeric) ? `${numeric}` : numeric.toFixed(1)
}

function getScoreColor(percentage) {
  if (percentage >= 70) return '#1D9E75'
  if (percentage >= 50) return '#EF9F27'
  return '#E24B4A'
}

function getModeLabel(mode) {
  return mode === 'class' ? 'Évaluation de classe' : 'Évaluation individuelle'
}

export default function StudentHistoryPanel({
  student,
  history = [],
  loading = false,
  error = '',
  onRefresh,
}) {
  if (!student) return null

  return (
    <div style={{
      background: '#fff',
      borderRadius: 14,
      padding: 20,
      boxShadow: '0 1px 8px rgba(0,0,0,0.07)',
      border: '1px solid #E6EEF3',
      display: 'flex',
      flexDirection: 'column',
      gap: 16,
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        flexWrap: 'wrap',
      }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 16, color: '#1a1640' }}>
            Historique des évaluations
          </h3>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: '#6b7280' }}>
            Résultats enregistrés pour {student.name}, avec la date de chaque évaluation.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          style={{
            border: '1px solid #D6E3EA',
            borderRadius: 10,
            padding: '9px 14px',
            background: loading ? '#F7FAFC' : '#F0F7FA',
            color: '#1F4E6D',
            fontSize: 13,
            fontWeight: 700,
            cursor: loading ? 'wait' : 'pointer',
          }}
        >
          {loading ? 'Chargement...' : 'Actualiser'}
        </button>
      </div>

      {loading && (
        <div style={{
          borderRadius: 12,
          padding: 18,
          background: '#F8FAFC',
          color: '#607180',
          fontSize: 13,
          lineHeight: 1.7,
        }}>
          Chargement de l'historique des évaluations...
        </div>
      )}

      {!loading && error && (
        <div style={{
          borderRadius: 12,
          padding: 18,
          background: '#FEF2F2',
          border: '1px solid #FECACA',
          color: '#991B1B',
          fontSize: 13,
          lineHeight: 1.7,
        }}>
          ⚠ {error}
        </div>
      )}

      {!loading && !error && history.length === 0 && (
        <div style={{
          borderRadius: 12,
          padding: 18,
          background: '#F8FAFC',
          border: '1px dashed #D8E5EA',
          color: '#607180',
          fontSize: 13,
          lineHeight: 1.7,
        }}>
          Aucune ancienne évaluation enregistrée pour cet élève.
        </div>
      )}

      {!loading && !error && history.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {history.map(item => {
            const result = item.result || {}
            const percentage = Number(result.percentage || 0)
            const scoreColor = getScoreColor(percentage)
            const specialization = item.specialization?.recommended
            const briefChartExplanation = getBriefChartInterpretation(item.chart_explanation)
            const hasPedagogicalReport = Boolean(item.ai_report || briefChartExplanation)

            return (
              <div
                key={`${item.evaluation_id}-${item.created_at}`}
                style={{
                  borderRadius: 14,
                  border: '1px solid #E5ECF1',
                  background: '#FBFCFD',
                  overflow: 'hidden',
                }}
              >
                <div style={{
                  padding: 16,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 16,
                  flexWrap: 'wrap',
                }}>
                  <div style={{ minWidth: 220 }}>
                    <div style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      borderRadius: 999,
                      padding: '5px 10px',
                      background: item.evaluation_mode === 'class' ? '#E8F3EF' : '#EEEDFE',
                      color: item.evaluation_mode === 'class' ? '#2F6B5F' : '#534AB7',
                      fontSize: 11,
                      fontWeight: 700,
                      marginBottom: 10,
                    }}>
                      {getModeLabel(item.evaluation_mode)}
                    </div>

                    <div style={{ fontSize: 14, fontWeight: 700, color: '#1F2937', marginBottom: 4 }}>
                      {formatDate(item.created_at)}
                    </div>
                    <div style={{ fontSize: 12, color: '#6B7280', lineHeight: 1.6 }}>
                      Classe : {item.class_key}
                      {item.teacher?.nom ? ` • Enseignante : ${item.teacher.nom}` : ''}
                    </div>
                    {specialization && (
                      <div style={{ fontSize: 12, color: '#8A560F', marginTop: 8, fontWeight: 700 }}>
                        Orientation recommandée : {specialization}
                      </div>
                    )}
                  </div>

                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                    gap: 12,
                    flex: 1,
                    minWidth: 260,
                  }}>
                    <MetricCard
                      label="Score"
                      value={`${percentage.toFixed(1)}%`}
                      color={scoreColor}
                    />
                    <MetricCard
                      label="Obtenu"
                      value={`${formatScore(result.total_score)}/${formatScore(result.max_possible)}`}
                    />
                    <MetricCard
                      label="Seuil requis"
                      value={`${formatScore(result.required_score)}/${formatScore(result.max_possible)}`}
                    />
                    <MetricCard
                      label="Promotion"
                      value={item.promotion_eligible ? 'Oui' : 'Non'}
                      color={item.promotion_eligible ? '#1D9E75' : '#B42318'}
                    />
                  </div>
                </div>

                {(hasPedagogicalReport || result.by_category) && (
                  <details style={{
                    borderTop: '1px solid #E5ECF1',
                    background: '#fff',
                  }}>
                    <summary style={{
                      cursor: 'pointer',
                      padding: '14px 16px',
                      fontSize: 13,
                      fontWeight: 700,
                      color: '#1F4E6D',
                    }}>
                      Voir le détail de cette évaluation
                    </summary>

                    <div style={{ padding: '0 16px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                      {result.by_category && (
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: '#334155', marginBottom: 10 }}>
                            Résultats par domaine
                          </div>
                          <div style={{ display: 'grid', gap: 10 }}>
                            {Object.entries(result.by_category).map(([category, values]) => (
                              <div key={category} style={{
                                borderRadius: 10,
                                background: '#F8FAFC',
                                padding: '10px 12px',
                                fontSize: 12,
                                color: '#475569',
                                lineHeight: 1.6,
                              }}>
                                <strong style={{ color: '#1F2937' }}>{category}</strong>
                                {' • '}
                                Obtenu {Number(values.avg || 0).toFixed(1)}/5
                                {' • '}
                                Seuil {Number(values.required_avg || 0).toFixed(1)}/5
                                {' • '}
                                Critères atteints {values.criteria_met}/{values.criteria_count}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {hasPedagogicalReport && (
                        <div style={{
                          borderRadius: 10,
                          background: '#EEEDFE',
                          padding: '12px 14px',
                        }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: '#26215C', marginBottom: 8 }}>
                            Rapport pédagogique
                          </div>
                          {briefChartExplanation && (
                            <div style={{
                              marginBottom: item.ai_report ? 10 : 0,
                              padding: '10px 12px',
                              borderRadius: 8,
                              background: 'rgba(255,255,255,0.45)',
                              fontSize: 12,
                              color: '#4c467b',
                              lineHeight: 1.7,
                            }}>
                              <strong>Lecture graphique :</strong> {briefChartExplanation}
                            </div>
                          )}
                          {item.ai_report && (
                            <div style={{ fontSize: 13, color: '#333', lineHeight: 1.8, whiteSpace: 'pre-line' }}>
                              {item.ai_report}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </details>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function MetricCard({ label, value, color = '#1F2937' }) {
  return (
    <div style={{
      borderRadius: 12,
      background: '#fff',
      border: '1px solid #E5ECF1',
      padding: '12px 14px',
      minHeight: 74,
    }}>
      <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 6 }}>
        {label}
      </div>
      <div style={{ fontSize: 18, fontWeight: 800, color }}>
        {value}
      </div>
    </div>
  )
}
