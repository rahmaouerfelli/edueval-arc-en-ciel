import { useState, useEffect } from 'react'
import EvaluationForm from '../components/EvaluationForm'
import { useEvaluation } from '../hooks/useEvaluation'
import { useApp } from '../context/AppContext'
import { studentsApi } from '../api/client'
import { GS_FINAL_SPECIALIZATION_CONFIG } from '../constants/director'
import { ORIENTATION_SUBMISSION_STEPS } from '../constants/submissionProgress'
import { buildEvaluationStudentRoster } from '../utils/evaluationRoster'

const FIXED_CLASS = 'GS-FINALE'

export default function OrientationPage() {
  const [students, setStudents] = useState([])
  const [student, setStudent] = useState(null)
  const {
    evaluationResult,
    setEvaluationResult,
    recordOrientationRecommendation,
    orientationResultsByStudent,
    directorWorkspace,
    error,
    setError,
  } = useApp()
  const { submitIndividual, submitting, submissionProgress } = useEvaluation()

  // Auto-load GS-FINALE students on mount
  useEffect(() => {
    let cancelled = false

    studentsApi.getStudentsByClass(FIXED_CLASS)
      .then(r => {
        if (cancelled) return
        setStudents(
          buildEvaluationStudentRoster(
            FIXED_CLASS,
            r.data.students,
            directorWorkspace.assignedByClass
          )
        )
      })
      .catch(console.error)

    return () => {
      cancelled = true
    }
  }, [directorWorkspace.assignedByClass])

  const handleStudentSelect = (s) => {
    setStudent(s)
    setEvaluationResult(null)
    setError(null)
  }

  const handleScores = async (scores) => {
    const result = await submitIndividual(student.id, FIXED_CLASS, scores, {
      orientationOnly: true,
      progressSteps: ORIENTATION_SUBMISSION_STEPS,
    })
    if (result?.student && result?.specialization) {
      recordOrientationRecommendation(result.student, result.specialization)
    }
    return result
  }

  const activeResult = evaluationResult?.student?.id === student?.id ? evaluationResult : null
  const savedOrientation = student ? orientationResultsByStudent[student.id] : null
  const spec = activeResult?.specialization || (
    savedOrientation
      ? {
          recommended: savedOrientation.recommended,
          scores: savedOrientation.scores,
          report: savedOrientation.report,
        }
      : null
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>

      {/* ── Hero ── */}
      <section style={{
        background: 'linear-gradient(135deg, #451a03 0%, #78350f 55%, #b45309 100%)',
        borderRadius: 24,
        padding: '36px 32px',
        color: '#fff',
        boxShadow: '0 16px 38px rgba(180,83,9,0.28)',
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
              GS-FINALE · Niveau final
            </span>
            <h1 style={{ fontSize: 30, fontWeight: 900, margin: '12px 0 8px' }}>
              🎯 Orientation Grande Section
            </h1>
            <p style={{ maxWidth: 520, lineHeight: 1.7, color: 'rgba(255,255,255,0.82)', fontSize: 15, margin: 0 }}>
              Évaluez chaque élève de GS pour obtenir une recommandation IA sur la filière la plus adaptée parmi les 3 spécialisations.
            </p>
          </div>
          {student && (
            <div style={{
              background: 'rgba(255,255,255,0.12)', borderRadius: 16,
              padding: '14px 20px', flexShrink: 0,
            }}>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.65)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 4 }}>Élève sélectionné</div>
              <div style={{ fontSize: 18, fontWeight: 800 }}>{student.name}</div>
            </div>
          )}
        </div>
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, alignItems: 'start' }}>
      {/* LEFT */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* Class badge + student picker */}
        <div style={{
          background: '#fff', borderRadius: 22,
          boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
          border: '1px solid #e2e8f0', overflow: 'hidden',
        }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 12,
            padding: '16px 22px',
            background: '#fffbeb',
            borderBottom: '1px solid #fde68a',
          }}>
            <div style={{
              width: 36, height: 36, borderRadius: 10,
              background: '#fff', border: '1.5px solid #fde68a',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 17, flexShrink: 0, boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
            }}>🎓</div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 15, color: '#b45309' }}>Grande Section — Niveau Final</div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 1 }}>{students.length} élève{students.length !== 1 ? 's' : ''} à évaluer</div>
            </div>
          </div>
          <div style={{ padding: '20px 22px' }}>
            <p style={{ fontSize: 13, color: '#633806', marginBottom: 16, lineHeight: 1.6, margin: '0 0 16px' }}>
              Sélectionnez un élève pour démarrer l'évaluation d'orientation.
              Le système analysera les 3 filières et recommandera la plus adaptée.
            </p>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: '#b45309', textTransform: 'uppercase', letterSpacing: 0.8, display: 'block', marginBottom: 10 }}>
                Choisir un élève
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {students.map(s => (
                  <button
                    key={s.id}
                    onClick={() => handleStudentSelect(s)}
                    style={{
                      padding: '8px 16px', borderRadius: 22,
                      border: `2px solid ${student?.id === s.id ? '#b45309' : '#fde68a'}`,
                      background: student?.id === s.id ? '#b45309' : '#fffbeb',
                      color: student?.id === s.id ? '#fff' : '#633806',
                      fontSize: 13, fontWeight: 600, cursor: 'pointer',
                      transition: 'all 0.15s',
                      boxShadow: student?.id === s.id ? '0 4px 12px rgba(180,83,9,0.3)' : 'none',
                    }}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {student && (
          <div style={{
            background: '#fff', borderRadius: 22,
            boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
            border: '1px solid #e2e8f0', overflow: 'hidden',
          }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '16px 22px',
              background: '#fffbeb',
              borderBottom: '1px solid #fde68a',
            }}>
              <div style={{
                width: 36, height: 36, borderRadius: 10,
                background: '#fff', border: '1.5px solid #fde68a',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 17, flexShrink: 0, boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
              }}>📋</div>
              <div style={{ fontWeight: 800, fontSize: 15, color: '#b45309' }}>
                Grille d'évaluation — {student.name}
              </div>
            </div>
            <div style={{ padding: '20px 22px' }}>
              <EvaluationForm
                key={student.id}
                classKey={FIXED_CLASS}
                student={student}
                onSubmit={handleScores}
                submitting={submitting}
                submissionProgress={submissionProgress}
              />
            </div>
          </div>
        )}
      </div>

      {/* RIGHT — Results */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {error && !spec && !submitting && (
          <div style={{
            background: '#fff1f2', borderRadius: 12, padding: 22,
            boxShadow: '0 1px 6px rgba(0,0,0,0.07)',
            color: '#9f1239', border: '1px solid #fecdd3',
          }}>
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
              Impossible d'afficher l'orientation
            </div>
            <p style={{ fontSize: 14, lineHeight: 1.7 }}>
              {error}
            </p>
          </div>
        )}

        {!spec && !error && (
          <div style={{
            background: '#fff', borderRadius: 22, padding: 48,
            boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
            border: '2px dashed #fde68a',
            textAlign: 'center',
          }}>
            <div style={{ fontSize: 56, marginBottom: 14 }}>🎯</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#374151', marginBottom: 6 }}>En attente d'évaluation</div>
            <p style={{ fontSize: 14, color: '#9ca3af', lineHeight: 1.6, margin: 0 }}>
              La recommandation d'orientation apparaîtra ici<br />après l'évaluation de l'élève.
            </p>
          </div>
        )}

        {spec && (
          <>
            {/* Recommended specialization */}
            <div style={{
              background: GS_FINAL_SPECIALIZATION_CONFIG[spec.recommended]?.bg || '#fff',
              borderRadius: 14, padding: 28,
              boxShadow: '0 2px 12px rgba(0,0,0,0.1)',
              textAlign: 'center',
              borderTop: `5px solid ${GS_FINAL_SPECIALIZATION_CONFIG[spec.recommended]?.color}`,
            }}>
              <div style={{ fontSize: 52, marginBottom: 8 }}>
                {GS_FINAL_SPECIALIZATION_CONFIG[spec.recommended]?.emoji}
              </div>
              <div style={{ fontSize: 12, color: '#888', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 }}>
                Filière recommandée
              </div>
              <h2 style={{ fontSize: 24, fontWeight: 800, color: GS_FINAL_SPECIALIZATION_CONFIG[spec.recommended]?.color }}>
                {spec.recommended}
              </h2>

              {/* Score comparison */}
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 20, flexWrap: 'wrap' }}>
                {Object.entries(spec.scores).sort((a, b) => b[1] - a[1]).map(([s, v]) => {
                  const isWinner = s === spec.recommended
                  const cfg = GS_FINAL_SPECIALIZATION_CONFIG[s] || {}
                  return (
                    <div key={s} style={{
                      background: isWinner ? cfg.color : '#f0f0f0',
                      color: isWinner ? '#fff' : '#555',
                      borderRadius: 10, padding: '12px 18px', minWidth: 110,
                      textAlign: 'center',
                      boxShadow: isWinner ? `0 4px 14px ${cfg.color}55` : 'none',
                      transform: isWinner ? 'scale(1.05)' : 'scale(1)',
                      transition: 'all 0.2s',
                    }}>
                      <div style={{ fontSize: 22, marginBottom: 2 }}>{cfg.emoji}</div>
                      <div style={{ fontSize: 22, fontWeight: 800 }}>{v.toFixed(2)}</div>
                      <div style={{ fontSize: 11, opacity: 0.85 }}>{s}</div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Score bars */}
            <div style={{
              background: '#fff', borderRadius: 22,
              boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
              border: '1px solid #e2e8f0', overflow: 'hidden',
            }}>
              <div style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '14px 20px', background: '#fffbeb', borderBottom: '1px solid #fde68a',
              }}>
                <div style={{ width: 32, height: 32, borderRadius: 9, background: '#fff', border: '1.5px solid #fde68a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, flexShrink: 0 }}>📊</div>
                <div style={{ fontWeight: 800, fontSize: 14, color: '#b45309' }}>Comparaison des scores</div>
              </div>
              <div style={{ padding: '16px 20px' }}>
              {Object.entries(spec.scores).map(([s, v]) => {
                const cfg = GS_FINAL_SPECIALIZATION_CONFIG[s] || {}
                return (
                  <div key={s} style={{ marginBottom: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                      <span>{cfg.emoji} {s}</span>
                      <span style={{ fontWeight: 700, color: cfg.color }}>{v.toFixed(2)}/5</span>
                    </div>
                    <div style={{ background: '#eee', borderRadius: 4, height: 10 }}>
                      <div style={{
                        width: `${(v / 5) * 100}%`, height: '100%', borderRadius: 4,
                        background: cfg.color, transition: 'width 0.8s ease',
                      }} />
                    </div>
                  </div>
                )
              })}
              </div>
            </div>

            {/* AI Report */}
            {spec.report && (
              <div style={{
                background: '#fff', borderRadius: 22,
                boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
                border: '1px solid #e2e8f0', overflow: 'hidden',
              }}>
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '14px 20px', background: '#fffbeb', borderBottom: '1px solid #fde68a',
                }}>
                  <div style={{ width: 32, height: 32, borderRadius: 9, background: '#fff', border: '1.5px solid #fde68a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, flexShrink: 0 }}>🤖</div>
                  <div style={{ fontWeight: 800, fontSize: 14, color: '#b45309' }}>Recommandation IA</div>
                </div>
                <div style={{ padding: '16px 20px' }}>
                  <p style={{ fontSize: 13, color: '#444', lineHeight: 1.8, whiteSpace: 'pre-line', margin: 0 }}>
                    {spec.report}
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </div>
      </div>
    </div>
  )
}
