import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { studentsApi } from '../api/client'
import {
  DIRECTOR_CLASS_FLOW,
  createEmptyDirectorWorkspace,
  getNextClassKey,
} from '../constants/director'

const AppContext = createContext(null)
const ORIENTATION_STORAGE_KEY = 'arcenciel_gs_finale_orientations'
const EVALUATION_PROGRESS_STORAGE_KEY = 'arcenciel_evaluation_progress'
const DIRECTOR_WORKSPACE_STORAGE_KEY = 'arcenciel_director_workspace'

function createEmptyEvaluationProgress() {
  return {
    studentsById: {},
    classesByKey: {},
  }
}

function readStoredJson(key, fallback) {
  if (typeof window === 'undefined') return fallback

  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function readStoredOrientations() {
  return readStoredJson(ORIENTATION_STORAGE_KEY, {})
}

function normalizeStoredArrayMap(value) {
  if (!value || typeof value !== 'object') return {}

  return Object.entries(value).reduce((acc, [key, items]) => {
    acc[key] = Array.isArray(items) ? items : []
    return acc
  }, {})
}

function readStoredDirectorWorkspace() {
  const stored = readStoredJson(DIRECTOR_WORKSPACE_STORAGE_KEY, null)
  const emptyWorkspace = createEmptyDirectorWorkspace()

  if (!stored || typeof stored !== 'object') {
    return emptyWorkspace
  }

  return {
    ...emptyWorkspace,
    assignedByClass: normalizeStoredArrayMap(stored.assignedByClass),
    refusedByClass: normalizeStoredArrayMap(stored.refusedByClass),
    applications: Array.isArray(stored.applications) ? stored.applications : [],
  }
}

export function AppProvider({ children }) {
  const syncedCandidateIdsRef = useRef(new Set())
  const [selectedClass, setSelectedClass] = useState(null)
  const [selectedStudent, setSelectedStudent] = useState(null)
  const [evaluationResult, setEvaluationResult] = useState(null)
  const [classResults, setClassResults] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [directorWorkspace, setDirectorWorkspace] = useState(readStoredDirectorWorkspace)
  const [orientationResultsByStudent, setOrientationResultsByStudent] = useState(readStoredOrientations)
  const [evaluationProgress, setEvaluationProgress] = useState(() => (
    readStoredJson(
      EVALUATION_PROGRESS_STORAGE_KEY,
      createEmptyEvaluationProgress()
    )
  ))

  useEffect(() => {
    if (typeof window === 'undefined') return

    try {
      localStorage.setItem(
        ORIENTATION_STORAGE_KEY,
        JSON.stringify(orientationResultsByStudent)
      )
    } catch {
      // Ignore storage write errors and keep in-memory state.
    }
  }, [orientationResultsByStudent])

  useEffect(() => {
    if (typeof window === 'undefined') return

    try {
      localStorage.setItem(
        EVALUATION_PROGRESS_STORAGE_KEY,
        JSON.stringify(evaluationProgress)
      )
    } catch {
      // Ignore storage write errors and keep in-memory state.
    }
  }, [evaluationProgress])

  useEffect(() => {
    if (typeof window === 'undefined') return

    try {
      localStorage.setItem(
        DIRECTOR_WORKSPACE_STORAGE_KEY,
        JSON.stringify({
          assignedByClass: directorWorkspace.assignedByClass || {},
          refusedByClass: directorWorkspace.refusedByClass || {},
          applications: directorWorkspace.applications || [],
        })
      )
    } catch {
      // Ignore storage write errors and keep in-memory state.
    }
  }, [directorWorkspace])

  useEffect(() => {
    const admittedCandidates = Object.entries(directorWorkspace.assignedByClass || {})
      .flatMap(([classKey, students]) =>
        (students || [])
          .filter(student => student?.transferType === 'candidature' && student?.id && student?.name)
          .map(student => ({
            studentId: student.id,
            name: student.name,
            classKey,
          }))
      )
      .filter(candidate => !syncedCandidateIdsRef.current.has(candidate.studentId))

    if (admittedCandidates.length === 0) return

    let cancelled = false

    async function syncAdmittedCandidates() {
      const results = await Promise.allSettled(
        admittedCandidates.map(candidate =>
          studentsApi.createAdmittedCandidate({
            student_id: candidate.studentId,
            name: candidate.name,
            class_key: candidate.classKey,
          })
        )
      )

      if (cancelled) return

      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          syncedCandidateIdsRef.current.add(admittedCandidates[index].studentId)
        }
      })
    }

    syncAdmittedCandidates()

    return () => {
      cancelled = true
    }
  }, [directorWorkspace.assignedByClass])

  const initializeDirectorWorkspace = (rosterByClass) => {
    setDirectorWorkspace(prev => {
      const assignedByClass = { ...prev.assignedByClass }
      const refusedByClass = { ...prev.refusedByClass }
      const normalizedRoster = DIRECTOR_CLASS_FLOW.reduce((acc, classKey) => {
        acc[classKey] = rosterByClass[classKey] || []
        return acc
      }, {})

      const processedIds = new Set([
        ...Object.values(assignedByClass).flat().map(student => student.id),
        ...Object.values(refusedByClass).flat().map(student => student.id),
      ])

      const promotionPools = DIRECTOR_CLASS_FLOW.reduce((acc, classKey) => {
        const nextClass = getNextClassKey(classKey)
        if (!nextClass) return acc

        acc[classKey] = (normalizedRoster[classKey] || [])
          .filter(student => !processedIds.has(student.id))
          .map(student => ({
            ...student,
            sourceClass: classKey,
            targetClass: nextClass,
          }))

        return acc
      }, {})

      return {
        initialized: true,
        rosterByClass: normalizedRoster,
        promotionPools,
        assignedByClass,
        refusedByClass,
        applications: prev.applications,
      }
    })
  }

  const acceptDirectorPromotion = (sourceClass, student) => {
    const targetClass = getNextClassKey(sourceClass)
    if (!targetClass) return

    setDirectorWorkspace(prev => ({
      ...prev,
      promotionPools: {
        ...prev.promotionPools,
        [sourceClass]: (prev.promotionPools[sourceClass] || []).filter(item => item.id !== student.id),
      },
      assignedByClass: {
        ...prev.assignedByClass,
        [targetClass]: [
          {
            ...student,
            sourceClass,
            targetClass,
            transferType: 'promotion',
          },
          ...(prev.assignedByClass[targetClass] || []),
        ],
      },
    }))
  }

  const refuseDirectorPromotion = (sourceClass, student) => {
    setDirectorWorkspace(prev => ({
      ...prev,
      promotionPools: {
        ...prev.promotionPools,
        [sourceClass]: (prev.promotionPools[sourceClass] || []).filter(item => item.id !== student.id),
      },
      refusedByClass: {
        ...prev.refusedByClass,
        [sourceClass]: [
          {
            ...student,
            sourceClass,
            targetClass: getNextClassKey(sourceClass),
            transferType: 'refusal',
          },
          ...(prev.refusedByClass[sourceClass] || []),
        ],
      },
    }))
  }

  const registerDirectorApplication = async (application) => {
    const applicationId = `cand-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const normalizedApplication = {
      ...application,
      id: applicationId,
      createdAt: new Date().toISOString(),
    }

    if (normalizedApplication.admitted && normalizedApplication.assignedClass) {
      await studentsApi.createAdmittedCandidate({
        student_id: applicationId,
        name: normalizedApplication.candidateName,
        class_key: normalizedApplication.assignedClass,
      })
      syncedCandidateIdsRef.current.add(applicationId)
    }

    setDirectorWorkspace(prev => {
      const nextAssignedByClass = { ...prev.assignedByClass }

      if (normalizedApplication.admitted && normalizedApplication.assignedClass) {
        nextAssignedByClass[normalizedApplication.assignedClass] = [
          {
            id: applicationId,
            name: normalizedApplication.candidateName,
            sourceClass: 'Candidature',
            targetClass: normalizedApplication.assignedClass,
            transferType: 'candidature',
          },
          ...(nextAssignedByClass[normalizedApplication.assignedClass] || []),
        ]
      }

      return {
        ...prev,
        assignedByClass: nextAssignedByClass,
        applications: [normalizedApplication, ...prev.applications],
      }
    })

    return normalizedApplication
  }

  const recordOrientationRecommendation = (student, specialization) => {
    if (!student?.id || !specialization?.recommended) return

    setOrientationResultsByStudent(prev => ({
      ...prev,
      [student.id]: {
        studentId: student.id,
        studentName: student.name,
        recommended: specialization.recommended,
        scores: specialization.scores || {},
        report: specialization.report || '',
        updatedAt: new Date().toISOString(),
      },
    }))
  }

  const recordIndividualEvaluation = (student, classKey) => {
    if (!student?.id || !classKey) return

    const evaluatedAt = new Date().toISOString()
    setEvaluationProgress(prev => ({
      ...prev,
      studentsById: {
        ...prev.studentsById,
        [student.id]: {
          studentId: student.id,
          studentName: student.name,
          classKey,
          mode: 'individual',
          evaluatedAt,
        },
      },
    }))
  }

  const recordClassEvaluation = (classKey, students = []) => {
    if (!classKey) return

    const evaluatedAt = new Date().toISOString()
    setEvaluationProgress(prev => {
      const studentsById = { ...prev.studentsById }

      students.forEach(student => {
        if (!student?.id) return
        studentsById[student.id] = {
          studentId: student.id,
          studentName: student.name,
          classKey,
          mode: 'class',
          evaluatedAt,
        }
      })

      return {
        ...prev,
        studentsById,
        classesByKey: {
          ...prev.classesByKey,
          [classKey]: {
            classKey,
            studentIds: students.map(student => student?.id).filter(Boolean),
            evaluatedAt,
          },
        },
      }
    })
  }

  return (
    <AppContext.Provider value={{
      selectedClass, setSelectedClass,
      selectedStudent, setSelectedStudent,
      evaluationResult, setEvaluationResult,
      classResults, setClassResults,
      loading, setLoading,
      error, setError,
      directorWorkspace,
      initializeDirectorWorkspace,
      acceptDirectorPromotion,
      refuseDirectorPromotion,
      registerDirectorApplication,
      orientationResultsByStudent,
      recordOrientationRecommendation,
      evaluationProgress,
      recordIndividualEvaluation,
      recordClassEvaluation,
    }}>
      {children}
    </AppContext.Provider>
  )
}

export const useApp = () => {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
