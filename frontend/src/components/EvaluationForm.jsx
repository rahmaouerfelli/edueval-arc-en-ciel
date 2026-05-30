import { useEffect, useState, useCallback, useRef } from 'react'
import { evalApi } from '../api/client'
import { INDIVIDUAL_SUBMISSION_STEPS } from '../constants/submissionProgress'

const SCORE_CONFIG = [
  { value: 1, label: 'Initiation',             short: 'Init.',      color: '#E24B4A', bg: '#FEF2F2' },
  { value: 2, label: 'Apprentissage assisté',  short: 'Assisté',    color: '#EF9F27', bg: '#FFFBEB' },
  { value: 3, label: 'Acquisition',            short: 'Acquis',     color: '#F9CB42', bg: '#FEFCE8' },
  { value: 4, label: 'Maîtrise',               short: 'Maîtrise',   color: '#63C132', bg: '#F0FDF4' },
  { value: 5, label: 'Expertise',              short: 'Expertise',  color: '#1D9E75', bg: '#ECFDF5' },
]

export default function EvaluationForm({
  classKey,
  student,
  onSubmit,
  submitting,
  submissionProgress,
}) {
  const [criteria, setCriteria]     = useState([])
  const [scores, setScores]         = useState({})
  const [current, setCurrent]       = useState(0)
  const [selected, setSelected]     = useState(null)
  const [loading, setLoading]       = useState(false)
  const [error, setError]           = useState(null)
  const [animating, setAnimating]   = useState(false)
  const [direction, setDirection]   = useState('forward')
  const [done, setDone]             = useState(false)
  const [submitError, setSubmitError] = useState(null)
  const [submitLocked, setSubmitLocked] = useState(false)
  const actionLockRef = useRef(false)

  useEffect(() => {
    if (!classKey) return
    setLoading(true)
    setError(null)
    setCriteria([])
    setScores({})
    setCurrent(0)
    setSelected(null)
    setDone(false)
    setSubmitError(null)
    setSubmitLocked(false)
    actionLockRef.current = false

    evalApi.getCriteria(classKey)
      .then(r => {
        const crits = r.data.criteria || []
        setCriteria(crits)
        const init = {}
        crits.forEach(c => { init[c.id] = 0 })
        setScores(init)
      })
      .catch(() => setError('Impossible de charger les critères.'))
      .finally(() => setLoading(false))
  }, [classKey, student?.id])

  // Restore selected score when navigating back
  useEffect(() => {
    if (!criteria[current]) return
    const existing = scores[criteria[current].id]
    setSelected(existing > 0 ? existing : null)
  }, [current, criteria])

  const goNext = useCallback(async () => {
    if (selected === null || submitting || submitLocked || actionLockRef.current) return
    const crit = criteria[current]
    const newScores = { ...scores, [crit.id]: selected }
    setScores(newScores)
    setSubmitError(null)

    if (current + 1 >= criteria.length) {
      actionLockRef.current = true
      setSubmitLocked(true)
      const submitResult = await onSubmit(newScores)
      if (submitResult === null || submitResult === false) {
        setDone(false)
        setSubmitLocked(false)
        actionLockRef.current = false
        setSubmitError("Impossible d'afficher le resultat. Verifiez le backend puis reessayez.")
        return
      }
      setSubmitLocked(false)
      actionLockRef.current = false
      setDone(true)
      return
    }

    actionLockRef.current = true
    setDirection('forward')
    setAnimating(true)
    setTimeout(() => {
      setCurrent(i => i + 1)
      setSelected(null)
      setAnimating(false)
      actionLockRef.current = false
    }, 180)
  }, [selected, current, criteria, scores, onSubmit, submitting, submitLocked])

  const goPrev = useCallback(() => {
    if (current === 0 || submitting || submitLocked || actionLockRef.current) return
    // Save current selection before going back
    if (selected !== null && criteria[current]) {
      setScores(prev => ({ ...prev, [criteria[current].id]: selected }))
    }
    actionLockRef.current = true
    setDirection('back')
    setAnimating(true)
    setTimeout(() => {
      setCurrent(i => i - 1)
      setAnimating(false)
      actionLockRef.current = false
    }, 180)
  }, [current, selected, criteria, submitting, submitLocked])

  // Keyboard navigation
  useEffect(() => {
    const handler = (e) => {
      if (done || submitting || submitLocked) return
      if (e.key === 'Enter' && selected !== null) { goNext(); return }
      if (e.key === 'ArrowLeft' || e.key === 'Backspace') { goPrev(); return }
      const n = parseInt(e.key)
      if (n >= 1 && n <= 5) setSelected(n)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [goNext, goPrev, selected, done, submitting, submitLocked])

  if (loading) return (
    <div style={{ padding: '48px 0', textAlign: 'center', color: '#888' }}>
      <div style={{ fontSize: 32, marginBottom: 12 }}>⏳</div>
      <div style={{ fontSize: 14 }}>Chargement des critères…</div>
    </div>
  )

  if (error) return (
    <div style={{ padding: 16, background: '#FEF2F2', borderRadius: 10, color: '#991B1B', fontSize: 13 }}>
      ⚠ {error}
    </div>
  )

  if (!criteria.length) return null

  const crit      = criteria[current]
  const progress  = Math.round(((current) / criteria.length) * 100)
  const answered  = Object.values(scores).filter(v => v > 0).length
  const grouped   = criteria.reduce((acc, c) => {
    acc[c.category] = acc[c.category] || []
    acc[c.category].push(c)
    return acc
  }, {})
  const categories   = Object.keys(grouped)
  const currentCat   = crit?.category
  const catIndex     = categories.indexOf(currentCat)
  const critInCat    = grouped[currentCat] || []
  const critPosInCat = critInCat.findIndex(c => c.id === crit?.id) + 1

  const activeSubmissionSteps = submissionProgress?.steps?.length
    ? submissionProgress.steps
    : INDIVIDUAL_SUBMISSION_STEPS
  const activeSubmissionIndex = submissionProgress?.currentStepIndex >= 0
    ? submissionProgress.currentStepIndex
    : 0
  const activeSubmissionStep = activeSubmissionSteps[activeSubmissionIndex] || activeSubmissionSteps[0]
  const submissionPercent = submissionProgress?.progress || activeSubmissionStep?.progress || 20
  const isSubmittingState = submitting || submitLocked

  if (isSubmittingState) return (
    <div style={{ padding: '48px 24px', textAlign: 'center' }}>
      <div style={{ fontSize: 48, marginBottom: 16 }}>⏳</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: '#1a1640', marginBottom: 8 }}>
        {activeSubmissionStep?.label || 'Analyse IA en cours...'}
      </div>
      <div style={{ fontSize: 13, color: '#888', lineHeight: 1.7, maxWidth: 420, margin: '0 auto' }}>
        {activeSubmissionStep?.description || 'Préparation du rapport pédagogique et du radar.'}
      </div>
      <div style={{
        margin: '24px auto 0',
        maxWidth: 420,
        textAlign: 'left',
        background: '#fff',
        borderRadius: 16,
        border: '1px solid #EEEDFE',
        padding: 18,
        boxShadow: '0 4px 18px rgba(83,74,183,0.08)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#6B7280', marginBottom: 8 }}>
          <span>Progression de l’analyse</span>
          <span>{submissionPercent}%</span>
        </div>
        <div style={{ background: '#EEEAFD', borderRadius: 999, height: 10, overflow: 'hidden', marginBottom: 16 }}>
          <div style={{
            width: `${submissionPercent}%`,
            height: '100%',
            borderRadius: 999,
            background: 'linear-gradient(90deg, #534AB7, #7F77DD)',
            transition: 'width 0.45s ease',
          }} />
        </div>
        <div style={{ display: 'grid', gap: 10 }}>
          {activeSubmissionSteps.map((step, index) => {
            const isCompleted = index < activeSubmissionIndex
            const isActive = index === activeSubmissionIndex
            return (
              <div key={step.id} style={{
                display: 'grid',
                gridTemplateColumns: '24px 1fr',
                gap: 10,
                alignItems: 'start',
              }}>
                <div style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 11,
                  fontWeight: 700,
                  background: isCompleted ? '#1D9E75' : isActive ? '#534AB7' : '#E5E7EB',
                  color: isCompleted || isActive ? '#fff' : '#6B7280',
                }}>
                  {isCompleted ? '✓' : index + 1}
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: isActive ? 700 : 600, color: isActive ? '#1a1640' : '#4B5563' }}>
                    {step.label}
                  </div>
                  <div style={{ fontSize: 12, color: '#6B7280', lineHeight: 1.6, marginTop: 2 }}>
                    {step.description}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <style>{`@keyframes bounce{0%,80%,100%{transform:translateY(0)}40%{transform:translateY(-8px)}}`}</style>
    </div>
  )

  if (done) return (
    <div style={{ padding: '48px 24px', textAlign: 'center' }}>
      <div style={{ fontSize: 48, marginBottom: 16 }}>✅</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: '#1a1640', marginBottom: 8 }}>
        Évaluation terminée !
      </div>
      <div style={{ fontSize: 13, color: '#888' }}>
        {criteria.length} critères évalués
      </div>
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>

      {submitError && (
        <div style={{
          marginBottom: 16,
          padding: '12px 14px',
          background: '#FEF2F2',
          border: '1px solid #FECACA',
          borderRadius: 12,
          color: '#991B1B',
          fontSize: 13,
          lineHeight: 1.6,
        }}>
          ⚠ {submitError}
        </div>
      )}

      {/* ── TOP PROGRESS BAR ── */}
      <div style={{ marginBottom: 20 }}>
        <div style={{
          display: 'flex', justifyContent: 'space-between',
          fontSize: 12, color: '#888', marginBottom: 6,
        }}>
          <span style={{ fontWeight: 600, color: '#534AB7' }}>
            {current + 1} / {criteria.length}
          </span>
          <span>{answered} répondu{answered > 1 ? 's' : ''}</span>
        </div>
        <div style={{ background: '#eee', borderRadius: 8, height: 8, overflow: 'hidden' }}>
          <div style={{
            width: `${progress}%`, height: '100%', borderRadius: 8,
            background: 'linear-gradient(90deg, #7F77DD, #534AB7)',
            transition: 'width 0.4s ease',
          }}/>
        </div>

        {/* Category breadcrumb */}
        <div style={{ marginTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {categories.map((cat, i) => (
            <div key={cat} style={{
              fontSize: 11, padding: '2px 10px', borderRadius: 20,
              background: cat === currentCat ? '#534AB7' : '#eee',
              color: cat === currentCat ? '#fff' : '#aaa',
              fontWeight: cat === currentCat ? 700 : 400,
              transition: 'all 0.2s',
            }}>
              {cat === currentCat ? `${critPosInCat}/${critInCat.length} · ` : ''}{cat}
            </div>
          ))}
        </div>
      </div>

      {/* ── CRITERION CARD ── */}
      <div style={{
        background: '#fff',
        borderRadius: 16,
        padding: '28px 24px',
        boxShadow: '0 4px 24px rgba(83,74,183,0.10)',
        border: '1.5px solid #EEEDFE',
        minHeight: 220,
        opacity: animating ? 0 : 1,
        transform: animating
          ? (direction === 'forward' ? 'translateX(12px)' : 'translateX(-12px)')
          : 'translateX(0)',
        transition: 'opacity 0.18s ease, transform 0.18s ease',
      }}>
        {/* Weight badge */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <span style={{
            fontSize: 11, fontWeight: 700, color: '#534AB7',
            background: '#EEEDFE', borderRadius: 20, padding: '3px 12px',
            textTransform: 'uppercase', letterSpacing: 0.8,
          }}>
            {currentCat}
          </span>
          <span style={{
            fontSize: 11, color: '#aaa',
            background: '#f5f5f5', borderRadius: 20, padding: '3px 10px',
          }}>
            Poids {crit.weight}
          </span>
        </div>

        {/* Criterion text */}
        <div style={{
          fontSize: 17, fontWeight: 700, color: '#1a1640',
          lineHeight: 1.5, marginBottom: 28,
        }}>
          {crit.criterion}
        </div>

        {/* Score buttons 1–5 */}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          {SCORE_CONFIG.map(sc => {
            const isSelected = selected === sc.value
            return (
              <button
                key={sc.value}
                onClick={() => setSelected(sc.value)}
                style={{
                  display: 'flex', flexDirection: 'column',
                  alignItems: 'center', justifyContent: 'center',
                  width: 72, height: 80, borderRadius: 14,
                  border: `2.5px solid ${isSelected ? sc.color : '#e5e5e5'}`,
                  background: isSelected ? sc.bg : '#fafafa',
                  cursor: 'pointer',
                  transform: isSelected ? 'scale(1.08)' : 'scale(1)',
                  boxShadow: isSelected ? `0 4px 16px ${sc.color}44` : 'none',
                  transition: 'all 0.15s ease',
                  outline: 'none',
                }}
              >
                <span style={{
                  fontSize: 22, fontWeight: 800,
                  color: isSelected ? sc.color : '#ccc',
                  lineHeight: 1,
                }}>
                  {sc.value}
                </span>
                <span style={{
                  fontSize: 9, fontWeight: 600,
                  color: isSelected ? sc.color : '#bbb',
                  marginTop: 5, textAlign: 'center', lineHeight: 1.2,
                }}>
                  {sc.short}
                </span>
              </button>
            )
          })}
        </div>

        {/* Keyboard hint */}
        <div style={{ textAlign: 'center', marginTop: 16, fontSize: 11, color: '#ccc' }}>
          Appuyez sur <kbd style={{ background: '#f0f0f0', borderRadius: 4, padding: '1px 6px', color: '#888', fontFamily: 'monospace' }}>1</kbd>–<kbd style={{ background: '#f0f0f0', borderRadius: 4, padding: '1px 6px', color: '#888', fontFamily: 'monospace' }}>5</kbd> pour sélectionner,
          puis <kbd style={{ background: '#f0f0f0', borderRadius: 4, padding: '1px 6px', color: '#888', fontFamily: 'monospace' }}>Entrée</kbd> pour continuer
        </div>
      </div>

      {/* ── NAVIGATION ── */}
      <div style={{ display: 'flex', gap: 10, marginTop: 16, alignItems: 'center' }}>
        <button
          onClick={goPrev}
          disabled={current === 0 || submitting || submitLocked}
          style={{
            padding: '10px 20px', borderRadius: 10,
            border: '1.5px solid #e5e5e5', background: '#fff',
            color: (current === 0 || submitting || submitLocked) ? '#ccc' : '#534AB7',
            fontSize: 13, fontWeight: 600, cursor: (current === 0 || submitting || submitLocked) ? 'not-allowed' : 'pointer',
            transition: 'all 0.15s',
          }}
        >
          ← Précédent
        </button>

        <button
          onClick={goNext}
          disabled={selected === null || submitting || submitLocked}
          style={{
            flex: 1, padding: '12px 20px', borderRadius: 10, border: 'none',
            background: (selected !== null && !submitting && !submitLocked)
              ? 'linear-gradient(135deg, #534AB7, #7F77DD)'
              : '#e5e5e5',
            color: (selected !== null && !submitting && !submitLocked) ? '#fff' : '#aaa',
            fontSize: 14, fontWeight: 700,
            cursor: (selected !== null && !submitting && !submitLocked) ? 'pointer' : 'not-allowed',
            boxShadow: (selected !== null && !submitting && !submitLocked) ? '0 4px 14px rgba(83,74,183,0.35)' : 'none',
            transition: 'all 0.15s',
          }}
        >
          {current + 1 === criteria.length
            ? '✅ Terminer l\'évaluation'
            : 'Suivant →'}
        </button>
      </div>

      {/* ── MINI OVERVIEW (dots) ── */}
      <div style={{
        marginTop: 16, display: 'flex', gap: 4,
        flexWrap: 'wrap', justifyContent: 'center',
      }}>
        {criteria.map((c, i) => {
          const s = i === current ? selected : scores[c.id]
          const cfg = SCORE_CONFIG.find(sc => sc.value === s)
          return (
            <div
              key={c.id}
              onClick={() => {
                if (selected !== null && criteria[current]) {
                  setScores(prev => ({ ...prev, [criteria[current].id]: selected }))
                }
                setDirection(i < current ? 'back' : 'forward')
                setAnimating(true)
                setTimeout(() => { setCurrent(i); setAnimating(false) }, 180)
              }}
              title={c.criterion}
              style={{
                width: i === current ? 20 : 10,
                height: 10, borderRadius: 5,
                background: i === current
                  ? '#534AB7'
                  : cfg ? cfg.color : '#e5e5e5',
                cursor: 'pointer',
                transition: 'all 0.2s',
                opacity: i === current ? 1 : 0.7,
              }}
            />
          )
        })}
      </div>

      <style>{`@keyframes bounce{0%,80%,100%{transform:translateY(0)}40%{transform:translateY(-8px)}}`}</style>
    </div>
  )
}
