import { useMemo, useState } from 'react'
import { chatApi } from '../api/client'

const CHAT_MODES = {
  translate: {
    label: 'Traduction en arabe',
    prompt: 'Écrivez la phrase à traduire en arabe.',
    placeholder: 'Entrez la phrase à traduire…',
    toBackendMessage: (value) => `traduire en arabe : ${value}`,
    toDisplayMessage: (value) => `Traduction en arabe : ${value}`,
  },
  student: {
    label: "Résultat d'un enfant",
    prompt: "Donnez-moi le nom de l'enfant.",
    placeholder: "Entrez le nom de l'enfant…",
    toBackendMessage: (value) => `donne-moi le dernier resultat de ${value}`,
    toDisplayMessage: (value) => `Résultat de ${value}`,
  },
  free: {
    label: 'Autre question',
    prompt: 'Je vous écoute. Posez votre question librement.',
    placeholder: 'Posez une question pédagogique…',
    toBackendMessage: (value) => value,
    toDisplayMessage: (value) => value,
  },
}

const DEFAULT_MODE = {
  label: 'Mode libre',
  prompt: 'Je vous écoute. Posez votre question librement.',
  placeholder: 'Posez une question pédagogique…',
  toBackendMessage: (value) => value,
  toDisplayMessage: (value) => value,
}

export default function AIChat({ context = '' }) {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Bonjour ! Je suis NejiBot. Comment puis-je vous aider ? Choisissez une option ci-dessous ou posez directement votre question.',
    },
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [activeMode, setActiveMode] = useState(null)

  const activeModeConfig = useMemo(
    () => (activeMode ? CHAT_MODES[activeMode] : DEFAULT_MODE),
    [activeMode]
  )

  function selectMode(modeKey) {
    const modeConfig = CHAT_MODES[modeKey]
    if (!modeConfig || loading) return

    setActiveMode(modeKey)
    setMessages(prev => [
      ...prev,
      { role: 'user', text: modeConfig.label },
      { role: 'assistant', text: modeConfig.prompt },
    ])
  }

  async function send() {
    if (!input.trim() || loading) return
    const userMsg = input.trim()
    const backendMessage = activeModeConfig.toBackendMessage(userMsg)
    const displayMessage = activeModeConfig.toDisplayMessage(userMsg)

    setMessages(prev => [...prev, { role: 'user', text: displayMessage }])
    setInput('')
    setLoading(true)
    try {
      const res = await chatApi.send(backendMessage, context)
      setMessages(prev => [...prev, { role: 'assistant', text: res.data.response }])
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', text: 'Erreur de connexion. Veuillez réessayer.' }])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      background: '#fff', borderRadius: 12, boxShadow: '0 1px 6px rgba(0,0,0,0.08)',
      display: 'flex', flexDirection: 'column', height: 420,
    }}>
      <div style={{
        background: '#534AB7', color: '#fff', padding: '12px 16px',
        borderRadius: '12px 12px 0 0', fontSize: 14, fontWeight: 600,
      }}>
        🤖 Assistant NejiBot
      </div>

      <div style={{
        flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 10,
      }}>
        {messages.map((m, i) => (
          <div key={i} style={{
            alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
            maxWidth: '80%',
            background: m.role === 'user' ? '#534AB7' : '#F1EFE8',
            color: m.role === 'user' ? '#fff' : '#333',
            padding: '8px 14px', borderRadius: 10, fontSize: 13, lineHeight: 1.6,
          }}>
            {m.text}
          </div>
        ))}
        {loading && (
          <div style={{
            alignSelf: 'flex-start', background: '#F1EFE8',
            padding: '8px 14px', borderRadius: 10, fontSize: 13, color: '#888',
          }}>
            Rédaction en cours…
          </div>
        )}

        <div style={{
          marginTop: 6,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
        }}>
          {Object.entries(CHAT_MODES).map(([modeKey, modeConfig]) => {
            const isActive = activeMode === modeKey
            return (
              <button
                key={modeKey}
                type="button"
                onClick={() => selectMode(modeKey)}
                disabled={loading}
                style={{
                  border: `1px solid ${isActive ? '#534AB7' : '#D9D6F5'}`,
                  background: isActive ? '#EEEDFE' : '#fff',
                  color: isActive ? '#4338CA' : '#534AB7',
                  borderRadius: 999,
                  padding: '7px 12px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: loading ? 'wait' : 'pointer',
                }}
              >
                {modeConfig.label}
              </button>
            )
          })}
        </div>
      </div>

      <div style={{
        padding: '12px 16px', borderTop: '1px solid #eee',
        display: 'flex', flexDirection: 'column', gap: 10,
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }}>
          <div style={{ fontSize: 12, color: '#6B7280' }}>
            Mode actif : <strong style={{ color: '#534AB7' }}>{activeModeConfig.label}</strong>
          </div>
          {activeMode && (
            <button
              type="button"
              onClick={() => setActiveMode(null)}
              disabled={loading}
              style={{
                border: 'none',
                background: 'transparent',
                color: '#534AB7',
                fontSize: 12,
                fontWeight: 700,
                cursor: loading ? 'wait' : 'pointer',
                padding: 0,
              }}
            >
              Revenir au mode libre
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && send()}
          placeholder={activeModeConfig.placeholder}
          style={{
            flex: 1, padding: '8px 12px', borderRadius: 8,
            border: '1px solid #ccc', fontSize: 13,
          }}
        />
        <button
          onClick={send}
          disabled={loading}
          style={{
            padding: '8px 18px', borderRadius: 8, border: 'none',
            background: '#534AB7', color: '#fff', fontSize: 13, fontWeight: 600,
          }}
        >
          Envoyer
        </button>
        </div>
      </div>
    </div>
  )
}
