import { useEffect, useState } from 'react'
import { enseignantesApi } from '../api/client'
import { useProfile } from '../context/ProfileContext'

export default function AccueilPage() {
  const { setEnseignante, setDirectrice } = useProfile()

  const [enseignantes, setEnseignantes] = useState([])
  const [showList, setShowList]         = useState(false)
  const [selectedId, setSelectedId]     = useState('')
  const [loading, setLoading]           = useState(false)
  const [hovered, setHovered]           = useState(null)

  useEffect(() => {
    if (!showList || enseignantes.length > 0) return
    setLoading(true)
    enseignantesApi.getAll()
      .then(r => setEnseignantes(r.data))
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [showList])

  const handleConfirm = () => {
    const found = enseignantes.find(e => e.id === selectedId)
    if (!found) return
    setEnseignante(found.id, found.nom, found.niveau.nom)
  }

  const handleTeacherKeyDown = (event, teacherId) => {
    if (event.key !== 'Enter') return
    event.preventDefault()

    if (selectedId === teacherId) {
      handleConfirm()
      return
    }

    setSelectedId(teacherId)
  }

  return (
    <main style={{
      minHeight: '100vh', position: 'relative',
      fontFamily: "'DM Sans', 'Segoe UI', sans-serif",
    }}>

      {/* ── Background collage ── */}
      <div style={{ position: 'fixed', inset: 0, zIndex: 0 }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr 1fr 1fr',
          gridTemplateRows: '58vh 42vh',
          width: '100%', height: '100vh',
          gap: 3,
        }}>
          {/* top row: two wide landscapes */}
          <img src="/landing/bg1.jpg" alt="" style={{
            gridColumn: '1 / 3', gridRow: '1',
            width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 30%', display: 'block',
          }} />
          <img src="/landing/bg3.jpg" alt="" style={{
            gridColumn: '3 / 5', gridRow: '1',
            width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top', display: 'block',
          }} />
          {/* bottom row: four equal cells */}
          <img src="/landing/bg2.jpg" alt="" style={{
            gridColumn: '1', gridRow: '2',
            width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top', display: 'block',
          }} />
          <img src="/landing/bg4.jpg" alt="" style={{
            gridColumn: '2', gridRow: '2',
            width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center', display: 'block',
          }} />
          <img src="/landing/bg5.jpg" alt="" style={{
            gridColumn: '3', gridRow: '2',
            width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top', display: 'block',
          }} />
          <img src="/landing/bg6.jpg" alt="" style={{
            gridColumn: '4', gridRow: '2',
            width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top', display: 'block',
          }} />
        </div>
        {/* Gradient overlay to keep UI readable */}
        <div style={{
          position: 'absolute', inset: 0,
          background: 'linear-gradient(135deg, rgba(245,243,255,0.78) 0%, rgba(237,233,254,0.72) 50%, rgba(240,253,250,0.78) 100%)',
        }} />
      </div>

      {/* ── Foreground content ── */}
      <div style={{
        position: 'relative', zIndex: 1,
        minHeight: '100vh',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        padding: 24,
      }}>

      {/* Frosted-glass card */}
      <div style={{
        background: 'rgba(255,255,255,0.60)',
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)',
        borderRadius: 28,
        border: '1.5px solid rgba(255,255,255,0.75)',
        boxShadow: '0 8px 48px rgba(124,58,237,0.10), 0 2px 12px rgba(0,0,0,0.08)',
        padding: '48px 52px 52px',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
      }}>

      {/* Logo */}
      <div style={{ textAlign: 'center', marginBottom: 56 }}>
        <div style={{ fontSize: 56, marginBottom: 12 }}>🌈</div>
        <h1 style={{
          fontSize: 44, fontWeight: 900, margin: 0, letterSpacing: -1,
          background: 'linear-gradient(90deg, #7C3AED, #0F766E, #EA580C)',
          WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
        }}>
          Arc en Ciel
        </h1>
        <p style={{ fontSize: 16, color: '#6B7280', marginTop: 8, fontWeight: 500 }}>
          Plateforme d'évaluation pédagogique
        </p>
      </div>

      {/* Buttons row */}
      <div style={{
        display: 'flex', gap: 28, flexWrap: 'wrap',
        justifyContent: 'center', alignItems: 'flex-start',
      }}>

        {/* ENSEIGNANTE */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
          <button
            onClick={() => { setShowList(s => !s); setSelectedId('') }}
            onMouseEnter={() => setHovered('ens')}
            onMouseLeave={() => setHovered(null)}
            style={{
              minWidth: 220, minHeight: 90, borderRadius: 20, border: 'none',
              background: 'linear-gradient(135deg, #7C3AED, #9333EA)',
              color: '#fff', fontSize: 20, fontWeight: 800, cursor: 'pointer',
              display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 6,
              boxShadow: hovered === 'ens'
                ? '0 10px 36px rgba(124,58,237,0.45)'
                : '0 4px 18px rgba(124,58,237,0.28)',
              transform: hovered === 'ens' ? 'translateY(-4px)' : 'none',
              transition: 'all 0.2s ease',
            }}
          >
            <span style={{ fontSize: 30 }}>👩‍🏫</span>
            Je suis Enseignante
          </button>

          {/* List */}
          {showList && (
            <div style={{
              background: '#fff', borderRadius: 16, padding: 18,
              boxShadow: '0 8px 40px rgba(124,58,237,0.15)',
              border: '1.5px solid #EDE9FE', width: 290,
              animation: 'fadeSlide 0.2s ease',
            }}>
              <p style={{ fontSize: 13, color: '#7C3AED', fontWeight: 700, margin: '0 0 12px' }}>
                Sélectionnez votre nom :
              </p>

              {loading ? (
                <div style={{ textAlign: 'center', color: '#aaa', padding: '16px 0', fontSize: 13 }}>
                  ⏳ Chargement…
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
                  {enseignantes.map(e => {
                    const isSelected = selectedId === e.id
                    return (
                      <button
                        key={e.id}
                        onClick={() => setSelectedId(e.id)}
                        onKeyDown={event => handleTeacherKeyDown(event, e.id)}
                        style={{
                          width: '100%', padding: '10px 14px',
                          borderRadius: 10,
                          border: `2px solid ${isSelected ? '#7C3AED' : '#EDE9FE'}`,
                          background: isSelected ? '#F5F3FF' : '#FAFAFA',
                          color: isSelected ? '#7C3AED' : '#1a1640',
                          fontSize: 15, fontWeight: isSelected ? 700 : 400,
                          textAlign: 'left', cursor: 'pointer',
                          transition: 'all 0.15s',
                          boxShadow: isSelected ? '0 2px 8px rgba(124,58,237,0.15)' : 'none',
                        }}
                      >
                        {e.nom}
                      </button>
                    )
                  })}
                </div>
              )}

              {selectedId && (
                <div style={{
                  fontSize: 12, color: '#7C3AED', marginBottom: 12,
                  background: '#F5F3FF', borderRadius: 8, padding: '6px 10px',
                }}>
                  📚 {enseignantes.find(e => e.id === selectedId)?.niveau?.nom}
                </div>
              )}

              <button
                onClick={handleConfirm}
                disabled={!selectedId}
                style={{
                  width: '100%', padding: '12px 0', borderRadius: 10,
                  border: 'none', fontSize: 15, fontWeight: 700,
                  cursor: selectedId ? 'pointer' : 'not-allowed',
                  background: selectedId
                    ? 'linear-gradient(135deg, #7C3AED, #9333EA)'
                    : '#e5e5e5',
                  color: selectedId ? '#fff' : '#aaa',
                  boxShadow: selectedId ? '0 4px 14px rgba(124,58,237,0.3)' : 'none',
                  transition: 'all 0.15s',
                }}
              >
                Accéder →
              </button>
            </div>
          )}
        </div>

        {/* DIRECTRICE */}
        <button
          onClick={setDirectrice}
          onMouseEnter={() => setHovered('dir')}
          onMouseLeave={() => setHovered(null)}
          style={{
            minWidth: 220, minHeight: 90, borderRadius: 20, border: 'none',
            background: 'linear-gradient(135deg, #0F766E, #0D9488)',
            color: '#fff', fontSize: 20, fontWeight: 800, cursor: 'pointer',
            display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 6,
            boxShadow: hovered === 'dir'
              ? '0 10px 36px rgba(15,118,110,0.45)'
              : '0 4px 18px rgba(15,118,110,0.28)',
            transform: hovered === 'dir' ? 'translateY(-4px)' : 'none',
            transition: 'all 0.2s ease',
          }}
        >
          <span style={{ fontSize: 30 }}>👩‍💼</span>
          Je suis Directrice
        </button>
      </div>

      </div>{/* /frosted card */}
      </div>{/* /foreground */}

      <style>{`
        @keyframes fadeSlide {
          from { opacity: 0; transform: translateY(-8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </main>
  )
}
