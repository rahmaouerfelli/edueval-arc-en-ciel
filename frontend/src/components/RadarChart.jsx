import Plot from 'react-plotly.js'

export default function RadarChart({ categories, studentScores, maxScores, studentName }) {
  if (!categories?.length) return null

  // Close the polygon
  const cats   = [...categories, categories[0]]
  const sVals  = [...studentScores, studentScores[0]]
  const mVals  = [...(maxScores || categories.map(() => 5)), (maxScores || categories.map(() => 5))[0]]

  const pct = studentScores.length
    ? Math.round((studentScores.reduce((a, b) => a + b, 0) / (studentScores.length * 5)) * 100)
    : 0

  const color = pct >= 70 ? '#1D9E75' : pct >= 50 ? '#EF9F27' : '#E24B4A'

  return (
    <div style={{
      background: '#fff', borderRadius: 16, padding: '20px 16px',
      boxShadow: '0 2px 16px rgba(83,74,183,0.10)',
      border: '1.5px solid #EEEDFE',
    }}>
      <div style={{
        display: 'flex', justifyContent: 'space-between',
        alignItems: 'center', marginBottom: 8, padding: '0 4px',
      }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#1a1640' }}>
            Profil de compétences
          </div>
          <div style={{ fontSize: 12, color: '#888', marginTop: 2 }}>{studentName}</div>
        </div>
        <div style={{
          background: color + '18', border: `2px solid ${color}`,
          borderRadius: 10, padding: '6px 14px', textAlign: 'center',
        }}>
          <div style={{ fontSize: 20, fontWeight: 800, color }}>{pct}%</div>
          <div style={{ fontSize: 10, color, fontWeight: 600 }}>Score moyen de profil</div>
        </div>
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', gap: 16, padding: '0 4px', marginBottom: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#555' }}>
          <div style={{ width: 24, height: 3, borderRadius: 2, background: '#534AB7' }}/>
          Score élève
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#555' }}>
          <div style={{ width: 24, height: 3, borderRadius: 2, background: '#E24B4A', opacity: 0.6 }}/>
          Score maximum (5)
        </div>
      </div>

      <Plot
        data={[
          // Max reference (background)
          {
            type: 'scatterpolar',
            r: mVals,
            theta: cats,
            fill: 'toself',
            name: 'Référence max',
            line: { color: '#E24B4A', width: 1.5, dash: 'dot' },
            fillcolor: 'rgba(226,75,74,0.06)',
            hovertemplate: '<b>%{theta}</b><br>Max : %{r}/5<extra></extra>',
          },
          // Student score
          {
            type: 'scatterpolar',
            r: sVals,
            theta: cats,
            fill: 'toself',
            name: studentName,
            line: { color: '#534AB7', width: 2.5 },
            fillcolor: 'rgba(83,74,183,0.18)',
            hovertemplate: '<b>%{theta}</b><br>Score : %{r}/5<extra></extra>',
          },
        ]}
        layout={{
          polar: {
            radialaxis: {
              visible: true,
              range: [0, 5],
              tickvals: [1, 2, 3, 4, 5],
              ticktext: ['1', '2', '3', '4', '5'],
              gridcolor: '#E8E8F0',
              linecolor: '#E8E8F0',
              tickfont: { size: 9, color: '#aaa' },
            },
            angularaxis: {
              gridcolor: '#E8E8F0',
              linecolor: '#E8E8F0',
              tickfont: { size: 10, color: '#555' },
            },
            bgcolor: 'rgba(0,0,0,0)',
          },
          showlegend: false,
          paper_bgcolor: 'transparent',
          plot_bgcolor: 'transparent',
          margin: { l: 48, r: 48, t: 24, b: 24 },
          height: 360,
        }}
        config={{ displayModeBar: false, responsive: true }}
        style={{ width: '100%' }}
      />

      {/* Per-category mini bars */}
      <div style={{
        marginTop: 8, borderTop: '1px solid #f0f0f0', paddingTop: 14,
        display: 'flex', flexDirection: 'column', gap: 7,
      }}>
        {categories.map((cat, i) => {
          const val = studentScores[i] || 0
          const pctCat = Math.round((val / 5) * 100)
          const c = pctCat >= 70 ? '#1D9E75' : pctCat >= 50 ? '#EF9F27' : '#E24B4A'
          return (
            <div key={cat}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                <span style={{ color: '#555', fontWeight: 500 }}>{cat}</span>
                <span style={{ color: c, fontWeight: 700 }}>{val.toFixed(1)}/5</span>
              </div>
              <div style={{ background: '#f0f0f0', borderRadius: 4, height: 5 }}>
                <div style={{
                  width: `${pctCat}%`, height: '100%', borderRadius: 4,
                  background: c, transition: 'width 0.8s ease',
                }}/>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}