import { useEffect, useState } from 'react'
import { evalApi, studentsApi } from '../api/client'
import { useApp } from '../context/AppContext'
import ClassHistoryPanel from '../components/ClassHistoryPanel'
import {
  DIRECTOR_CLASS_FLOW,
  GS_FINAL_SPECIALIZATION_CONFIG,
  getClassLabel,
  getNextClassKey,
} from '../constants/director'

export default function DirectorReportPage() {
  const {
    directorWorkspace,
    initializeDirectorWorkspace,
    acceptDirectorPromotion,
    refuseDirectorPromotion,
    orientationResultsByStudent,
  } = useApp()

  const [loading, setLoading] = useState(!directorWorkspace.initialized)
  const [error, setError] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [selectedHistoryClass, setSelectedHistoryClass] = useState(DIRECTOR_CLASS_FLOW[0] || '')
  const [historyByClass, setHistoryByClass] = useState({})
  const [historyLoadingByClass, setHistoryLoadingByClass] = useState({})
  const [historyErrorByClass, setHistoryErrorByClass] = useState({})
  const [promotionCandidatesByClass, setPromotionCandidatesByClass] = useState({})
  const [promotionCandidatesLoading, setPromotionCandidatesLoading] = useState(true)
  const [promotionCandidatesError, setPromotionCandidatesError] = useState('')

  async function loadClassHistory(classKey) {
    if (!classKey) return

    setHistoryLoadingByClass(prev => ({ ...prev, [classKey]: true }))
    setHistoryErrorByClass(prev => ({ ...prev, [classKey]: '' }))

    try {
      const response = await evalApi.getClassHistory(classKey, 20)
      setHistoryByClass(prev => ({
        ...prev,
        [classKey]: response.data.history || [],
      }))
    } catch (historyError) {
      setHistoryErrorByClass(prev => ({
        ...prev,
        [classKey]: historyError.response?.data?.detail || "Impossible de charger l'historique de cette classe.",
      }))
    } finally {
      setHistoryLoadingByClass(prev => ({ ...prev, [classKey]: false }))
    }
  }

  useEffect(() => {
    if (directorWorkspace.initialized) {
      setLoading(false)
      return
    }

    let cancelled = false

    async function loadDirectorData() {
      setLoading(true)
      setError('')

      try {
        const responses = await Promise.all(
          DIRECTOR_CLASS_FLOW.map(classKey => studentsApi.getStudentsByClass(classKey))
        )

        if (cancelled) return

        const rosterByClass = responses.reduce((acc, response, index) => {
          acc[DIRECTOR_CLASS_FLOW[index]] = response.data.students || []
          return acc
        }, {})

        initializeDirectorWorkspace(rosterByClass)
      } catch (err) {
        if (cancelled) return
        setError("Impossible de charger les listes d'élèves. Vérifiez que le backend tourne sur le port 8000.")
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadDirectorData()

    return () => {
      cancelled = true
    }
  }, [directorWorkspace.initialized])

  useEffect(() => {
    if (!historyOpen || !selectedHistoryClass) return
    if (historyByClass[selectedHistoryClass] !== undefined) return
    if (historyLoadingByClass[selectedHistoryClass]) return

    loadClassHistory(selectedHistoryClass)
  }, [historyOpen, selectedHistoryClass])

  useEffect(() => {
    if (!directorWorkspace.initialized) return

    let cancelled = false

    async function loadPromotionCandidates() {
      setPromotionCandidatesLoading(true)
      setPromotionCandidatesError('')

      try {
        const promotableClasses = DIRECTOR_CLASS_FLOW.filter(classKey => getNextClassKey(classKey))
        const responses = await Promise.all(
          promotableClasses.map(classKey => evalApi.getClassHistory(classKey, 1))
        )

        if (cancelled) return

        const nextCandidates = promotableClasses.reduce((acc, classKey, index) => {
          const targetClass = getNextClassKey(classKey)
          const latestBatch = responses[index].data.history?.[0]

          acc[classKey] = (latestBatch?.evaluations || [])
            .filter(entry => entry.promotion_eligible && entry.student?.id)
            .map(entry => ({
              ...entry.student,
              sourceClass: classKey,
              targetClass,
            }))

          return acc
        }, {})

        setPromotionCandidatesByClass(nextCandidates)
      } catch (candidateError) {
        if (cancelled) return
        setPromotionCandidatesError("Impossible de charger les élèves ayant dépassé le seuil dans les évaluations.")
      } finally {
        if (!cancelled) {
          setPromotionCandidatesLoading(false)
        }
      }
    }

    loadPromotionCandidates()

    return () => {
      cancelled = true
    }
  }, [directorWorkspace.initialized])

  const handleToggleHistory = () => {
    setHistoryOpen(prev => !prev)
  }

  const handleSelectHistoryClass = (classKey) => {
    setSelectedHistoryClass(classKey)
  }

  const processedStudentIds = new Set([
    ...Object.values(directorWorkspace.assignedByClass || {}).flat().map(student => student.id),
    ...Object.values(directorWorkspace.refusedByClass || {}).flat().map(student => student.id),
  ])

  const pendingStudentsByClass = DIRECTOR_CLASS_FLOW.reduce((acc, classKey) => {
    const targetClass = getNextClassKey(classKey)
    if (!targetClass) return acc

    acc[classKey] = (promotionCandidatesByClass[classKey] || [])
      .filter(student => !processedStudentIds.has(student.id))

    return acc
  }, {})

  const pendingTotal = Object.values(pendingStudentsByClass)
    .reduce((sum, students) => sum + students.length, 0)

  const acceptedTotal = Object.values(directorWorkspace.assignedByClass || {})
    .flat()
    .filter(student => student.transferType === 'promotion')
    .length

  const refusedTotal = Object.values(directorWorkspace.refusedByClass || {})
    .reduce((sum, students) => sum + students.length, 0)

  const gsFinalStudents = directorWorkspace.rosterByClass['GS-FINALE'] || []
  const orientationDoneCount = gsFinalStudents.filter(
    student => orientationResultsByStudent[student.id]?.recommended
  ).length

  if (loading) {
    return (
      <div style={pageStyle}>
        <section style={heroStyle}>
          <span style={heroBadgeStyle}>Direction</span>
          <h1 style={heroTitleStyle}>Rapport de passage</h1>
          <p style={heroTextStyle}>
            Chargement des classes et des élèves proposés pour le passage de niveau...
          </p>
        </section>
      </div>
    )
  }

  if (error) {
    return (
      <div style={pageStyle}>
        <section style={heroStyle}>
          <span style={heroBadgeStyle}>Direction</span>
          <h1 style={heroTitleStyle}>Rapport de passage</h1>
          <p style={heroTextStyle}>{error}</p>
        </section>
      </div>
    )
  }

  return (
    <div style={pageStyle}>
      <section style={heroStyle}>
        <span style={heroBadgeStyle}>Direction</span>
        <h1 style={heroTitleStyle}>Rapport de passage par classe</h1>
        <p style={heroTextStyle}>
          La directrice valide les passages de niveau. Quand un élève est accepté,
          il disparaît de la liste de sa classe actuelle et apparaît dans le niveau suivant.
          Seuls les élèves ayant atteint le seuil dans la dernière évaluation de classe
          apparaissent dans cette liste.
        </p>

        <div style={{ marginTop: 24, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleToggleHistory}
            style={{
              border: historyOpen ? '1px solid rgba(255,255,255,0.18)' : 'none',
              borderRadius: 12,
              padding: '12px 18px',
              background: historyOpen ? 'rgba(255,255,255,0.10)' : '#ffffff',
              color: historyOpen ? '#ffffff' : '#0f766e',
              fontSize: 14,
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: historyOpen ? 'none' : '0 10px 26px rgba(255,255,255,0.18)',
            }}
          >
            {historyOpen ? 'Masquer l’historique' : 'Voir l’historique des évaluations'}
          </button>
        </div>
      </section>

      <section style={statsGridStyle}>
        <StatCard label="En attente" value={pendingTotal} tone="#0f766e" />
        <StatCard label="Passages acceptés" value={acceptedTotal} tone="#2563eb" />
        <StatCard label="Refus / maintien" value={refusedTotal} tone="#dc2626" />
        <StatCard label="Orientations GS finale" value={`${orientationDoneCount}/${gsFinalStudents.length}`} tone="#ba7517" />
      </section>

      {historyOpen && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={panelStyle}>
            <div style={panelHeaderStyle}>
              <div>
                <div style={{ ...sectionTagStyle, background: '#DBEAFE', color: '#1D4ED8' }}>
                  Historique des classes
                </div>
                <h2 style={panelTitleStyle}>Choisir une classe</h2>
                <p style={panelSubStyle}>
                  Consultez les anciens résultats enregistrés pour chaque niveau avec leur date.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {DIRECTOR_CLASS_FLOW.map(classKey => {
                const active = selectedHistoryClass === classKey
                return (
                  <button
                    key={`history-${classKey}`}
                    type="button"
                    onClick={() => handleSelectHistoryClass(classKey)}
                    style={{
                      borderRadius: 999,
                      border: `1px solid ${active ? '#60A5FA' : '#D7E2E8'}`,
                      padding: '9px 14px',
                      background: active ? '#EFF6FF' : '#FFFFFF',
                      color: active ? '#1D4ED8' : '#163A37',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {getClassLabel(classKey)}
                  </button>
                )
              })}
            </div>
          </div>

          <ClassHistoryPanel
            classKey={selectedHistoryClass}
            history={historyByClass[selectedHistoryClass] || []}
            loading={!!historyLoadingByClass[selectedHistoryClass]}
            error={historyErrorByClass[selectedHistoryClass] || ''}
            onRefresh={() => loadClassHistory(selectedHistoryClass)}
          />
        </section>
      )}

      {promotionCandidatesError && (
        <section style={errorNoticeStyle}>
          {promotionCandidatesError}
        </section>
      )}

      <section style={{ display: 'grid', gap: 18 }}>
        {promotionCandidatesLoading ? (
          <div style={emptyStateStyle}>
            Chargement des élèves ayant dépassé le seuil dans les évaluations...
          </div>
        ) : DIRECTOR_CLASS_FLOW.filter(classKey => getNextClassKey(classKey)).map(classKey => {
          const targetClass = getNextClassKey(classKey)
          const students = pendingStudentsByClass[classKey] || []

          return (
            <div key={classKey} style={panelStyle}>
              <div style={panelHeaderStyle}>
                <div>
                  <div style={sectionTagStyle}>Classe d'origine</div>
                  <h2 style={panelTitleStyle}>{getClassLabel(classKey)}</h2>
                  <p style={panelSubStyle}>
                    Passage vers {getClassLabel(targetClass)}
                  </p>
                </div>
                <div style={counterStyle}>
                  {students.length} en attente
                </div>
              </div>

              {students.length === 0 ? (
                <div style={emptyStateStyle}>
                  Aucun élève n'a dépassé le seuil dans la dernière évaluation de cette classe.
                </div>
              ) : (
                <div style={studentGridStyle}>
                  {students.map(student => (
                    <div key={student.id} style={studentCardStyle}>
                      <div>
                        <div style={studentNameStyle}>{student.name}</div>
                        <div style={studentMetaStyle}>ID: {student.id}</div>
                      </div>

                      <div style={actionsRowStyle}>
                        <button
                          type="button"
                          onClick={() => acceptDirectorPromotion(classKey, student)}
                          style={acceptButtonStyle}
                        >
                          Accepter
                        </button>
                        <button
                          type="button"
                          onClick={() => refuseDirectorPromotion(classKey, student)}
                          style={refuseButtonStyle}
                        >
                          Refuser
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </section>

      <section style={panelStyle}>
        <div style={panelHeaderStyle}>
          <div>
            <div style={{ ...sectionTagStyle, background: '#faeeda', color: '#8a560f' }}>
              Orientation GS finale
            </div>
            <h2 style={panelTitleStyle}>Formation choisie selon l'évaluation</h2>
            <p style={panelSubStyle}>
              Cette liste affiche pour chaque élève de Grande Section Finale
              la formation recommandée selon son score d'orientation.
            </p>
          </div>
          <div style={{ ...counterStyle, background: '#fff8eb', color: '#8a560f' }}>
            {orientationDoneCount} évaluation(s) enregistrée(s)
          </div>
        </div>

        {gsFinalStudents.length === 0 ? (
          <div style={emptyStateStyle}>
            Aucun élève trouvé dans la Grande Section Finale.
          </div>
        ) : (
          <div style={studentGridStyle}>
            {gsFinalStudents.map(student => {
              const orientation = orientationResultsByStudent[student.id]
              const config = GS_FINAL_SPECIALIZATION_CONFIG[orientation?.recommended] || null
              const sortedScores = Object.entries(orientation?.scores || {})
                .sort((a, b) => b[1] - a[1])

              return (
                <div
                  key={`orientation-${student.id}`}
                  style={{
                    ...studentCardStyle,
                    background: config?.bg || '#fffdf8',
                    borderColor: config?.color ? `${config.color}44` : '#f5e3ba',
                  }}
                >
                  <div>
                    <div style={studentNameStyle}>{student.name}</div>
                    <div style={studentMetaStyle}>ID: {student.id}</div>
                  </div>

                  {orientation?.recommended ? (
                    <>
                      <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        alignSelf: 'flex-start',
                        padding: '8px 12px',
                        borderRadius: 999,
                        background: config?.color || '#b45309',
                        color: '#fff',
                        fontSize: 13,
                        fontWeight: 700,
                      }}>
                        <span>{config?.emoji || '🎯'}</span>
                        <span>{config?.label || orientation.recommended}</span>
                      </div>

                      {sortedScores.length > 0 && (
                        <div style={{ display: 'grid', gap: 8 }}>
                          {sortedScores.map(([label, score]) => {
                            const scoreConfig = GS_FINAL_SPECIALIZATION_CONFIG[label] || {}
                            return (
                              <div key={`${student.id}-${label}`}>
                                <div style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  fontSize: 12,
                                  marginBottom: 4,
                                  color: '#5f4b2b',
                                }}>
                                  <span>{scoreConfig.emoji || '•'} {label}</span>
                                  <strong style={{ color: scoreConfig.color || '#8a560f' }}>
                                    {Number(score).toFixed(2)}/5
                                  </strong>
                                </div>
                                <div style={{
                                  background: '#f3eadb',
                                  borderRadius: 999,
                                  height: 8,
                                  overflow: 'hidden',
                                }}>
                                  <div style={{
                                    width: `${(Number(score) / 5) * 100}%`,
                                    height: '100%',
                                    background: scoreConfig.color || '#8a560f',
                                    borderRadius: 999,
                                  }} />
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}

                      <div style={studentMetaStyle}>
                        Recommandation mise à jour selon l'évaluation d'orientation.
                      </div>
                    </>
                  ) : (
                    <div style={orientationPendingStyle}>
                      Évaluation d'orientation non encore enregistrée pour cet élève.
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section style={twoColumnsStyle}>
        <div style={panelStyle}>
          <div style={panelHeaderStyle}>
            <div>
              <div style={sectionTagStyle}>Mises à jour</div>
              <h2 style={panelTitleStyle}>Niveaux de destination</h2>
            </div>
          </div>

          <div style={{ display: 'grid', gap: 14 }}>
            {DIRECTOR_CLASS_FLOW.map(classKey => {
              const assigned = directorWorkspace.assignedByClass[classKey] || []

              return (
                <div key={classKey} style={subPanelStyle}>
                  <div style={subPanelHeaderStyle}>
                    <strong>{getClassLabel(classKey)}</strong>
                    <span style={subCounterStyle}>{assigned.length} ajoutés</span>
                  </div>

                  {assigned.length === 0 ? (
                    <div style={miniEmptyStateStyle}>Aucun élève ajouté dans ce niveau.</div>
                  ) : (
                    <div style={{ display: 'grid', gap: 10 }}>
                      {assigned.map(student => (
                        <div key={`${classKey}-${student.id}`} style={assignedItemStyle}>
                          <div style={studentNameStyle}>{student.name}</div>
                          <div style={studentMetaStyle}>
                            {student.transferType === 'candidature'
                              ? 'Ajouté depuis la page candidature'
                              : `Passé depuis ${getClassLabel(student.sourceClass)}`}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        <div style={panelStyle}>
          <div style={panelHeaderStyle}>
            <div>
              <div style={sectionTagStyle}>Decisions</div>
              <h2 style={panelTitleStyle}>Refus et maintien</h2>
            </div>
          </div>

          <div style={{ display: 'grid', gap: 14 }}>
            {DIRECTOR_CLASS_FLOW.filter(classKey => getNextClassKey(classKey)).map(classKey => {
              const refused = directorWorkspace.refusedByClass[classKey] || []

              return (
                <div key={classKey} style={subPanelStyle}>
                  <div style={subPanelHeaderStyle}>
                    <strong>{getClassLabel(classKey)}</strong>
                    <span style={{ ...subCounterStyle, background: '#fee2e2', color: '#b91c1c' }}>
                      {refused.length} refusés
                    </span>
                  </div>

                  {refused.length === 0 ? (
                    <div style={miniEmptyStateStyle}>Aucun refus pour cette classe.</div>
                  ) : (
                    <div style={{ display: 'grid', gap: 10 }}>
                      {refused.map(student => (
                        <div key={`${classKey}-${student.id}`} style={refusedItemStyle}>
                          <div style={studentNameStyle}>{student.name}</div>
                          <div style={studentMetaStyle}>Maintenu dans {getClassLabel(classKey)}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </section>
    </div>
  )
}

function StatCard({ label, value, tone }) {
  return (
    <div style={{ ...panelStyle, padding: 20 }}>
      <div style={{ fontSize: 13, color: '#64748b', marginBottom: 10 }}>{label}</div>
      <div style={{ fontSize: 34, fontWeight: 800, color: tone }}>{value}</div>
    </div>
  )
}

const pageStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 24,
}

const heroStyle = {
  background: 'linear-gradient(135deg, #0f4c45 0%, #0f766e 55%, #14b8a6 100%)',
  borderRadius: 24,
  padding: '36px 32px',
  color: '#fff',
  boxShadow: '0 16px 38px rgba(15,118,110,0.24)',
}

const heroBadgeStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '5px 12px',
  borderRadius: 999,
  background: 'rgba(255,255,255,0.18)',
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: 0.6,
  textTransform: 'uppercase',
}

const heroTitleStyle = {
  fontSize: 34,
  fontWeight: 900,
  margin: '16px 0 10px',
}

const heroTextStyle = {
  maxWidth: 760,
  lineHeight: 1.7,
  color: 'rgba(255,255,255,0.86)',
  fontSize: 15,
}

const statsGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
  gap: 16,
}

const panelStyle = {
  background: '#fff',
  borderRadius: 22,
  padding: 22,
  border: '1px solid #dbe7e5',
  boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
}

const panelHeaderStyle = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'flex-start',
  gap: 16,
  marginBottom: 18,
  flexWrap: 'wrap',
}

const panelTitleStyle = {
  fontSize: 22,
  fontWeight: 800,
  color: '#103431',
  margin: '6px 0 4px',
}

const panelSubStyle = {
  fontSize: 14,
  color: '#5f7b78',
  lineHeight: 1.5,
}

const sectionTagStyle = {
  display: 'inline-flex',
  padding: '4px 10px',
  borderRadius: 999,
  background: '#ddf5f0',
  color: '#0f766e',
  fontSize: 11,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: 0.7,
}

const counterStyle = {
  padding: '8px 14px',
  borderRadius: 999,
  background: '#effcf7',
  color: '#0f766e',
  fontSize: 13,
  fontWeight: 700,
}

const studentGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
  gap: 14,
}

const studentCardStyle = {
  borderRadius: 18,
  border: '1px solid #d9ece9',
  background: '#f8fcfb',
  padding: 16,
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
}

const studentNameStyle = {
  fontSize: 16,
  fontWeight: 700,
  color: '#113936',
}

const studentMetaStyle = {
  marginTop: 4,
  fontSize: 12,
  color: '#6b7f7d',
  lineHeight: 1.5,
}

const actionsRowStyle = {
  display: 'flex',
  gap: 10,
  flexWrap: 'wrap',
}

const acceptButtonStyle = {
  flex: 1,
  minWidth: 110,
  border: 'none',
  borderRadius: 12,
  padding: '10px 14px',
  background: 'linear-gradient(135deg, #0f766e, #14b8a6)',
  color: '#fff',
  fontWeight: 700,
  fontSize: 14,
}

const refuseButtonStyle = {
  flex: 1,
  minWidth: 110,
  border: '1px solid #fecaca',
  borderRadius: 12,
  padding: '10px 14px',
  background: '#fff5f5',
  color: '#b91c1c',
  fontWeight: 700,
  fontSize: 14,
}

const emptyStateStyle = {
  borderRadius: 16,
  padding: '18px 16px',
  background: '#f6fbfa',
  border: '1px dashed #c7ded9',
  color: '#5f7b78',
}

const errorNoticeStyle = {
  borderRadius: 16,
  padding: '18px 16px',
  background: '#fef2f2',
  border: '1px solid #fecaca',
  color: '#991b1b',
}

const twoColumnsStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
  gap: 18,
}

const subPanelStyle = {
  borderRadius: 16,
  padding: 16,
  background: '#f8fafc',
  border: '1px solid #e2e8f0',
}

const subPanelHeaderStyle = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 12,
  marginBottom: 12,
  flexWrap: 'wrap',
}

const subCounterStyle = {
  padding: '6px 10px',
  borderRadius: 999,
  background: '#e0f2fe',
  color: '#0369a1',
  fontSize: 12,
  fontWeight: 700,
}

const miniEmptyStateStyle = {
  fontSize: 13,
  color: '#64748b',
}

const assignedItemStyle = {
  borderRadius: 14,
  padding: 12,
  background: '#eff6ff',
  border: '1px solid #bfdbfe',
}

const refusedItemStyle = {
  borderRadius: 14,
  padding: 12,
  background: '#fef2f2',
  border: '1px solid #fecaca',
}

const orientationPendingStyle = {
  borderRadius: 14,
  padding: '12px 14px',
  background: '#fff8eb',
  border: '1px dashed #f4c878',
  color: '#8a560f',
  fontSize: 13,
  lineHeight: 1.6,
}
