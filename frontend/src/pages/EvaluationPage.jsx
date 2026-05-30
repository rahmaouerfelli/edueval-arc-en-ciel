import { useEffect, useState } from 'react'
import StudentSelector from '../components/StudentSelector'
import EvaluationForm from '../components/EvaluationForm'
import RadarChart from '../components/RadarChart'
import ReportViewer from '../components/ReportViewer'
import AIChat from '../components/AIChat'
import StudentHistoryPanel from '../components/StudentHistoryPanel'
import { useEvaluation } from '../hooks/useEvaluation'
import { useApp } from '../context/AppContext'
import { useProfile } from '../context/ProfileContext'
import { enseignantesApi, evalApi } from '../api/client'
import { INDIVIDUAL_SUBMISSION_STEPS } from '../constants/submissionProgress'
import { getBriefChartInterpretation } from '../utils/reportFormatting'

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

function getTeacherClassKey(teacher) {
  if (!teacher) return ''
  return (
    teacher.classKey ||
    CLASS_KEY_BY_NIVEAU_ID[teacher.niveauId] ||
    CLASS_KEY_BY_NIVEAU_ID[teacher.niveau?.id] ||
    ''
  )
}

export default function EvaluationPage() {
  const [classKey, setClassKey]   = useState(null)
  const [student, setStudent]     = useState(null)
  const [teacherClassKey, setTeacherClassKey] = useState('')
  const [autoLoadingClass, setAutoLoadingClass] = useState(true)
  const [autoLoadingError, setAutoLoadingError] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyEntries, setHistoryEntries] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const { evaluationResult, setEvaluationResult, error, setError } = useApp()
  const { submitIndividual, submitting, submissionProgress } = useEvaluation()
  const { profile } = useProfile()

  const resetHistory = () => {
    setHistoryOpen(false)
    setHistoryEntries([])
    setHistoryLoading(false)
    setHistoryError('')
  }

  const handleClassSelect = (ck) => {
    setClassKey(ck)
    setStudent(null)
    setEvaluationResult(null)
    setError(null)
    resetHistory()
  }

  const handleStudentSelect = (s) => {
    setStudent(s)
    setEvaluationResult(null)
    setError(null)
    resetHistory()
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
        const resolvedClassKey = getTeacherClassKey(teacherResponse.data)

        if (!resolvedClassKey) {
          throw new Error("Classe introuvable pour cette enseignante.")
        }

        if (cancelled) return
        setTeacherClassKey(resolvedClassKey)
      } catch (loadError) {
        if (cancelled) return
        setTeacherClassKey('')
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

    loadTeacherClass()

    return () => {
      cancelled = true
    }
  }, [profile?.role, profile?.userId])

  const handleScores = async (scores) => {
    const result = await submitIndividual(student.id, classKey, scores, {
      progressSteps: INDIVIDUAL_SUBMISSION_STEPS,
    })
    if (result && historyOpen) {
      await loadHistory()
    }
    return result
  }

  const loadHistory = async ({ openPanel = false } = {}) => {
    if (!student?.id) return
    if (openPanel) setHistoryOpen(true)

    setHistoryLoading(true)
    setHistoryError('')
    try {
      const res = await evalApi.getStudentHistory(student.id, 20)
      setHistoryEntries(res.data.history || [])
    } catch (historyRequestError) {
      setHistoryError(
        historyRequestError.response?.data?.detail ||
        "Impossible de charger l'historique de cet élève."
      )
    } finally {
      setHistoryLoading(false)
    }
  }

  const handleToggleHistory = async () => {
    if (!student?.id) return

    const nextOpen = !historyOpen
    setHistoryOpen(nextOpen)
    if (nextOpen && historyEntries.length === 0 && !historyLoading) {
      await loadHistory()
    }
  }

  const radar = evaluationResult?.radar

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>

      {/* ── Hero ── */}
      <section style={{
        background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #4f46e5 100%)',
        borderRadius: 24,
        padding: '36px 32px',
        color: '#fff',
        boxShadow: '0 16px 38px rgba(79,70,229,0.24)',
        position: 'relative',
        overflow: 'hidden',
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
              {classKey || 'Enseignante'}
            </span>
            <h1 style={{ fontSize: 30, fontWeight: 900, margin: '12px 0 8px' }}>
              👤 Évaluation individuelle
            </h1>
            <p style={{ maxWidth: 520, lineHeight: 1.7, color: 'rgba(255,255,255,0.82)', fontSize: 15, margin: 0 }}>
              Sélectionnez un élève, renseignez ses scores et obtenez un rapport pédagogique IA avec graphique radar.
            </p>
          </div>
          {student && (
            <div style={{
              background: 'rgba(255,255,255,0.12)', borderRadius: 16,
              padding: '14px 20px', flexShrink: 0,
            }}>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.65)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 4 }}>Élève sélectionné</div>
              <div style={{ fontSize: 18, fontWeight: 800 }}>{student.name}</div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)', marginTop: 2 }}>{classKey}</div>
            </div>
          )}
        </div>
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, alignItems: 'start' }}>

      {/* LEFT */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Card title="Sélection de l'élève" icon="👤" accentColor="#4f46e5" accentBg="#eef2ff" accentBorder="#c7d2fe">
          {autoLoadingClass ? (
            <div style={{
              background: '#F8FAFC',
              borderRadius: 12,
              padding: 18,
              color: '#607180',
              fontSize: 14,
              lineHeight: 1.7,
            }}>
              Chargement automatique de la liste des élèves pour {profile?.niveauNom || 'votre niveau'}...
            </div>
          ) : (
            <>
              {autoLoadingError && (
                <div style={{
                  marginBottom: 16,
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  borderRadius: 10,
                  padding: '12px 14px',
                  fontSize: 13,
                  color: '#991B1B',
                  lineHeight: 1.6,
                }}>
                  ⚠ {autoLoadingError}
                </div>
              )}

              <StudentSelector
                onStudentSelect={handleStudentSelect}
                onClassSelect={handleClassSelect}
                fixedClassKey={teacherClassKey}
                fixedClassLabel={profile?.niveauNom}
              />
            </>
          )}

          {student && (
            <div style={{
              marginTop: 16,
              paddingTop: 16,
              borderTop: '1px solid #EEF2F6',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#1a1640' }}>
                  {student.name}
                </div>
                <div style={{ fontSize: 12, color: '#6B7280', marginTop: 4 }}>
                  Classe : {classKey}
                </div>
              </div>

              <button
                type="button"
                onClick={handleToggleHistory}
                style={{
                  border: '1px solid #D6E3EA',
                  borderRadius: 10,
                  padding: '10px 14px',
                  background: historyOpen ? '#1F4E6D' : '#F0F7FA',
                  color: historyOpen ? '#fff' : '#1F4E6D',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {historyOpen ? 'Masquer l’historique' : 'Voir l’historique'}
              </button>
            </div>
          )}
        </Card>

        {classKey && student && (
          <Card title={`Évaluation — ${student.name}`} icon="📝" accentColor="#0f766e" accentBg="#f0fdfa" accentBorder="#99f6e4">
            <EvaluationForm
              key={`${classKey}-${student.id}`}
              classKey={classKey}
              student={student}
              onSubmit={handleScores}
              submitting={submitting}
              submissionProgress={submissionProgress}
            />
          </Card>
        )}

        {evaluationResult && (evaluationResult.ai_report || getBriefChartInterpretation(evaluationResult.chart_explanation)) && (
          <div style={{
            background: '#fff', borderRadius: 22,
            boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
            border: '1px solid #e2e8f0', overflow: 'hidden',
          }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '16px 22px',
              background: '#faf5ff',
              borderBottom: '1px solid #e9d5ff',
            }}>
              <div style={{
                width: 36, height: 36, borderRadius: 10,
                background: '#fff', border: '1.5px solid #e9d5ff',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 17, flexShrink: 0,
                boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
              }}>🤖</div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 15, color: '#7e22ce' }}>Rapport pédagogique</div>
                <div style={{ fontSize: 12, color: '#6b7280', marginTop: 1 }}>Analyse IA approfondie</div>
              </div>
            </div>
            <div style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              {getBriefChartInterpretation(evaluationResult.chart_explanation) && (
                <div style={{
                  padding: '12px 14px',
                  borderRadius: 12,
                  background: '#faf5ff',
                  border: '1px solid #e9d5ff',
                  fontSize: 13,
                  color: '#4c467b',
                  lineHeight: 1.7,
                }}>
                  <strong>Lecture graphique :</strong> {getBriefChartInterpretation(evaluationResult.chart_explanation)}
                </div>
              )}
              {evaluationResult.ai_report && (
                <p style={{ fontSize: 13, color: '#333', lineHeight: 1.8, whiteSpace: 'pre-line', margin: 0 }}>{evaluationResult.ai_report}</p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* RIGHT */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {error && !evaluationResult && (
          <div style={{
            background: '#fff1f2',
            borderRadius: 14, padding: 20,
            boxShadow: '0 1px 6px rgba(0,0,0,0.07)',
            color: '#9f1239',
            border: '1px solid #fecdd3',
            lineHeight: 1.7,
            fontSize: 14,
          }}>
            ⚠ {error}
          </div>
        )}

        {evaluationResult ? (
          <>
            <ReportViewer
              result={evaluationResult.result}
              aiReport={evaluationResult.ai_report}
              chartExplanation={evaluationResult.chart_explanation}
              student={evaluationResult.student}
              promotionEligible={evaluationResult.promotion_eligible}
              hideReport
            />
            {radar && (
              <RadarChart
                categories={radar.categories}
                studentScores={radar.student_scores}
                maxScores={radar.max_scores}
                studentName={evaluationResult.student?.name}
              />
            )}
          </>
        ) : (
          !error && (
          <div style={{
            background: '#fff', borderRadius: 22, padding: 48,
            boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
            textAlign: 'center',
            border: '2px dashed #e2e8f0',
          }}>
            <div style={{ fontSize: 56, marginBottom: 14 }}>📊</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#374151', marginBottom: 6 }}>En attente d'évaluation</div>
            <p style={{ fontSize: 14, color: '#9ca3af', lineHeight: 1.6, margin: 0 }}>
              Le graphique radar et le rapport pédagogique<br />
              apparaîtront ici après l'évaluation.
            </p>
          </div>
          )
        )}

        {historyOpen && student && (
          <StudentHistoryPanel
            student={student}
            history={historyEntries}
            loading={historyLoading}
            error={historyError}
            onRefresh={() => loadHistory()}
          />
        )}

        <AIChat
          context={evaluationResult
            ? `Élève: ${evaluationResult.student?.name}, Score: ${evaluationResult.result?.percentage?.toFixed(1)}%, Classe: ${classKey}`
            : ''}
        />
      </div>
      </div>
    </div>
  )
}

function Card({ title, icon = '📋', accentColor = '#4f46e5', accentBg = '#eef2ff', accentBorder = '#c7d2fe', children }) {
  return (
    <div style={{
      background: '#fff', borderRadius: 22,
      boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
      border: '1px solid #e2e8f0',
      overflow: 'hidden',
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '16px 22px',
        background: accentBg,
        borderBottom: `1px solid ${accentBorder}`,
      }}>
        <div style={{
          width: 36, height: 36, borderRadius: 10,
          background: '#fff',
          border: `1.5px solid ${accentBorder}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 17, flexShrink: 0,
          boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
        }}>
          {icon}
        </div>
        <div style={{ fontWeight: 800, fontSize: 15, color: accentColor }}>
          {title}
        </div>
      </div>
      <div style={{ padding: '20px 22px' }}>
        {children}
      </div>
    </div>
  )
}
