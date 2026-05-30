import { useEffect, useRef, useState } from 'react'
import { enseignantesApi, evalApi, studentsApi } from '../api/client'
import EvaluationForm from '../components/EvaluationForm'
import DirectorSummary from '../components/DirectorSummary'
import RadarChart from '../components/RadarChart'
import ReportViewer from '../components/ReportViewer'
import { useEvaluation } from '../hooks/useEvaluation'
import { useApp } from '../context/AppContext'
import { useProfile } from '../context/ProfileContext'
import StudentSelector from '../components/StudentSelector'
import { CLASS_SUBMISSION_STEPS } from '../constants/submissionProgress'
import { buildEvaluationStudentRoster } from '../utils/evaluationRoster'

const CLASS_KEY_BY_NIVEAU_ID = {
  niveau_1: 'PS-1',
  niveau_2: 'PS-2',
  niveau_3: 'PS-3',
  niveau_4: 'MS-1',
  niveau_5: 'MS-2',
  niveau_6: 'MS-3',
  niveau_7: 'GS-1',
  niveau_8: 'GS-FINALE',
}

function formatScore(value) {
  const numeric = Number(value || 0)
  return Number.isInteger(numeric) ? `${numeric}` : numeric.toFixed(1)
}

function getTeacherClassKey(teacher) {
  if (!teacher) return ''
  return (
    teacher.classKey ||
    CLASS_KEY_BY_NIVEAU_ID[teacher.niveauId] ||
    CLASS_KEY_BY_NIVEAU_ID[teacher.niveau?.id] ||
    ''
  )
}

export default function ClassDashboardPage() {
  const [classKey, setClassKey] = useState(null)
  const [students, setStudents] = useState([])
  const [currentIdx, setCurrentIdx] = useState(0)
  const [allScores, setAllScores] = useState({})
  const [phase, setPhase] = useState('select') // select | evaluate | results
  const [expandedStudentId, setExpandedStudentId] = useState(null)
  const [studentDetailsById, setStudentDetailsById] = useState({})
  const [loadingDetailsById, setLoadingDetailsById] = useState({})
  const [detailErrorsById, setDetailErrorsById] = useState({})
  const [autoLoadingClass, setAutoLoadingClass] = useState(true)
  const [autoLoadingError, setAutoLoadingError] = useState('')
  const classSubmitLockRef = useRef(false)
  const { classResults, setClassResults, error, setError, directorWorkspace } = useApp()
  const { submitClass, submitting, submissionProgress } = useEvaluation()
  const { profile } = useProfile()

  const loadClassStudents = async (ck) => {
    setError(null)
    setAutoLoadingError('')
    setClassResults(null)
    setExpandedStudentId(null)
    setStudentDetailsById({})
    setLoadingDetailsById({})
    setDetailErrorsById({})
    setClassKey(ck)
    const res = await studentsApi.getStudentsByClass(ck)
    setStudents(
      buildEvaluationStudentRoster(
        ck,
        res.data.students || [],
        directorWorkspace.assignedByClass
      )
    )
    setCurrentIdx(0)
    setAllScores({})
    setPhase('evaluate')
    classSubmitLockRef.current = false
  }

  const handleClassSelect = async (ck) => {
    await loadClassStudents(ck)
  }

  useEffect(() => {
    let cancelled = false

    async function loadTeacherClass() {
      if (profile?.role !== 'ENSEIGNANTE' || !profile?.userId) {
        setAutoLoadingClass(false)
        return
      }

      setAutoLoadingClass(true)
      setAutoLoadingError('')

      try {
        const teacherResponse = await enseignantesApi.getById(profile.userId)
        const teacherClassKey = getTeacherClassKey(teacherResponse.data)

        if (!teacherClassKey) {
          throw new Error("Classe introuvable pour cette enseignante.")
        }

        if (cancelled) return
        await loadClassStudents(teacherClassKey)
      } catch (loadError) {
        if (cancelled) return
        setAutoLoadingError(
          loadError.response?.data?.detail ||
          "Impossible de charger automatiquement la classe liée à votre profil."
        )
      } finally {
        if (!cancelled) {
          setAutoLoadingClass(false)
        }
      }
    }

    if (phase === 'select') {
      loadTeacherClass()
    }

    return () => {
      cancelled = true
    }
  }, [phase, profile?.role, profile?.userId])

  const handleStudentScores = async (scores) => {
    const student = students[currentIdx]
    const updated = { ...allScores, [student.id]: scores }
    setAllScores(updated)

    if (currentIdx + 1 < students.length) {
      setCurrentIdx(currentIdx + 1)
      return { advanced: true }
    } else {
      if (classSubmitLockRef.current) {
        return false
      }
      classSubmitLockRef.current = true

      // All students scored — submit
      const evaluations = students.map(s => ({
        student_id: s.id,
        class_key: classKey,
        scores: updated[s.id] || {},
      }))
      const result = await submitClass(classKey, evaluations, {
        progressSteps: CLASS_SUBMISSION_STEPS,
      })
      if (result) {
        setExpandedStudentId(null)
        setPhase('results')
      } else {
        classSubmitLockRef.current = false
      }
      return result
    }
  }

  const handleToggleDetails = async (studentResult) => {
    const studentId = studentResult.student.id
    const isExpanded = expandedStudentId === studentId

    setExpandedStudentId(isExpanded ? null : studentId)
    if (isExpanded || studentDetailsById[studentId] || loadingDetailsById[studentId]) {
      return
    }

    setLoadingDetailsById(prev => ({ ...prev, [studentId]: true }))
    setDetailErrorsById(prev => ({ ...prev, [studentId]: null }))

    try {
      const res = await evalApi.evaluateIndividual({
        student_id: studentId,
        class_key: classKey,
        scores: studentResult.scores,
        persist: false,
      })

      setStudentDetailsById(prev => ({
        ...prev,
        [studentId]: res.data,
      }))
    } catch (detailError) {
      setDetailErrorsById(prev => ({
        ...prev,
        [studentId]: detailError.response?.data?.detail || "Impossible de charger les détails de l'élève.",
      }))
    } finally {
      setLoadingDetailsById(prev => ({ ...prev, [studentId]: false }))
    }
  }

  const phaseProgress = phase === 'evaluate' && students.length > 0
    ? Math.round((currentIdx / students.length) * 100)
    : 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>

      {/* ── Hero ── */}
      <section style={{
        background: phase === 'results'
          ? 'linear-gradient(135deg, #064e3b 0%, #065f46 55%, #059669 100%)'
          : 'linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #4f46e5 100%)',
        borderRadius: 24,
        padding: '36px 32px',
        color: '#fff',
        boxShadow: phase === 'results'
          ? '0 16px 38px rgba(5,150,105,0.24)'
          : '0 16px 38px rgba(79,70,229,0.24)',
        position: 'relative',
        overflow: 'hidden',
        transition: 'background 0.4s',
      }}>
        <div style={{ position: 'absolute', top: -40, right: -40, width: 200, height: 200, borderRadius: '50%', background: 'rgba(255,255,255,0.05)', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', bottom: -60, right: 80, width: 160, height: 160, borderRadius: '50%', background: 'rgba(255,255,255,0.04)', pointerEvents: 'none' }} />
        <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '5px 12px', borderRadius: 999,
              background: 'rgba(255,255,255,0.18)',
              fontSize: 12, fontWeight: 700, letterSpacing: 0.6, textTransform: 'uppercase',
            }}>
              {phase === 'select' ? 'Sélection' : phase === 'evaluate' ? `${classKey} · ${currentIdx + 1}/${students.length}` : `${classKey} · Résultats`}
            </span>
            <h1 style={{ fontSize: 30, fontWeight: 900, margin: '12px 0 8px' }}>
              {phase === 'results' ? '🏆 Résultats de la classe' : '👥 Mode classe'}
            </h1>
            <p style={{ maxWidth: 520, lineHeight: 1.7, color: 'rgba(255,255,255,0.82)', fontSize: 15, margin: 0 }}>
              {phase === 'select' && 'Chargement de votre classe en cours…'}
              {phase === 'evaluate' && `Évaluez chaque élève l'un après l'autre. La progression est sauvegardée automatiquement.`}
              {phase === 'results' && 'Tous les élèves ont été évalués. Consultez le classement et les rapports détaillés.'}
            </p>
          </div>
          {phase === 'evaluate' && students.length > 0 && (
            <div style={{
              background: 'rgba(255,255,255,0.12)', borderRadius: 16,
              padding: '14px 22px', flexShrink: 0, minWidth: 130, textAlign: 'center',
            }}>
              <div style={{ fontSize: 28, fontWeight: 900 }}>{currentIdx + 1}<span style={{ fontSize: 16, fontWeight: 600, opacity: 0.7 }}>/{students.length}</span></div>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.7)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 2 }}>élèves</div>
              <div style={{ marginTop: 8, background: 'rgba(255,255,255,0.2)', borderRadius: 4, height: 4 }}>
                <div style={{ width: `${phaseProgress}%`, height: '100%', background: '#a5f3fc', borderRadius: 4, transition: 'width 0.4s' }} />
              </div>
            </div>
          )}
          {phase === 'results' && classResults && (
            <div style={{
              background: 'rgba(255,255,255,0.12)', borderRadius: 16,
              padding: '14px 22px', flexShrink: 0, textAlign: 'center',
            }}>
              <div style={{ fontSize: 28, fontWeight: 900 }}>{classResults.ranked_students?.length || 0}</div>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.7)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 2 }}>élèves évalués</div>
            </div>
          )}
        </div>
      </section>

      {phase === 'select' && (
        <div style={{
          background: '#fff', borderRadius: 22,
          boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
          border: '1px solid #e2e8f0', overflow: 'hidden',
        }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 12,
            padding: '16px 22px',
            background: '#eef2ff',
            borderBottom: '1px solid #c7d2fe',
          }}>
            <div style={{
              width: 36, height: 36, borderRadius: 10,
              background: '#fff', border: '1.5px solid #c7d2fe',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 17, flexShrink: 0, boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
            }}>👥</div>
            <div style={{ fontWeight: 800, fontSize: 15, color: '#4f46e5' }}>
              {autoLoadingClass ? 'Chargement de votre classe…' : 'Sélectionner la classe à évaluer'}
            </div>
          </div>
          <div style={{ padding: '20px 22px' }}>
            {autoLoadingClass ? (
              <div style={{ background: '#f8fafc', borderRadius: 12, padding: 18, color: '#607180', fontSize: 14, lineHeight: 1.7 }}>
                Chargement automatique de la liste des élèves pour {profile?.niveauNom || 'votre niveau'}...
              </div>
            ) : (
              <>
                {autoLoadingError && (
                  <div style={{ marginBottom: 16, background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10, padding: '12px 14px', fontSize: 13, color: '#991B1B', lineHeight: 1.6 }}>
                    ⚠ {autoLoadingError}
                  </div>
                )}
                <StudentSelector onClassSelect={handleClassSelect} onStudentSelect={() => {}} />
              </>
            )}
          </div>
        </div>
      )}

      {phase === 'evaluate' && students.length === 0 && (
        <div style={{ background: '#fff', borderRadius: 22, padding: 40, boxShadow: '0 10px 30px rgba(15,23,42,0.06)', border: '1px solid #e2e8f0', textAlign: 'center' }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>🔍</div>
          <p style={{ fontSize: 14, color: '#9ca3af' }}>Aucun élève trouvé pour la classe {classKey}.</p>
        </div>
      )}

      {phase === 'evaluate' && students[currentIdx] && (
        <div style={{
          background: '#fff', borderRadius: 22,
          boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
          border: '1px solid #e2e8f0', overflow: 'hidden',
        }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 12,
            padding: '16px 22px',
            background: '#f0fdfa',
            borderBottom: '1px solid #99f6e4',
          }}>
            <div style={{
              width: 36, height: 36, borderRadius: 10,
              background: '#fff', border: '1.5px solid #99f6e4',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 17, flexShrink: 0, boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
            }}>📝</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 800, fontSize: 15, color: '#0f766e' }}>
                {students[currentIdx].name}
              </div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 1 }}>Élève {currentIdx + 1} sur {students.length}</div>
            </div>
            <span style={{
              background: '#ccfbf1', color: '#0f766e', borderRadius: 20,
              padding: '4px 12px', fontSize: 12, fontWeight: 700,
            }}>
              {classKey}
            </span>
          </div>

          <div style={{ padding: '0 22px' }}>
            <div style={{ background: '#f0fdfa', borderRadius: 4, height: 5, margin: '16px 0' }}>
              <div style={{
                width: `${(currentIdx / students.length) * 100}%`,
                height: '100%', background: '#0d9488', borderRadius: 4,
                transition: 'width 0.4s',
              }} />
            </div>
          </div>

          <div style={{ padding: '0 22px 22px' }}>
            <EvaluationForm
              key={`${classKey}-${students[currentIdx].id}`}
              classKey={classKey}
              student={students[currentIdx]}
              onSubmit={handleStudentScores}
              submitting={submitting}
              submissionProgress={submissionProgress}
            />

            {error && (
              <div style={{ marginTop: 16, background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10, padding: '12px 14px', fontSize: 13, color: '#991B1B', lineHeight: 1.6 }}>
                ⚠ {error}
              </div>
            )}
          </div>
        </div>
      )}

      {phase === 'results' && classResults && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <DirectorSummary
            classKey={classKey}
            summary={classResults.director_summary}
            classAverage={classResults.class_average}
            rankedStudents={classResults.ranked_students}
          />

          <div style={{
            background: '#fff', borderRadius: 22,
            boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
            border: '1px solid #e2e8f0', overflow: 'hidden',
          }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '16px 22px',
              background: '#f0fdf4',
              borderBottom: '1px solid #bbf7d0',
            }}>
              <div style={{
                width: 36, height: 36, borderRadius: 10,
                background: '#fff', border: '1.5px solid #bbf7d0',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 17, flexShrink: 0, boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
              }}>🏆</div>
              <div style={{ fontWeight: 800, fontSize: 15, color: '#15803d' }}>
                Résultats des élèves
              </div>
            </div>
            <div style={{ padding: '20px 22px' }}>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {classResults.ranked_students.map(r => {
                const isExpanded = expandedStudentId === r.student.id
                const passed = r.result.promotion_eligible
                const scoreColor = r.result.percentage >= 70 ? '#1D9E75' : r.result.percentage >= 50 ? '#EF9F27' : '#E24B4A'
                const detailData = studentDetailsById[r.student.id]
                const detailError = detailErrorsById[r.student.id]
                const isLoadingDetails = !!loadingDetailsById[r.student.id]

                return (
                  <div key={r.student.id} style={{
                    border: '1px solid #ECEAFB',
                    borderRadius: 14,
                    overflow: 'hidden',
                    background: '#FCFCFF',
                  }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: 16,
                      flexWrap: 'wrap',
                    }}>
                      <span style={{
                        width: 32, height: 32, borderRadius: '50%',
                        background: r.rank <= 3 ? '#534AB7' : '#EDEBFF',
                        color: r.rank <= 3 ? '#fff' : '#534AB7',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 12, fontWeight: 700, flexShrink: 0,
                      }}>
                        {r.rank}
                      </span>

                      <div style={{ flex: 1, minWidth: 180 }}>
                        <div style={{ fontSize: 15, fontWeight: 700, color: '#1a1640' }}>
                          {r.student.name}
                        </div>
                        <div style={{ fontSize: 12, color: '#888', marginTop: 4 }}>
                          Score obtenu : {formatScore(r.result.total_score)} / {formatScore(r.result.required_score)} requis
                        </div>
                      </div>

                      <div style={{
                        fontSize: 14, fontWeight: 700, color: scoreColor,
                        minWidth: 76, textAlign: 'right',
                      }}>
                        {r.result.percentage.toFixed(1)}%
                      </div>

                      <span style={{
                        fontSize: 11,
                        borderRadius: 999,
                        padding: '6px 10px',
                        fontWeight: 700,
                        background: passed ? '#EAF3DE' : '#FEF2F2',
                        color: passed ? '#27500A' : '#B42318',
                      }}>
                        {passed ? 'Seuil dépassé' : 'Sous le seuil'}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleToggleDetails(r)}
                        style={{
                          border: 'none',
                          borderRadius: 10,
                          padding: '10px 14px',
                          background: isExpanded ? '#1a1640' : '#534AB7',
                          color: '#fff',
                          fontSize: 13,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {isExpanded ? 'Masquer les détails' : 'Plus de détails'}
                      </button>
                    </div>

                    {isExpanded && (
                      <div style={{
                        borderTop: '1px solid #ECEAFB',
                        padding: 16,
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                        gap: 16,
                        background: '#fff',
                      }}>
                        <RadarChart
                          categories={detailData?.radar?.categories || r.radar?.categories}
                          studentScores={detailData?.radar?.student_scores || r.radar?.student_scores}
                          maxScores={detailData?.radar?.max_scores || r.radar?.max_scores}
                          studentName={detailData?.student?.name || r.student?.name}
                        />

                        {isLoadingDetails ? (
                          <div style={{
                            background: '#fff',
                            borderRadius: 16,
                            border: '1px solid #EEEDFE',
                            boxShadow: '0 2px 16px rgba(83,74,183,0.10)',
                            padding: 28,
                            color: '#666',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            minHeight: 220,
                            textAlign: 'center',
                            lineHeight: 1.7,
                          }}>
                            Chargement des détails pédagogiques de l'élève...
                          </div>
                        ) : detailError ? (
                          <div style={{
                            background: '#FEF2F2',
                            borderRadius: 16,
                            border: '1px solid #FECACA',
                            padding: 20,
                            color: '#991B1B',
                            minHeight: 220,
                            lineHeight: 1.7,
                          }}>
                            ⚠ {detailError}
                          </div>
                        ) : (
                          <ReportViewer
                            result={detailData?.result || r.result}
                            aiReport={detailData?.ai_report}
                            chartExplanation={detailData?.chart_explanation}
                            student={detailData?.student || r.student}
                            promotionEligible={detailData?.promotion_eligible ?? r.result?.promotion_eligible}
                          />
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    )}
  </div>
  )
}
