import { useEffect, useRef, useState } from 'react'
import { evalApi } from '../api/client'
import { useApp } from '../context/AppContext'
import { useProfile } from '../context/ProfileContext'
import {
  CLASS_SUBMISSION_STEPS,
  INDIVIDUAL_SUBMISSION_STEPS,
} from '../constants/submissionProgress'

function createIdleSubmissionProgress() {
  return {
    active: false,
    currentStepIndex: -1,
    progress: 0,
    steps: [],
  }
}

export function useEvaluation() {
  const {
    setEvaluationResult,
    setClassResults,
    setLoading,
    setError,
    recordIndividualEvaluation,
    recordClassEvaluation,
  } = useApp()
  const { profile } = useProfile()
  const [submitting, setSubmitting] = useState(false)
  const [submissionProgress, setSubmissionProgress] = useState(createIdleSubmissionProgress)
  const progressTimersRef = useRef([])

  const teacherId = profile?.role === 'ENSEIGNANTE' ? profile.userId : null

  const clearSubmissionProgressTimers = () => {
    progressTimersRef.current.forEach(clearTimeout)
    progressTimersRef.current = []
  }

  const resetSubmissionProgress = () => {
    clearSubmissionProgressTimers()
    setSubmissionProgress(createIdleSubmissionProgress())
  }

  const startSubmissionProgress = (steps) => {
    const activeSteps = Array.isArray(steps) && steps.length > 0
      ? steps
      : INDIVIDUAL_SUBMISSION_STEPS

    clearSubmissionProgressTimers()
    setSubmissionProgress({
      active: true,
      currentStepIndex: 0,
      progress: activeSteps[0]?.progress ?? 20,
      steps: activeSteps,
    })

    activeSteps.slice(1).forEach((step, index) => {
      const timer = setTimeout(() => {
        setSubmissionProgress(prev => {
          if (!prev.active) return prev
          return {
            ...prev,
            currentStepIndex: index + 1,
            progress: step.progress ?? prev.progress,
          }
        })
      }, step.delayMs ?? (index + 1) * 1000)

      progressTimersRef.current.push(timer)
    })
  }

  useEffect(() => () => {
    clearSubmissionProgressTimers()
  }, [])

  async function submitIndividual(studentId, classKey, scores, options = {}) {
    setSubmitting(true)
    setError(null)
    startSubmissionProgress(options.progressSteps || INDIVIDUAL_SUBMISSION_STEPS)
    try {
      const res = await evalApi.evaluateIndividual({
        student_id: studentId,
        class_key: classKey,
        scores,
        teacher_id: teacherId,
        orientation_only: Boolean(options.orientationOnly),
      })
      setSubmissionProgress(prev => prev.active ? {
        ...prev,
        currentStepIndex: Math.max(prev.steps.length - 1, 0),
        progress: 100,
      } : prev)
      recordIndividualEvaluation(res.data.student, classKey)
      setEvaluationResult(res.data)
      return res.data
    } catch (e) {
      setError(e.response?.data?.detail || 'Erreur lors de l\'évaluation')
      return null
    } finally {
      setSubmitting(false)
      resetSubmissionProgress()
    }
  }

  async function submitClass(classKey, evaluations, options = {}) {
    setSubmitting(true)
    setLoading(true)
    setError(null)
    startSubmissionProgress(options.progressSteps || CLASS_SUBMISSION_STEPS)
    try {
      const res = await evalApi.evaluateClass({
        class_key: classKey,
        evaluations,
        teacher_id: teacherId,
      })
      setSubmissionProgress(prev => prev.active ? {
        ...prev,
        currentStepIndex: Math.max(prev.steps.length - 1, 0),
        progress: 100,
      } : prev)
      recordClassEvaluation(
        classKey,
        (res.data.ranked_students || []).map(entry => entry.student).filter(Boolean)
      )
      setClassResults(res.data)
      return res.data
    } catch (e) {
      setError(e.response?.data?.detail || 'Erreur lors de l\'évaluation de classe')
      return null
    } finally {
      setSubmitting(false)
      setLoading(false)
      resetSubmissionProgress()
    }
  }

  return { submitIndividual, submitClass, submitting, submissionProgress }
}
