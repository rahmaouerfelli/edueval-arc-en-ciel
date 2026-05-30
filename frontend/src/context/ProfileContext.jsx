import { createContext, useContext, useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

const ProfileContext = createContext(null)

const KEYS = {
  role:      'arcenciel_role',
  userId:    'arcenciel_userId',
  userName:  'arcenciel_userName',
  niveauNom: 'arcenciel_niveauNom',
}

export function ProfileProvider({ children }) {
  const navigate = useNavigate()
  const [isLoaded, setIsLoaded] = useState(false)
  const [profile, setProfile] = useState({
    role: null, userId: null, userName: null, niveauNom: null,
  })

  // Restore from localStorage on mount
  useEffect(() => {
    const role      = localStorage.getItem(KEYS.role)
    const userId    = localStorage.getItem(KEYS.userId)
    const userName  = localStorage.getItem(KEYS.userName)
    const niveauNom = localStorage.getItem(KEYS.niveauNom)
    if (role) setProfile({ role, userId, userName, niveauNom })
    setIsLoaded(true)
  }, [])

  const setEnseignante = (userId, userName, niveauNom) => {
    localStorage.setItem(KEYS.role,      'ENSEIGNANTE')
    localStorage.setItem(KEYS.userId,    userId)
    localStorage.setItem(KEYS.userName,  userName)
    localStorage.setItem(KEYS.niveauNom, niveauNom)
    setProfile({ role: 'ENSEIGNANTE', userId, userName, niveauNom })
    navigate('/dashboard/enseignante')
  }

  const setDirectrice = () => {
    localStorage.setItem(KEYS.role, 'DIRECTRICE')
    localStorage.removeItem(KEYS.userId)
    localStorage.removeItem(KEYS.userName)
    localStorage.removeItem(KEYS.niveauNom)
    setProfile({ role: 'DIRECTRICE', userId: null, userName: null, niveauNom: null })
    navigate('/dashboard/directrice')
  }

  const clearProfile = () => {
    Object.values(KEYS).forEach(k => localStorage.removeItem(k))
    setProfile({ role: null, userId: null, userName: null, niveauNom: null })
    navigate('/accueil')
  }

  return (
    <ProfileContext.Provider value={{
      profile, setEnseignante, setDirectrice, clearProfile, isLoaded,
    }}>
      {children}
    </ProfileContext.Provider>
  )
}

export function useProfile() {
  const ctx = useContext(ProfileContext)
  if (!ctx) throw new Error('useProfile must be used inside ProfileProvider')
  return ctx
}