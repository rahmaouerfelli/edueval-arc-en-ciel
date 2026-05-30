import { Routes, Route, Link, useLocation, Navigate } from 'react-router-dom'
import { useProfile } from './context/ProfileContext'
import ProfileBar from './components/ProfileBar'
import AccueilPage from './pages/AccueilPage'
import Home from './pages/Home'
import EvaluationPage from './pages/EvaluationPage'
import ClassDashboardPage from './pages/ClassDashboardPage'
import OrientationPage from './pages/OrientationPage'
import DirectorReportPage from './pages/DirectorReportPage'
import DirectorApplicationPage from './pages/DirectorApplicationPage'
import TeacherHistoryPage from './pages/TeacherHistoryPage'
import DirectorHistoryPage from './pages/DirectorHistoryPage'
import FundraisingPage from './pages/FundraisingPage'
import OrgProfilePage from './pages/OrgProfilePage'

const NAV_BY_ROLE = {
  ENSEIGNANTE: [
    { to: '/dashboard/enseignante', label: 'Accueil', icon: '🏠' },
    { to: '/evaluation', label: 'Évaluation individuelle', icon: '👤' },
    { to: '/classe', label: 'Mode classe', icon: '👥' },
    { to: '/orientation', label: 'Orientation GS', icon: '🎯' },
    { to: '/historique', label: 'Historique', icon: '🕘' },
  ],
  DIRECTRICE: [
    { to: '/directrice/rapport', label: 'Rapport', icon: '📋' },
    { to: '/directrice/candidature', label: 'Candidature', icon: '📝' },
    { to: '/directrice/historique', label: 'Historique', icon: '🕘' },
    { to: '/directrice/levee-de-fonds', label: 'Levée de fonds', icon: '💰' },
  ],
}

function getDefaultPath(role) {
  if (role === 'DIRECTRICE') return '/directrice/rapport'
  if (role === 'ENSEIGNANTE') return '/dashboard/enseignante'
  return '/accueil'
}

function ProtectedRoute({ children, role }) {
  const { profile, isLoaded } = useProfile()
  if (!isLoaded) return null
  if (!profile.role) return <Navigate to="/accueil" replace />
  if (role && profile.role !== role) {
    return <Navigate to={getDefaultPath(profile.role)} replace />
  }
  return children
}

export default function App() {
  const { pathname } = useLocation()
  const { profile } = useProfile()

  const isAccueil = pathname === '/accueil' || pathname === '/'
  const navItems = profile.role ? NAV_BY_ROLE[profile.role] || [] : []
  const appHomeLink = profile.role ? getDefaultPath(profile.role) : '/accueil'
  const isDirectrice = profile.role === 'DIRECTRICE'

  return (
    <div style={{ fontFamily: "'DM Sans','Segoe UI',sans-serif", minHeight: '100vh', background: '#F3F5F7' }}>

      {/* Profile bar — shown on all protected pages */}
      {!isAccueil && <ProfileBar />}

      {/* Main nav — only shown when logged in and not on accueil */}
      {!isAccueil && profile.role && (
        <header style={{
          background: '#102231',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          padding: '0 32px', height: 62, marginTop: 52,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          position: 'sticky', top: 52, zIndex: 100,
          boxShadow: '0 10px 28px rgba(16,34,49,0.18)',
        }}>
          <Link
            to={isDirectrice ? '/directrice/profil' : appHomeLink}
            style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10 }}
          >
            <div style={{
              width: 36, height: 36, borderRadius: 10,
              background: 'linear-gradient(135deg, #25506A, #3D7A6B)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18,
            }}>🌈</div>
            <span style={{ fontWeight: 800, fontSize: 20, color: '#fff' }}>Arc en Ciel</span>
          </Link>

          <nav style={{ display: 'flex', gap: 4 }}>
            {navItems.map(n => {
              const active = pathname === n.to
              return (
                <Link key={n.to} to={n.to} style={{
                  textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 6,
                  padding: '6px 14px', borderRadius: 8, fontSize: 13,
                  fontWeight: active ? 700 : 400,
                  color: active ? '#fff' : 'rgba(255,255,255,0.68)',
                  background: active ? 'rgba(111,168,161,0.18)' : 'transparent',
                  borderBottom: active ? '2px solid #6FA8A1' : '2px solid transparent',
                  transition: 'all 0.15s',
                }}>
                  <span>{n.icon}</span>{n.label}
                </Link>
              )
            })}
          </nav>
        </header>
      )}


      <main style={{
        maxWidth: 1180, margin: '0 auto',
        padding: isAccueil ? 0 : '32px 20px',
      }}>
        <Routes>
          <Route path="/" element={<AccueilPage />} />
          <Route path="/accueil" element={<AccueilPage />} />
          <Route path="/evaluation" element={<ProtectedRoute role="ENSEIGNANTE"><EvaluationPage /></ProtectedRoute>} />
          <Route path="/classe" element={<ProtectedRoute role="ENSEIGNANTE"><ClassDashboardPage /></ProtectedRoute>} />
          <Route path="/orientation" element={<ProtectedRoute role="ENSEIGNANTE"><OrientationPage /></ProtectedRoute>} />
          <Route path="/historique" element={<ProtectedRoute role="ENSEIGNANTE"><TeacherHistoryPage /></ProtectedRoute>} />
          <Route path="/directrice/rapport" element={<ProtectedRoute role="DIRECTRICE"><DirectorReportPage /></ProtectedRoute>} />
          <Route path="/directrice/candidature" element={<ProtectedRoute role="DIRECTRICE"><DirectorApplicationPage /></ProtectedRoute>} />
          <Route path="/directrice/historique" element={<ProtectedRoute role="DIRECTRICE"><DirectorHistoryPage /></ProtectedRoute>} />
          <Route path="/directrice/levee-de-fonds" element={<ProtectedRoute role="DIRECTRICE"><FundraisingPage /></ProtectedRoute>} />
          <Route path="/directrice/profil" element={<ProtectedRoute role="DIRECTRICE"><OrgProfilePage /></ProtectedRoute>} />
          <Route path="/dashboard/enseignante" element={<ProtectedRoute role="ENSEIGNANTE"><Home /></ProtectedRoute>} />
          <Route path="/dashboard/directrice" element={<ProtectedRoute role="DIRECTRICE"><Navigate to="/directrice/rapport" replace /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/accueil" replace />} />
        </Routes>
      </main>
    </div>
  )
}
