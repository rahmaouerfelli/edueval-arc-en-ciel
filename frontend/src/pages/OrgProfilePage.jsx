import { useEffect, useState } from 'react'
import { fundraisingApi } from '../api/client'

const SECTIONS = [
  {
    title: 'Identité',
    icon: '🌈',
    color: '#4f46e5',
    bg: '#eef2ff',
    border: '#c7d2fe',
    fields: [
      { key: 'name', label: "Nom de l'association", multiline: false, placeholder: 'Ex : Arc en Ciel' },
      { key: 'address', label: 'Adresse', multiline: false, placeholder: 'Ex : 12 rue des Écoles, Tunis' },
      { key: 'phone', label: 'Téléphone', multiline: false, placeholder: 'Ex : +216 71 000 000' },
      { key: 'contact_email', label: 'Email de contact', multiline: false, placeholder: 'Ex : contact@arcenciel.tn' },
    ],
  },
  {
    title: 'Mission & activités',
    icon: '🎯',
    color: '#0f766e',
    bg: '#f0fdfa',
    border: '#99f6e4',
    fields: [
      { key: 'mission', label: 'Mission', multiline: true, placeholder: 'Décrivez la raison d\'être de l\'association…' },
      { key: 'activities', label: 'Activités', multiline: true, placeholder: 'Listez les activités principales…' },
    ],
  },
  {
    title: 'Public & équipe',
    icon: '👥',
    color: '#b45309',
    bg: '#fffbeb',
    border: '#fde68a',
    fields: [
      { key: 'target_audience', label: 'Public cible', multiline: true, placeholder: 'Décrivez les bénéficiaires…' },
      { key: 'team', label: 'Équipe', multiline: true, placeholder: 'Décrivez les membres et compétences de l\'équipe…' },
    ],
  },
]

export default function OrgProfilePage() {
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    fundraisingApi.getOrgProfile()
      .then(res => setForm(res.data.profile || {}))
      .catch(() => setError('Impossible de charger le profil.'))
  }, [])

  function handleChange(key, value) {
    setForm(prev => ({ ...prev, [key]: value }))
    setSaved(false)
  }

  async function handleSave() {
    setSaving(true)
    setError('')
    try {
      const res = await fundraisingApi.updateOrgProfile(form)
      setForm(res.data.profile)
      setSaved(true)
      setTimeout(() => setSaved(false), 3500)
    } catch {
      setError('Erreur lors de la sauvegarde.')
    } finally {
      setSaving(false)
    }
  }

  const filledCount = form
    ? Object.values(form).filter(v => typeof v === 'string' && v.trim()).length - 1 // exclude id
    : 0
  const totalFields = 8
  const completionPct = form ? Math.round((filledCount / totalFields) * 100) : 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>

      {/* ── Hero ── */}
      <section style={{
        background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #4f46e5 100%)',
        borderRadius: 24,
        padding: '36px 32px',
        color: '#fff',
        boxShadow: '0 16px 38px rgba(79,70,229,0.24)',
        position: 'relative',
        overflow: 'hidden',
      }}>
        {/* decorative circles */}
        <div style={{ position: 'absolute', top: -40, right: -40, width: 200, height: 200, borderRadius: '50%', background: 'rgba(255,255,255,0.05)', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', bottom: -60, right: 80, width: 160, height: 160, borderRadius: '50%', background: 'rgba(255,255,255,0.04)', pointerEvents: 'none' }} />

        <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 24 }}>
          <div>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '5px 12px', borderRadius: 999,
              background: 'rgba(255,255,255,0.18)',
              fontSize: 12, fontWeight: 700, letterSpacing: 0.6, textTransform: 'uppercase',
            }}>
              Direction
            </span>
            <h1 style={{ fontSize: 34, fontWeight: 900, margin: '14px 0 8px' }}>
              🌈 {form?.name || 'Arc en Ciel'}
            </h1>
            <p style={{ maxWidth: 560, lineHeight: 1.7, color: 'rgba(255,255,255,0.82)', fontSize: 15, margin: 0 }}>
              Ces informations alimentent chaque email de candidature généré par l'agent IA.
              Gardez-les à jour pour des courriers toujours percutants.
            </p>
          </div>

          {/* Completion ring */}
          {form && (
            <div style={{
              background: 'rgba(255,255,255,0.12)',
              borderRadius: 20,
              padding: '18px 24px',
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
              minWidth: 130, flexShrink: 0,
            }}>
              <CompletionRing pct={completionPct} />
              <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', fontWeight: 600, textAlign: 'center' }}>
                Profil complété
              </span>
            </div>
          )}
        </div>
      </section>

      {/* ── Loading / error ── */}
      {!form && (
        <div style={{ textAlign: 'center', padding: '40px 0', color: error ? '#b91c1c' : '#6b7280', fontSize: 15 }}>
          {error || 'Chargement du profil…'}
        </div>
      )}

      {/* ── Sections ── */}
      {form && SECTIONS.map(section => (
        <section key={section.title} style={{
          background: '#fff',
          borderRadius: 22,
          border: '1px solid #e2e8f0',
          boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
          overflow: 'hidden',
        }}>
          {/* Section header */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 12,
            padding: '18px 24px',
            background: section.bg,
            borderBottom: `1px solid ${section.border}`,
          }}>
            <div style={{
              width: 38, height: 38, borderRadius: 12,
              background: '#fff',
              border: `1.5px solid ${section.border}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 18, flexShrink: 0,
              boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
            }}>
              {section.icon}
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 16, color: section.color }}>
                {section.title}
              </div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 1 }}>
                {section.fields.length} champ{section.fields.length > 1 ? 's' : ''}
              </div>
            </div>
          </div>

          {/* Fields */}
          <div style={{ padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 20 }}>
            {section.fields.map(({ key, label, multiline, placeholder }) => (
              <Field
                key={key}
                label={label}
                value={form[key] || ''}
                multiline={multiline}
                placeholder={placeholder}
                accentColor={section.color}
                accentBorder={section.border}
                onChange={v => handleChange(key, v)}
              />
            ))}
          </div>
        </section>
      ))}

      {/* ── Save bar ── */}
      {form && (
        <div style={{
          position: 'sticky', bottom: 20,
          background: '#fff',
          borderRadius: 18,
          padding: '16px 24px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 8px 32px rgba(15,23,42,0.12)',
          display: 'flex', alignItems: 'center', gap: 16,
        }}>
          <div style={{ flex: 1 }}>
            {error ? (
              <span style={{ fontSize: 13, color: '#b91c1c', fontWeight: 600 }}>{error}</span>
            ) : saved ? (
              <span style={{ fontSize: 14, color: '#16a34a', fontWeight: 700 }}>
                ✓ Modifications sauvegardées — les prochains emails utiliseront ces informations.
              </span>
            ) : (
              <span style={{ fontSize: 13, color: '#6b7280' }}>
                Les modifications ne sont pas encore sauvegardées.
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            style={{
              border: 'none', borderRadius: 14,
              padding: '12px 30px',
              background: saving ? '#a5b4fc' : 'linear-gradient(135deg, #312e81, #4f46e5)',
              color: '#fff', fontWeight: 800, fontSize: 15, cursor: saving ? 'default' : 'pointer',
              boxShadow: saving ? 'none' : '0 4px 14px rgba(79,70,229,0.35)',
              transition: 'all 0.2s',
              flexShrink: 0,
            }}
          >
            {saving ? 'Sauvegarde…' : 'Sauvegarder'}
          </button>
        </div>
      )}
    </div>
  )
}

function Field({ label, value, multiline, placeholder, accentColor, accentBorder, onChange }) {
  const [focused, setFocused] = useState(false)
  const filled = value.trim().length > 0

  const borderColor = focused ? accentColor : filled ? accentBorder : '#e2e8f0'
  const shadow = focused ? `0 0 0 3px ${accentColor}22` : 'none'

  const style = {
    padding: '11px 14px',
    borderRadius: 12,
    border: `1.5px solid ${borderColor}`,
    fontSize: 14,
    color: '#1f2937',
    outline: 'none',
    width: '100%',
    boxSizing: 'border-box',
    fontFamily: 'inherit',
    lineHeight: 1.6,
    resize: 'vertical',
    transition: 'border-color 0.15s, box-shadow 0.15s',
    boxShadow: shadow,
    background: focused ? '#fff' : filled ? '#fafafa' : '#fff',
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', textTransform: 'uppercase', letterSpacing: 0.6 }}>
          {label}
        </label>
        {filled && (
          <span style={{ fontSize: 10, fontWeight: 700, color: accentColor, background: `${accentColor}18`, padding: '2px 7px', borderRadius: 999 }}>
            ✓
          </span>
        )}
      </div>
      {multiline ? (
        <textarea
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          rows={3}
          style={style}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      ) : (
        <input
          type="text"
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          style={style}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      )}
    </div>
  )
}

function CompletionRing({ pct }) {
  const r = 28
  const circ = 2 * Math.PI * r
  const dash = (pct / 100) * circ

  return (
    <div style={{ position: 'relative', width: 72, height: 72 }}>
      <svg width="72" height="72" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="36" cy="36" r={r} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="6" />
        <circle
          cx="36" cy="36" r={r} fill="none"
          stroke="#a5f3fc"
          strokeWidth="6"
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 0.6s ease' }}
        />
      </svg>
      <div style={{
        position: 'absolute', inset: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 15, fontWeight: 800, color: '#fff',
      }}>
        {pct}%
      </div>
    </div>
  )
}
