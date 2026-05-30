import { useEffect, useState } from 'react'
import ClassHistoryPanel from '../components/ClassHistoryPanel'
import { evalApi } from '../api/client'
import { DIRECTOR_CLASS_FLOW, getClassLabel } from '../constants/director'

export default function DirectorHistoryPage() {
  const [selectedClass, setSelectedClass] = useState(DIRECTOR_CLASS_FLOW[0] || '')
  const [historyByClass, setHistoryByClass] = useState({})
  const [loadingByClass, setLoadingByClass] = useState({})
  const [errorByClass, setErrorByClass] = useState({})

  const loadHistory = async (classKey = selectedClass) => {
    if (!classKey) return

    setLoadingByClass(prev => ({ ...prev, [classKey]: true }))
    setErrorByClass(prev => ({ ...prev, [classKey]: '' }))
    try {
      const response = await evalApi.getClassHistory(classKey, 20)
      setHistoryByClass(prev => ({
        ...prev,
        [classKey]: response.data.history || [],
      }))
    } catch (error) {
      setErrorByClass(prev => ({
        ...prev,
        [classKey]: error.response?.data?.detail || "Impossible de charger l'historique de cette classe.",
      }))
    } finally {
      setLoadingByClass(prev => ({ ...prev, [classKey]: false }))
    }
  }

  useEffect(() => {
    if (!selectedClass) return
    if (historyByClass[selectedClass] !== undefined) return
    if (loadingByClass[selectedClass]) return

    loadHistory(selectedClass)
  }, [selectedClass])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <section style={{
        background: 'linear-gradient(135deg, #0f4c45 0%, #0f766e 55%, #14b8a6 100%)',
        borderRadius: 24,
        padding: '36px 32px',
        color: '#fff',
        boxShadow: '0 16px 38px rgba(15,118,110,0.24)',
        position: 'relative',
        overflow: 'hidden',
      }}>
        <div style={{ position: 'absolute', top: -40, right: -40, width: 200, height: 200, borderRadius: '50%', background: 'rgba(255,255,255,0.05)', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', bottom: -60, right: 80, width: 160, height: 160, borderRadius: '50%', background: 'rgba(255,255,255,0.04)', pointerEvents: 'none' }} />
        <div style={{ position: 'relative' }}>
          <div style={{
            display: 'inline-flex',
            padding: '5px 12px',
            borderRadius: 999,
            background: 'rgba(255,255,255,0.18)',
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: 0.6,
            textTransform: 'uppercase',
            marginBottom: 14,
          }}>
            Historique directrice
          </div>
          <h1 style={{ margin: 0, fontSize: 34, fontWeight: 900 }}>
            🕘 Historique des évaluations par classe
          </h1>
          <p style={{
            margin: '14px 0 0',
            maxWidth: 780,
            lineHeight: 1.7,
            color: 'rgba(255,255,255,0.82)',
            fontSize: 15,
          }}>
            Consultez les anciennes évaluations enregistrées pour chaque classe, avec leur date, les synthèses et les résultats des élèves.
          </p>
        </div>
      </section>

      <section style={{
        background: '#fff',
        borderRadius: 22,
        border: '1px solid #e2e8f0',
        boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
        overflow: 'hidden',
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
          }}>📋</div>
          <div style={{ fontWeight: 800, fontSize: 15, color: '#0f766e' }}>Choisir une classe</div>
        </div>
        <div style={{ padding: '20px 22px' }}>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {DIRECTOR_CLASS_FLOW.map(classKey => {
            const active = selectedClass === classKey
            return (
              <button
                key={classKey}
                type="button"
                onClick={() => setSelectedClass(classKey)}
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
      </section>

      <ClassHistoryPanel
        classKey={selectedClass}
        history={historyByClass[selectedClass] || []}
        loading={!!loadingByClass[selectedClass]}
        error={errorByClass[selectedClass] || ''}
        onRefresh={() => loadHistory(selectedClass)}
      />
    </div>
  )
}
