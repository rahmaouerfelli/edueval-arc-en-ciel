import { useEffect, useState } from 'react'
import { studentsApi } from '../api/client'
import { useApp } from '../context/AppContext'
import { buildEvaluationStudentRoster } from '../utils/evaluationRoster'

export default function StudentSelector({
  onStudentSelect,
  onClassSelect,
  fixedClassKey = '',
  fixedClassLabel = '',
}) {
  const { directorWorkspace } = useApp()
  const [classes, setClasses] = useState([])
  const [selectedClass, setSelectedClass] = useState(fixedClassKey || '')
  const [students, setStudents] = useState([])
  const [loadingClasses, setLoadingClasses] = useState(!fixedClassKey)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (fixedClassKey) {
      setSelectedClass(fixedClassKey)
      setClasses([fixedClassKey])
      setLoadingClasses(false)
      setError(null)
      return
    }

    setLoadingClasses(true)
    setError(null)
    studentsApi.getClasses()
      .then(r => {
        setClasses(r.data.classes)
      })
      .catch(e => {
        setError('Impossible de charger les classes. Vérifiez que le backend tourne sur le port 8000.')
        console.error('[StudentSelector] getClasses error:', e)
      })
      .finally(() => setLoadingClasses(false))
  }, [fixedClassKey])

  useEffect(() => {
    if (!selectedClass) return
    let cancelled = false

    setStudents([])
    setError(null)
    studentsApi.getStudentsByClass(selectedClass)
      .then(r => {
        if (cancelled) return
        setStudents(
          buildEvaluationStudentRoster(
            selectedClass,
            r.data.students,
            directorWorkspace.assignedByClass
          )
        )
        onClassSelect?.(selectedClass)
      })
      .catch(e => {
        if (cancelled) return
        setError(`Impossible de charger les élèves pour ${selectedClass}`)
        console.error('[StudentSelector] getStudentsByClass error:', e)
      })

    return () => {
      cancelled = true
    }
  }, [selectedClass, directorWorkspace.assignedByClass])

  if (error) {
    return (
      <div style={{
        background: '#FCEBEB', border: '1px solid #F09595',
        borderRadius: 8, padding: '12px 16px', color: '#501313', fontSize: 13,
      }}>
        ⚠️ {error}
        <br />
        <code style={{ fontSize: 11, color: '#791F1F' }}>
          GET http://localhost:8000/students/classes
        </code>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {fixedClassKey ? (
        <div>
          <label style={{ fontWeight: 600, display: 'block', marginBottom: 6, fontSize: 14 }}>
            Classe / Niveau
          </label>
          <div style={{
            width: '100%',
            padding: '10px 12px',
            borderRadius: 10,
            border: '1.5px solid #EDE9FE',
            background: '#F5F3FF',
            color: '#534AB7',
            fontSize: 14,
            fontWeight: 700,
          }}>
            {fixedClassLabel || fixedClassKey}
          </div>
        </div>
      ) : (
        <div>
          <label style={{ fontWeight: 600, display: 'block', marginBottom: 6, fontSize: 14 }}>
            Classe / Niveau
          </label>
          <select
            value={selectedClass}
            onChange={e => setSelectedClass(e.target.value)}
            disabled={loadingClasses}
            style={{
              width: '100%', padding: '8px 12px', borderRadius: 6,
              border: '1.5px solid #ccc', fontSize: 14,
              background: loadingClasses ? '#f5f5f5' : '#fff',
            }}
          >
            <option value="">
              {loadingClasses ? 'Chargement…' : '— Sélectionner une classe —'}
            </option>
            {classes.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          {!loadingClasses && classes.length === 0 && (
            <p style={{ fontSize: 12, color: '#E24B4A', marginTop: 4 }}>
              Aucune classe retournée par le serveur.
            </p>
          )}
        </div>
      )}

      {students.length > 0 && (
        <div>
          <label style={{ fontWeight: 600, display: 'block', marginBottom: 6, fontSize: 14 }}>
            Élève
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {students.map(s => (
              <button
                key={s.id}
                onClick={() => onStudentSelect?.(s)}
                style={{
                  padding: '6px 14px', borderRadius: 20,
                  border: '1.5px solid #7F77DD',
                  background: '#fff', color: '#534AB7',
                  fontSize: 13, fontWeight: 500,
                  transition: 'all 0.15s',
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.background = '#534AB7'
                  e.currentTarget.style.color = '#fff'
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.background = '#fff'
                  e.currentTarget.style.color = '#534AB7'
                }}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
