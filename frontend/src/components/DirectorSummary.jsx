export default function DirectorSummary({ classKey, summary, classAverage, rankedStudents }) {
  if (!summary && !rankedStudents?.length) return null

  const promotionCount = rankedStudents?.filter(r => r.result?.promotion_eligible).length || 0

  return (
    <div style={{
      background: '#fff', borderRadius: 12, padding: 20,
      boxShadow: '0 1px 6px rgba(0,0,0,0.08)', borderTop: '4px solid #EF9F27',
    }}>
      <h2 style={{ fontSize: 16, marginBottom: 16, color: '#333' }}>
        📋 Synthèse Direction — {classKey}
      </h2>

      <div style={{ display: 'flex', gap: 16, marginBottom: 16, flexWrap: 'wrap' }}>
        <Stat label="Moyenne de classe" value={`${classAverage?.toFixed(1)}%`} />
        <Stat label="Effectif évalué" value={rankedStudents?.length} />
        <Stat label="Seuil Excel atteint" value={promotionCount} color="#1D9E75" />
      </div>
    </div>
  )
}

function Stat({ label, value, color = '#534AB7' }) {
  return (
    <div style={{
      background: '#f8f8f8', borderRadius: 8, padding: '10px 16px', textAlign: 'center', minWidth: 120,
    }}>
      <div style={{ fontSize: 24, fontWeight: 700, color }}>{value}</div>
      <div style={{ fontSize: 12, color: '#888' }}>{label}</div>
    </div>
  )
}
