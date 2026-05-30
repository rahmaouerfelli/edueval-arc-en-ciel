import { useProfile } from '../context/ProfileContext'

export default function ProfileBar() {
  const { profile, clearProfile } = useProfile()
  if (!profile.role) return null

  const isEns = profile.role === 'ENSEIGNANTE'

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, zIndex: 999,
      background: isEns
        ? 'linear-gradient(135deg, #17384D, #245C63)'
        : 'linear-gradient(135deg, #294655, #3F6659)',
      color: '#fff',
      display: 'flex', alignItems: 'center',
      justifyContent: 'space-between',
      padding: '10px 28px', height: 52,
      boxShadow: '0 8px 20px rgba(16,34,49,0.16)',
      fontFamily: "'DM Sans', 'Segoe UI', sans-serif",
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 22 }}>{isEns ? '👩‍🏫' : '👩‍💼'}</span>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1 }}>
            {isEns ? profile.userName : 'Directrice'}
          </div>
          {profile.niveauNom && (
            <div style={{ fontSize: 11, opacity: 0.75, marginTop: 2 }}>
              {profile.niveauNom}
            </div>
          )}
        </div>
      </div>

      <button
        onClick={clearProfile}
        style={{
          background: 'rgba(255,255,255,0.18)',
          border: '1px solid rgba(255,255,255,0.3)',
          color: '#fff', borderRadius: 8,
          padding: '6px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
          transition: 'background 0.15s',
        }}
        onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.28)'}
        onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.18)'}
      >
        🔄 Changer de profil
      </button>
    </div>
  )
}
