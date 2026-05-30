function formatDate(value) {
  if (!value) return 'Date inconnue'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat('fr-TN', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date)
}

function getScoreColor(percentage) {
  if (percentage >= 70) return '#1D9E75'
  if (percentage >= 50) return '#EF9F27'
  return '#E24B4A'
}

export default function ClassHistoryPanel({
  classKey,
  history = [],
  loading = false,
  error = '',
  onRefresh,
}) {
  if (!classKey) return null

  return (
    <section style={{
      background: '#fff',
      borderRadius: 22,
      padding: 22,
      border: '1px solid #dbe7e5',
      boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
      display: 'flex',
      flexDirection: 'column',
      gap: 18,
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 16,
        flexWrap: 'wrap',
      }}>
        <div>
          <div style={{
            display: 'inline-flex',
            padding: '4px 10px',
            borderRadius: 999,
            background: '#E0F2FE',
            color: '#0369A1',
            fontSize: 11,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: 0.7,
            marginBottom: 10,
          }}>
            Historique
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: '#103431', margin: 0 }}>
            Anciennes évaluations de {classKey}
          </h2>
          <p style={{ fontSize: 14, color: '#5f7b78', lineHeight: 1.6, margin: '8px 0 0' }}>
            Consultez les anciens résultats de classe avec leur date d'enregistrement.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          style={{
            border: '1px solid #BFDBFE',
            borderRadius: 12,
            padding: '10px 16px',
            background: loading ? '#F8FAFC' : '#EFF6FF',
            color: '#1D4ED8',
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
          borderRadius: 16,
          padding: 18,
          background: '#F8FAFC',
          color: '#607180',
          fontSize: 13,
          lineHeight: 1.7,
        }}>
          Chargement de l'historique de classe...
        </div>
      )}

      {!loading && error && (
        <div style={{
          borderRadius: 16,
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
          borderRadius: 16,
          padding: 18,
          background: '#F8FAFC',
          border: '1px dashed #D8E5EA',
          color: '#607180',
          fontSize: 13,
          lineHeight: 1.7,
        }}>
          Aucune évaluation ancienne n'a encore été enregistrée pour cette classe.
        </div>
      )}

      {!loading && !error && history.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {history.map(batch => {
            const promotionCount = (batch.evaluations || []).filter(
              evaluation => evaluation.promotion_eligible
            ).length

            return (
              <div
                key={batch.batch_id}
                style={{
                  borderRadius: 18,
                  border: '1px solid #DDE7EC',
                  background: '#FCFEFE',
                  overflow: 'hidden',
                }}
              >
                <div style={{
                  padding: 18,
                  display: 'grid',
                  gridTemplateColumns: 'minmax(240px, 1.2fr) minmax(280px, 1fr)',
                  gap: 16,
                }}>
                  <div>
                    <div style={{
                      display: 'inline-flex',
                      borderRadius: 999,
                      background: '#E8F3EF',
                      color: '#2F6B5F',
                      padding: '5px 10px',
                      fontSize: 11,
                      fontWeight: 700,
                      marginBottom: 10,
                    }}>
                      Lot de classe
                    </div>

                    <div style={{ fontSize: 15, fontWeight: 800, color: '#163A37', marginBottom: 6 }}>
                      {formatDate(batch.created_at)}
                    </div>
                    <div style={{ fontSize: 13, color: '#607180', lineHeight: 1.7 }}>
                      Classe : {batch.class_key}
                      {batch.teacher?.nom ? ` • Enseignante : ${batch.teacher.nom}` : ''}
                    </div>
                  </div>

                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
                    gap: 12,
                  }}>
                    <MetricCard label="Évalués" value={batch.student_count} />
                    <MetricCard label="Moyenne" value={`${Number(batch.class_average || 0).toFixed(1)}%`} color="#1D4ED8" />
                    <MetricCard label="Seuil atteint" value={promotionCount} color="#1D9E75" />
                  </div>
                </div>

                <div style={{
                  borderTop: '1px solid #E6EEF3',
                  padding: 18,
                  background: '#fff',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#334155', marginBottom: 10 }}>
                      Résultats enregistrés
                    </div>
                    <div style={{ display: 'grid', gap: 10 }}>
                      {(batch.evaluations || []).map(entry => {
                        const percentage = Number(entry.result?.percentage || 0)
                        const scoreColor = getScoreColor(percentage)

                        return (
                          <div
                            key={`${batch.batch_id}-${entry.evaluation_id}`}
                            style={{
                              borderRadius: 12,
                              background: '#F8FAFC',
                              padding: '12px 14px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 12,
                              flexWrap: 'wrap',
                            }}
                          >
                            <div>
                              <div style={{ fontSize: 14, fontWeight: 700, color: '#1F2937' }}>
                                {entry.student?.name}
                              </div>
                              <div style={{ fontSize: 12, color: '#64748B', marginTop: 4 }}>
                                Rang : {entry.rank_in_batch || '-'}
                                {' • '}
                                Mode : {entry.evaluation_mode === 'class' ? 'Classe' : 'Individuel'}
                              </div>
                            </div>

                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 14,
                              flexWrap: 'wrap',
                            }}>
                              <span style={{
                                fontSize: 15,
                                fontWeight: 800,
                                color: scoreColor,
                              }}>
                                {percentage.toFixed(1)}%
                              </span>
                              <span style={{
                                fontSize: 11,
                                borderRadius: 999,
                                padding: '5px 10px',
                                background: entry.promotion_eligible ? '#EAF3DE' : '#FEF2F2',
                                color: entry.promotion_eligible ? '#27500A' : '#B42318',
                                fontWeight: 700,
                              }}>
                                {entry.promotion_eligible ? 'Seuil atteint' : 'Sous le seuil'}
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {(batch.director_summary || batch.educator_summary) && (
                    <details style={{
                      borderRadius: 12,
                      border: '1px solid #E6EEF3',
                      background: '#FCFCFF',
                      overflow: 'hidden',
                    }}>
                      <summary style={{
                        cursor: 'pointer',
                        padding: '14px 16px',
                        fontSize: 13,
                        fontWeight: 700,
                        color: '#1F4E6D',
                      }}>
                        Voir les synthèses enregistrées
                      </summary>

                      <div style={{ padding: '0 16px 16px', display: 'grid', gap: 12 }}>
                        {batch.director_summary && (
                          <div style={{
                            borderRadius: 10,
                            background: '#FAEEDA',
                            padding: '12px 14px',
                          }}>
                            <div style={{ fontSize: 13, fontWeight: 700, color: '#6B4B12', marginBottom: 8 }}>
                              Synthèse direction
                            </div>
                            <div style={{ fontSize: 13, color: '#4A3310', lineHeight: 1.8, whiteSpace: 'pre-line' }}>
                              {batch.director_summary}
                            </div>
                          </div>
                        )}

                        {batch.educator_summary && (
                          <div style={{
                            borderRadius: 10,
                            background: '#EEF7F4',
                            padding: '12px 14px',
                          }}>
                            <div style={{ fontSize: 13, fontWeight: 700, color: '#275948', marginBottom: 8 }}>
                              Synthèse éducateur
                            </div>
                            <div style={{ fontSize: 13, color: '#355A52', lineHeight: 1.8, whiteSpace: 'pre-line' }}>
                              {batch.educator_summary}
                            </div>
                          </div>
                        )}
                      </div>
                    </details>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

function MetricCard({ label, value, color = '#103431' }) {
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
      <div style={{ fontSize: 20, fontWeight: 800, color }}>
        {value}
      </div>
    </div>
  )
}
