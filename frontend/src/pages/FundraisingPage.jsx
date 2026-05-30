import { useEffect, useRef, useState } from 'react'
import { fundraisingApi } from '../api/client'

const STATUS_LABEL = {
  draft: 'Brouillon',
  sent: 'Envoyé',
  replied: 'Réponse reçue',
  no_response: 'Sans réponse',
}

const STATUS_STYLE = {
  draft:       { background: '#fef9c3', color: '#854d0e', border: '1px solid #fde68a' },
  sent:        { background: '#dcfce7', color: '#166534', border: '1px solid #bbf7d0' },
  replied:     { background: '#dbeafe', color: '#1e40af', border: '1px solid #bfdbfe' },
  no_response: { background: '#fee2e2', color: '#991b1b', border: '1px solid #fecaca' },
}

function formatDate(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
  } catch {
    return iso
  }
}

function openMailto(email) {
  const subject = encodeURIComponent(email.subject || '')
  const body = encodeURIComponent(email.body || '')
  const to = encodeURIComponent(email.recipient_email || '')
  const a = document.createElement('a')
  a.href = `mailto:${to}?subject=${subject}&body=${body}`
  a.click()
}

export default function FundraisingPage() {
  const [activeTab, setActiveTab] = useState('sites')
  const [websites, setWebsites] = useState([])
  const [opportunities, setOpportunities] = useState([])
  const [emails, setEmails] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Sites form
  const [newUrl, setNewUrl] = useState('')
  const [newLabel, setNewLabel] = useState('')
  const [addingWebsite, setAddingWebsite] = useState(false)
  const [addError, setAddError] = useState('')

  // Per-website scan state
  const [scanningWebsite, setScanningWebsite] = useState(null)
  const [scanMsg, setScanMsg] = useState('')
  const [scanDiag, setScanDiag] = useState(null)   // last scan diagnostic

  // Preview state
  const [previewingWebsite, setPreviewingWebsite] = useState(null)
  const [previewData, setPreviewData] = useState(null)

  // Opportunity drafting
  const [draftingEmail, setDraftingEmail] = useState(null)
  const [draftMsg, setDraftMsg] = useState('')

  // Email sending
  const [sendingEmail, setSendingEmail] = useState(null)
  const [sendMsg, setSendMsg] = useState('')

  // Email regeneration
  const [regeneratingEmail, setRegeneratingEmail] = useState(null)

  // Email sub-tab and expand
  const [emailSubTab, setEmailSubTab] = useState('draft')
  const [expandedEmail, setExpandedEmail] = useState(null)

  // Full scan
  const [fullScanMsg, setFullScanMsg] = useState('')

  // Scan progress bar
  const SCAN_ESTIMATED_MS = 70000
  const [scanProgress, setScanProgress] = useState({
    active: false,
    complete: false,
    elapsed: 0,
    estimated: SCAN_ESTIMATED_MS,
    label: '',
  })
  const scanProgressRef = useRef(scanProgress)
  scanProgressRef.current = scanProgress

  async function loadAll() {
    setLoading(true)
    setError('')
    try {
      const [w, o, e] = await Promise.all([
        fundraisingApi.getWebsites(),
        fundraisingApi.getOpportunities(),
        fundraisingApi.getEmails(),
      ])
      setWebsites(w.data.websites || [])
      setOpportunities(o.data.opportunities || [])
      setEmails(e.data.emails || [])
    } catch {
      setError('Impossible de charger les données. Vérifiez que le backend tourne sur le port 8000.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadAll() }, [])

  useEffect(() => {
    if (!scanProgress.active) return
    const id = setInterval(() => {
      setScanProgress(prev => {
        if (!prev.active) return prev
        return { ...prev, elapsed: Math.min(prev.elapsed + 100, prev.estimated) }
      })
    }, 100)
    return () => clearInterval(id)
  }, [scanProgress.active])

  async function handleAddWebsite(e) {
    e.preventDefault()
    if (!newUrl.trim() || !newLabel.trim()) return
    setAddingWebsite(true)
    setAddError('')
    try {
      const res = await fundraisingApi.addWebsite({ url: newUrl.trim(), label: newLabel.trim() })
      setWebsites(prev => [res.data.website, ...prev])
      setNewUrl('')
      setNewLabel('')
    } catch (err) {
      setAddError(err.response?.data?.detail || 'Erreur lors de l\'ajout.')
    } finally {
      setAddingWebsite(false)
    }
  }

  async function handleDeleteWebsite(id) {
    try {
      await fundraisingApi.deleteWebsite(id)
      setWebsites(prev => prev.filter(w => w.id !== id))
      setOpportunities(prev => prev.filter(o => o.website_id !== id))
    } catch {
      // silent
    }
  }

  async function handleScanWebsite(website) {
    setScanningWebsite(website.id)
    setScanMsg('')
    setScanProgress({
      active: true,
      complete: false,
      elapsed: 0,
      estimated: SCAN_ESTIMATED_MS,
      label: `Analyse de « ${website.label} »…`,
    })
    try {
      const res = await fundraisingApi.scanWebsite(website.id)
      const d = res.data
      setScanDiag({
        label: website.label,
        chars_fetched: d.chars_fetched,
        ai_found: d.ai_found,
        new_count: d.new_count,
        warning: d.warning,
        error: d.error,
      })
      setScanProgress(prev => ({ ...prev, active: false, complete: true }))
      setTimeout(() => setScanProgress({ active: false, complete: false, elapsed: 0, estimated: SCAN_ESTIMATED_MS, label: '' }), 3000)
      const oppsRes = await fundraisingApi.getOpportunities()
      setOpportunities(oppsRes.data.opportunities || [])
    } catch (err) {
      setScanDiag({ label: website.label, error: err.message || 'Erreur réseau.', chars_fetched: 0, ai_found: 0, new_count: 0 })
      setScanProgress({ active: false, complete: false, elapsed: 0, estimated: SCAN_ESTIMATED_MS, label: '' })
    } finally {
      setScanningWebsite(null)
    }
  }

  async function handleFullScan() {
    setFullScanMsg('')
    const siteCount = Math.max(websites.length, 1)
    setScanProgress({
      active: true,
      complete: false,
      elapsed: 0,
      estimated: siteCount * SCAN_ESTIMATED_MS,
      label: `Analyse de ${siteCount} site${siteCount > 1 ? 's' : ''}…`,
    })
    try {
      const res = await fundraisingApi.triggerFullScan()
      const d = res.data
      setScanDiag({
        label: `${websites.length} site${websites.length > 1 ? 's' : ''}`,
        chars_fetched: d.chars_fetched,
        ai_found: d.ai_found,
        new_count: d.new_count,
        warning: d.warning,
        error: d.error,
      })
      setScanProgress(prev => ({ ...prev, active: false, complete: true }))
      setTimeout(() => setScanProgress({ active: false, complete: false, elapsed: 0, estimated: SCAN_ESTIMATED_MS, label: '' }), 3000)
      const oppsRes = await fundraisingApi.getOpportunities()
      setOpportunities(oppsRes.data.opportunities || [])
    } catch (err) {
      setScanDiag({ label: 'tous les sites', error: err.message || 'Erreur réseau.', chars_fetched: 0, ai_found: 0, new_count: 0 })
      setScanProgress({ active: false, complete: false, elapsed: 0, estimated: SCAN_ESTIMATED_MS, label: '' })
    }
  }

  async function handlePreview(website) {
    setPreviewingWebsite(website.id)
    setPreviewData(null)
    try {
      const res = await fundraisingApi.previewWebsite(website.id)
      setPreviewData(res.data)
    } catch (err) {
      setPreviewData({ error: err.message || 'Erreur réseau.', chars_fetched: 0, preview: '' })
    } finally {
      setPreviewingWebsite(null)
    }
  }

  async function handleDraftEmail(opportunityId) {
    setDraftingEmail(opportunityId)
    setDraftMsg('')
    try {
      await fundraisingApi.draftEmail(opportunityId)
      const emailsRes = await fundraisingApi.getEmails()
      setEmails(emailsRes.data.emails || [])
      setDraftMsg('Email généré. Consultez l\'onglet Emails.')
      await fundraisingApi.markOpportunitySeen(opportunityId)
      setOpportunities(prev => prev.map(o => o.id === opportunityId ? { ...o, is_new: 0 } : o))
    } catch {
      setDraftMsg('Erreur lors de la génération de l\'email.')
    } finally {
      setDraftingEmail(null)
    }
  }

  async function handleSendEmail(emailId) {
    setSendingEmail(emailId)
    setSendMsg('')
    try {
      await fundraisingApi.sendEmail(emailId)
      setEmails(prev => prev.map(e => e.id === emailId ? { ...e, status: 'sent' } : e))
      setSendMsg('Email envoyé au président.')
      setTimeout(() => setSendMsg(''), 4000)
    } catch (err) {
      setSendMsg(err.response?.data?.detail || 'Erreur lors de l\'envoi.')
    } finally {
      setSendingEmail(null)
    }
  }

  async function handleMarkSent(emailId) {
    try {
      await fundraisingApi.updateEmailStatus(emailId, 'sent')
      setEmails(prev => prev.map(e => e.id === emailId ? { ...e, status: 'sent' } : e))
    } catch {
      // silent
    }
  }

  async function handleUpdateStatus(emailId, status) {
    try {
      await fundraisingApi.updateEmailStatus(emailId, status)
      setEmails(prev => prev.map(e => e.id === emailId ? { ...e, status } : e))
    } catch {
      // silent
    }
  }

  async function handleDeleteEmail(emailId) {
    try {
      await fundraisingApi.deleteEmail(emailId)
      setEmails(prev => prev.filter(e => e.id !== emailId))
    } catch {
      // silent
    }
  }

  async function handleRegenerateEmail(email) {
    setRegeneratingEmail(email.id)
    try {
      const res = await fundraisingApi.draftEmail(email.opportunity_id)
      await fundraisingApi.deleteEmail(email.id)
      const emailsRes = await fundraisingApi.getEmails()
      const updated = emailsRes.data.emails || []
      setEmails(updated)
      const newEmail = updated.find(e => e.opportunity_id === email.opportunity_id && e.id !== email.id)
      if (newEmail) setExpandedEmail(newEmail.id)
    } catch {
      // silent — old draft stays visible
    } finally {
      setRegeneratingEmail(null)
    }
  }

  const newOppsCount = opportunities.filter(o => o.is_new).length
  const draftCount = emails.filter(e => e.status === 'draft').length
  const sentCount = emails.filter(e => e.status === 'sent').length

  const filteredEmails = emails.filter(e =>
    emailSubTab === 'draft' ? e.status === 'draft' : e.status !== 'draft'
  )

  if (loading) {
    return (
      <div style={pageStyle}>
        <section style={heroStyle}>
          <span style={heroBadgeStyle}>Direction</span>
          <h1 style={heroTitleStyle}>Levée de fonds</h1>
          <p style={heroTextStyle}>Chargement des données...</p>
        </section>
      </div>
    )
  }

  if (error) {
    return (
      <div style={pageStyle}>
        <section style={heroStyle}>
          <span style={heroBadgeStyle}>Direction</span>
          <h1 style={heroTitleStyle}>Levée de fonds</h1>
          <p style={heroTextStyle}>{error}</p>
        </section>
      </div>
    )
  }

  return (
    <div style={pageStyle}>
      {/* Hero */}
      <section style={heroStyle}>
        <span style={heroBadgeStyle}>Direction</span>
        <h1 style={heroTitleStyle}>Levée de fonds</h1>
        <p style={heroTextStyle}>
          L'agent IA surveille les sites que vous indiquez et détecte automatiquement
          les nouvelles opportunités de financement. Générez des emails de candidature
          en un clic, puis validez avant d'envoyer.
        </p>
      </section>

      {/* Stats */}
      <section style={statsGridStyle}>
        <StatCard label="Sites surveillés" value={websites.length} tone="#4f46e5" />
        <StatCard label="Opportunités" value={opportunities.length} tone="#0f766e" />
        <StatCard label="Nouvelles" value={newOppsCount} tone="#d97706" />
        <StatCard label="Emails envoyés" value={sentCount} tone="#2563eb" />
      </section>

      {/* Tab bar */}
      <div style={tabBarStyle}>
        {[
          { key: 'sites', label: 'Sites surveillés', badge: websites.length },
          { key: 'opportunities', label: 'Opportunités', badge: newOppsCount > 0 ? `${newOppsCount} nouvelles` : opportunities.length },
          { key: 'emails', label: 'Emails', badge: draftCount > 0 ? `${draftCount} brouillons` : sentCount },
        ].map(t => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            style={{
              ...tabBtnStyle,
              background: activeTab === t.key ? '#312e81' : '#fff',
              color: activeTab === t.key ? '#fff' : '#374151',
              borderColor: activeTab === t.key ? '#312e81' : '#e2e8f0',
            }}
          >
            {t.label}
            <span style={{
              marginLeft: 8,
              padding: '2px 8px',
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 700,
              background: activeTab === t.key ? 'rgba(255,255,255,0.18)' : '#f1f5f9',
              color: activeTab === t.key ? '#fff' : '#64748b',
            }}>
              {t.badge}
            </span>
          </button>
        ))}
      </div>

      {/* ── Sites tab ── */}
      {activeTab === 'sites' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={panelStyle}>
            <div style={panelHeaderStyle}>
              <div>
                <div style={tagStyle}>Ajouter un site</div>
                <h2 style={panelTitleStyle}>Nouveau site à surveiller</h2>
                <p style={panelSubStyle}>
                  L'agent vérifiera ce site toutes les {6} heures et détectera les nouvelles opportunités.
                </p>
              </div>
            </div>
            <form onSubmit={handleAddWebsite} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div style={{ flex: '2 1 220px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={labelStyle}>URL du site</label>
                <input
                  type="url"
                  value={newUrl}
                  onChange={e => setNewUrl(e.target.value)}
                  placeholder="https://www.example.org/subventions"
                  required
                  style={inputStyle}
                />
              </div>
              <div style={{ flex: '1 1 160px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={labelStyle}>Nom du site</label>
                <input
                  type="text"
                  value={newLabel}
                  onChange={e => setNewLabel(e.target.value)}
                  placeholder="Ex : Fondation XYZ"
                  required
                  style={inputStyle}
                />
              </div>
              <button
                type="submit"
                disabled={addingWebsite}
                style={{ ...primaryBtnStyle, flexShrink: 0 }}
              >
                {addingWebsite ? 'Ajout…' : '+ Ajouter'}
              </button>
            </form>
            {addError && <p style={errorTextStyle}>{addError}</p>}
          </div>

          {websites.length === 0 ? (
            <div style={emptyStyle}>Aucun site ajouté. Ajoutez un site ci-dessus pour commencer.</div>
          ) : (
            <div style={panelStyle}>
              <div style={panelHeaderStyle}>
                <div>
                  <div style={tagStyle}>Sites enregistrés</div>
                  <h2 style={panelTitleStyle}>Sites sous surveillance</h2>
                </div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  {fullScanMsg && <span style={{ fontSize: 13, color: '#4f46e5' }}>{fullScanMsg}</span>}
                  <button
                    type="button"
                    onClick={handleFullScan}
                    disabled={scanProgress.active || scanningWebsite !== null}
                    style={{ ...outlineBtnStyle, opacity: (scanProgress.active || scanningWebsite !== null) ? 0.5 : 1 }}
                  >
                    Scanner tous les sites
                  </button>
                  <button type="button" onClick={loadAll} style={outlineBtnStyle}>
                    Rafraîchir
                  </button>
                </div>
              </div>
              {(scanProgress.active || scanProgress.complete) && (
                <div style={{ marginBottom: 16 }}>
                  <ScanProgressBar
                    elapsed={scanProgress.elapsed}
                    estimated={scanProgress.estimated}
                    complete={scanProgress.complete}
                    label={scanProgress.label}
                  />
                </div>
              )}
              {scanDiag && !scanProgress.active && (
                <ScanDiagnostic diag={scanDiag} onDismiss={() => setScanDiag(null)} />
              )}
              {previewData && (
                <div style={{ marginBottom: 16, borderRadius: 14, border: '1px solid #c7d2fe', background: '#eef2ff', padding: '14px 16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span style={{ fontWeight: 700, fontSize: 13, color: '#312e81' }}>
                      Aperçu du contenu extrait — {previewData.chars_fetched} caractères
                    </span>
                    <button type="button" onClick={() => setPreviewData(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, color: '#6366f1' }}>✕</button>
                  </div>
                  {previewData.warning && <p style={{ fontSize: 12, color: '#b45309', background: '#fef9c3', borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>{previewData.warning}</p>}
                  {previewData.error && <p style={{ fontSize: 12, color: '#b91c1c' }}>{previewData.error}</p>}
                  {previewData.preview && (
                    <pre style={{ margin: 0, fontSize: 11, color: '#374151', whiteSpace: 'pre-wrap', maxHeight: 220, overflowY: 'auto', background: '#fff', borderRadius: 8, padding: '10px 12px', border: '1px solid #e0e7ff' }}>
                      {previewData.preview}
                    </pre>
                  )}
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {websites.map(website => (
                  <div key={website.id} style={websiteRowStyle}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 15, color: '#1e1b4b', marginBottom: 2 }}>
                        {website.label}
                      </div>
                      <a
                        href={website.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ fontSize: 12, color: '#6366f1', wordBreak: 'break-all' }}
                      >
                        {website.url}
                      </a>
                      <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>
                        Dernier scan : {website.last_checked_at ? formatDate(website.last_checked_at) : 'Jamais'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => handlePreview(website)}
                        disabled={previewingWebsite === website.id || scanProgress.active}
                        style={{ ...outlineBtnStyle, fontSize: 13, padding: '8px 14px', opacity: (previewingWebsite === website.id || scanProgress.active) ? 0.5 : 1 }}
                      >
                        {previewingWebsite === website.id ? 'Chargement…' : 'Aperçu'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleScanWebsite(website)}
                        disabled={scanProgress.active || scanningWebsite !== null}
                        style={{ ...outlineBtnStyle, opacity: (scanProgress.active || scanningWebsite !== null) ? 0.5 : 1 }}
                      >
                        {scanningWebsite === website.id ? 'Scan…' : 'Scanner'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteWebsite(website.id)}
                        style={dangerBtnStyle}
                      >
                        Supprimer
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── Opportunities tab ── */}
      {activeTab === 'opportunities' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={panelStyle}>
            <div style={panelHeaderStyle}>
              <div>
                <div style={tagStyle}>Découvertes par l'agent</div>
                <h2 style={panelTitleStyle}>Opportunités de financement</h2>
                <p style={panelSubStyle}>
                  Cliquez sur "Générer un email" pour qu'une IA rédige un email de candidature prêt à relire.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {draftMsg && <span style={{ fontSize: 13, color: '#4f46e5', alignSelf: 'center' }}>{draftMsg}</span>}
                <button type="button" onClick={loadAll} style={outlineBtnStyle}>
                  Rafraîchir
                </button>
              </div>
            </div>

            {opportunities.length === 0 ? (
              <div style={emptyStyle}>
                Aucune opportunité trouvée. Ajoutez des sites à surveiller et lancez un scan.
              </div>
            ) : (
              <div style={oppGridStyle}>
                {opportunities.map(opp => (
                  <div key={opp.id} style={oppCardStyle}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div style={{ fontWeight: 700, fontSize: 15, color: '#1e1b4b', lineHeight: 1.4, flex: 1 }}>
                        {opp.title}
                        {opp.is_new ? (
                          <span style={newBadgeStyle}>Nouveau</span>
                        ) : null}
                      </div>
                    </div>

                    {opp.website_label && (
                      <div style={{ fontSize: 11, color: '#6366f1', fontWeight: 600 }}>
                        {opp.website_label}
                      </div>
                    )}

                    {opp.description && (
                      <p style={{ fontSize: 13, color: '#4b5563', lineHeight: 1.5, margin: 0 }}>
                        {opp.description.length > 160
                          ? opp.description.slice(0, 160) + '…'
                          : opp.description}
                      </p>
                    )}

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {opp.amount && (
                        <span style={chipStyle('#d1fae5', '#065f46')}>
                          {opp.amount}
                        </span>
                      )}
                      {opp.deadline && (
                        <span style={chipStyle('#fef3c7', '#78350f')}>
                          Echéance : {opp.deadline}
                        </span>
                      )}
                      {opp.contact_name && (
                        <span style={chipStyle('#ede9fe', '#4c1d95')}>
                          {opp.contact_name}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <button
                        type="button"
                        onClick={() => handleDraftEmail(opp.id)}
                        disabled={draftingEmail === opp.id}
                        style={primaryBtnStyle}
                      >
                        {draftingEmail === opp.id ? 'Génération…' : 'Générer un email'}
                      </button>
                      {(opp.source_url || opp.website_url) && (
                        <a
                          href={opp.source_url || opp.website_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ fontSize: 13, color: '#6366f1', textDecoration: 'underline' }}
                        >
                          {opp.source_url ? 'Voir la page' : 'Voir le site source'}
                        </a>
                      )}
                    </div>

                    <div style={{ fontSize: 11, color: '#9ca3af' }}>
                      Découvert le {formatDate(opp.discovered_at)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── Emails tab ── */}
      {activeTab === 'emails' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={panelStyle}>
            <div style={panelHeaderStyle}>
              <div>
                <div style={tagStyle}>Suivi des emails</div>
                <h2 style={panelTitleStyle}>Emails générés par l'agent</h2>
                <p style={panelSubStyle}>
                  Relisez le brouillon, ouvrez-le dans votre messagerie, puis marquez-le comme envoyé.
                </p>
              </div>
              <button type="button" onClick={loadAll} style={outlineBtnStyle}>
                Rafraîchir
              </button>
            </div>

            {/* Sub-tabs */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
              {[
                { key: 'draft', label: `Brouillons (${draftCount})` },
                { key: 'sent', label: `Envoyés & suivi (${emails.filter(e => e.status !== 'draft').length})` },
              ].map(st => (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setEmailSubTab(st.key)}
                  style={{
                    ...tabBtnStyle,
                    fontSize: 13,
                    padding: '8px 16px',
                    background: emailSubTab === st.key ? '#312e81' : '#f8fafc',
                    color: emailSubTab === st.key ? '#fff' : '#374151',
                    borderColor: emailSubTab === st.key ? '#312e81' : '#e2e8f0',
                  }}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {filteredEmails.length === 0 ? (
              <div style={emptyStyle}>
                {emailSubTab === 'draft'
                  ? 'Aucun brouillon. Générez un email depuis l\'onglet Opportunités.'
                  : 'Aucun email envoyé pour le moment.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {filteredEmails.map(email => {
                  const expanded = expandedEmail === email.id
                  return (
                    <div key={email.id} style={emailCardStyle}>
                      <div
                        style={{ display: 'flex', justifyContent: 'space-between', gap: 12, cursor: 'pointer', flexWrap: 'wrap' }}
                        onClick={() => setExpandedEmail(expanded ? null : email.id)}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 15, color: '#1e1b4b', marginBottom: 2 }}>
                            {email.subject}
                          </div>
                          {email.recipient_name || email.recipient_email ? (
                            <div style={{ fontSize: 13, color: '#6b7280' }}>
                              À : {[email.recipient_name, email.recipient_email].filter(Boolean).join(' — ')}
                            </div>
                          ) : (
                            <div style={{ fontSize: 13, color: '#9ca3af' }}>Destinataire non renseigné</div>
                          )}
                          {email.opportunity_title && (
                            <div style={{ fontSize: 12, color: '#6366f1', marginTop: 2 }}>
                              {email.opportunity_title}
                            </div>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                          <span style={{ ...statusBadgeStyle, ...STATUS_STYLE[email.status] }}>
                            {STATUS_LABEL[email.status] || email.status}
                          </span>
                          <span style={{ fontSize: 13, color: '#9ca3af' }}>
                            {formatDate(email.drafted_at)}
                          </span>
                          <span style={{ fontSize: 16, color: '#9ca3af' }}>{expanded ? '▲' : '▼'}</span>
                        </div>
                      </div>

                      {expanded && (
                        <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
                          <div style={emailBodyStyle}>
                            <pre style={{ margin: 0, fontFamily: 'inherit', fontSize: 13, whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>
                              {email.body}
                            </pre>
                          </div>

                          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                            {email.status === 'draft' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleSendEmail(email.id)}
                                  disabled={sendingEmail === email.id || regeneratingEmail === email.id}
                                  style={{ ...primaryBtnStyle, opacity: (sendingEmail === email.id || regeneratingEmail === email.id) ? 0.6 : 1 }}
                                >
                                  {sendingEmail === email.id ? 'Envoi en cours…' : 'Envoyer au président'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRegenerateEmail(email)}
                                  disabled={regeneratingEmail === email.id || sendingEmail === email.id}
                                  style={{ ...outlineBtnStyle, opacity: (regeneratingEmail === email.id || sendingEmail === email.id) ? 0.6 : 1 }}
                                >
                                  {regeneratingEmail === email.id ? 'Génération…' : '↺ Régénérer'}
                                </button>
                                {sendMsg && sendingEmail === null && (
                                  <span style={{ fontSize: 13, color: sendMsg.startsWith('Erreur') ? '#dc2626' : '#16a34a' }}>
                                    {sendMsg}
                                  </span>
                                )}
                              </>
                            )}

                            {email.status !== 'draft' && (
                              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: 13, color: '#374151', fontWeight: 600 }}>Statut :</span>
                                {['sent', 'replied', 'no_response'].map(s => (
                                  <button
                                    key={s}
                                    type="button"
                                    onClick={() => handleUpdateStatus(email.id, s)}
                                    style={{
                                      ...outlineBtnStyle,
                                      fontSize: 12,
                                      padding: '6px 12px',
                                      ...(email.status === s ? STATUS_STYLE[s] : {}),
                                      borderColor: email.status === s ? 'transparent' : '#e2e8f0',
                                    }}
                                  >
                                    {STATUS_LABEL[s]}
                                  </button>
                                ))}
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => handleDeleteEmail(email.id)}
                              style={{ ...dangerBtnStyle, marginLeft: 'auto' }}
                            >
                              Supprimer
                            </button>
                          </div>

                          {email.sent_at && (
                            <div style={{ fontSize: 12, color: '#6b7280' }}>
                              Envoyé le {formatDate(email.sent_at)}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  )
}

function ScanProgressBar({ elapsed, estimated, complete, label }) {
  const pct = complete ? 100 : Math.min((elapsed / estimated) * 85, 85)
  const remainingSec = complete ? 0 : Math.max(Math.ceil((estimated - elapsed) / 1000), 0)
  const remainingMin = Math.floor(remainingSec / 60)
  const remainingSecPart = remainingSec % 60

  const timeLabel = complete
    ? 'Scan terminé !'
    : remainingMin > 0
      ? `~${remainingMin} min ${remainingSecPart < 10 ? '0' : ''}${remainingSecPart} s restantes`
      : `~${remainingSec} s restantes`

  return (
    <div style={{
      borderRadius: 14,
      padding: '14px 18px',
      background: complete ? '#f0fdf4' : '#eef2ff',
      border: `1px solid ${complete ? '#bbf7d0' : '#c7d2fe'}`,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 12, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: complete ? '#166534' : '#312e81' }}>
          {complete ? '✓ Scan terminé !' : label || 'Scan en cours…'}
        </span>
        <span style={{ fontSize: 12, color: complete ? '#16a34a' : '#4f46e5', fontWeight: 600 }}>
          {timeLabel}
        </span>
      </div>
      <div style={{ background: complete ? '#dcfce7' : '#e0e7ff', borderRadius: 999, height: 10, overflow: 'hidden' }}>
        <div style={{
          width: `${pct}%`,
          height: '100%',
          borderRadius: 999,
          background: complete
            ? 'linear-gradient(90deg, #16a34a, #22c55e)'
            : 'linear-gradient(90deg, #312e81, #6366f1)',
          transition: complete ? 'width 0.4s ease' : 'width 0.1s linear',
        }} />
      </div>
      {!complete && (
        <div style={{ marginTop: 6, fontSize: 11, color: '#6366f1' }}>
          L'agent récupère la page et interroge l'IA — cela prend généralement 30 à 70 secondes.
        </div>
      )}
    </div>
  )
}

function ScanDiagnostic({ diag, onDismiss }) {
  const hasResults = (diag.new_count ?? 0) > 0 || (diag.ai_found ?? 0) > 0
  const hasIssue = diag.error || diag.warning || (diag.chars_fetched < 300 && !diag.error)

  const tone = hasResults
    ? { bg: '#f0fdf4', border: '#bbf7d0', text: '#166534', icon: '✓' }
    : diag.error
      ? { bg: '#fef2f2', border: '#fecaca', text: '#991b1b', icon: '✗' }
      : diag.warning
        ? { bg: '#fefce8', border: '#fde68a', text: '#78350f', icon: '⚠' }
        : { bg: '#f0fdf4', border: '#bbf7d0', text: '#166534', icon: '✓' }

  return (
    <div style={{ marginBottom: 16, borderRadius: 14, border: `1px solid ${tone.border}`, background: tone.bg, padding: '14px 16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 13, color: tone.text, marginBottom: 6 }}>
            {tone.icon} Résultat du scan — {diag.label}
          </div>
          <div style={{ display: 'flex', gap: 16, fontSize: 12, color: '#374151', flexWrap: 'wrap', marginBottom: hasIssue ? 8 : 0 }}>
            <span><strong>{diag.ai_found ?? 0}</strong> opportunités détectées par l'IA</span>
            <span><strong style={{ color: diag.new_count > 0 ? '#16a34a' : '#374151' }}>{diag.new_count ?? 0}</strong> nouvelles enregistrées</span>
          </div>
          {diag.warning && (
            <p style={{ margin: '4px 0 0', fontSize: 12, color: hasResults ? '#6b7280' : '#78350f' }}>{diag.warning}</p>
          )}
          {diag.error && (
            <p style={{ margin: '4px 0 0', fontSize: 12, color: hasResults ? '#6b7280' : '#991b1b' }}>
              {hasResults ? `ℹ ${diag.error}` : diag.error}
            </p>
          )}
          {!diag.error && !diag.warning && diag.ai_found === 0 && (
            <p style={{ margin: '4px 0 0', fontSize: 12, color: '#6b7280' }}>
              L'IA n'a trouvé aucune opportunité dans le contenu extrait.
              Utilisez "Aperçu" pour vérifier que la page contient bien du texte lisible.
            </p>
          )}
        </div>
        <button type="button" onClick={onDismiss} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, color: '#9ca3af', flexShrink: 0 }}>✕</button>
      </div>
    </div>
  )
}

function StatCard({ label, value, tone }) {
  return (
    <div style={{ ...panelStyle, padding: 20 }}>
      <div style={{ fontSize: 13, color: '#64748b', marginBottom: 10 }}>{label}</div>
      <div style={{ fontSize: 34, fontWeight: 800, color: tone }}>{value}</div>
    </div>
  )
}

function chipStyle(bg, color) {
  return {
    display: 'inline-flex',
    padding: '3px 10px',
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 600,
    background: bg,
    color,
  }
}

// ─── Styles ────────────────────────────────────────────────────────────────

const pageStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 24,
}

const heroStyle = {
  background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #4f46e5 100%)',
  borderRadius: 24,
  padding: '36px 32px',
  color: '#fff',
  boxShadow: '0 16px 38px rgba(79,70,229,0.24)',
}

const heroBadgeStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '5px 12px',
  borderRadius: 999,
  background: 'rgba(255,255,255,0.18)',
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: 0.6,
  textTransform: 'uppercase',
}

const heroTitleStyle = {
  fontSize: 34,
  fontWeight: 900,
  margin: '16px 0 10px',
}

const heroTextStyle = {
  maxWidth: 760,
  lineHeight: 1.7,
  color: 'rgba(255,255,255,0.86)',
  fontSize: 15,
}

const statsGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
  gap: 16,
}

const panelStyle = {
  background: '#fff',
  borderRadius: 22,
  padding: 22,
  border: '1px solid #e2e8f0',
  boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
}

const panelHeaderStyle = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'flex-start',
  gap: 16,
  marginBottom: 18,
  flexWrap: 'wrap',
}

const panelTitleStyle = {
  fontSize: 22,
  fontWeight: 800,
  color: '#1e1b4b',
  margin: '6px 0 4px',
}

const panelSubStyle = {
  fontSize: 14,
  color: '#64748b',
  lineHeight: 1.5,
}

const tagStyle = {
  display: 'inline-flex',
  padding: '4px 10px',
  borderRadius: 999,
  background: '#ede9fe',
  color: '#4f46e5',
  fontSize: 11,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: 0.7,
}

const tabBarStyle = {
  display: 'flex',
  gap: 8,
  flexWrap: 'wrap',
}

const tabBtnStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '10px 18px',
  borderRadius: 12,
  border: '1px solid #e2e8f0',
  fontSize: 14,
  fontWeight: 600,
  cursor: 'pointer',
  transition: 'all 0.15s',
}

const primaryBtnStyle = {
  border: 'none',
  borderRadius: 12,
  padding: '10px 18px',
  background: 'linear-gradient(135deg, #312e81, #4f46e5)',
  color: '#fff',
  fontWeight: 700,
  fontSize: 14,
  cursor: 'pointer',
}

const outlineBtnStyle = {
  border: '1px solid #c7d2fe',
  borderRadius: 12,
  padding: '10px 16px',
  background: '#f5f3ff',
  color: '#4f46e5',
  fontWeight: 600,
  fontSize: 14,
  cursor: 'pointer',
}

const dangerBtnStyle = {
  border: '1px solid #fecaca',
  borderRadius: 12,
  padding: '10px 14px',
  background: '#fff5f5',
  color: '#b91c1c',
  fontWeight: 600,
  fontSize: 13,
  cursor: 'pointer',
}

const labelStyle = {
  fontSize: 13,
  fontWeight: 600,
  color: '#374151',
}

const inputStyle = {
  padding: '10px 14px',
  borderRadius: 10,
  border: '1px solid #d1d5db',
  fontSize: 14,
  outline: 'none',
  width: '100%',
  boxSizing: 'border-box',
}

const errorTextStyle = {
  color: '#b91c1c',
  fontSize: 13,
  marginTop: 8,
}

const emptyStyle = {
  borderRadius: 16,
  padding: '18px 16px',
  background: '#f8fafc',
  border: '1px dashed #c7d2fe',
  color: '#6366f1',
  fontSize: 14,
}

const websiteRowStyle = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 12,
  padding: '14px 16px',
  borderRadius: 14,
  border: '1px solid #e2e8f0',
  background: '#f8fafc',
  flexWrap: 'wrap',
}

const oppGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
  gap: 16,
}

const oppCardStyle = {
  borderRadius: 18,
  border: '1px solid #ddd6fe',
  background: '#faf9ff',
  padding: 16,
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
}

const newBadgeStyle = {
  display: 'inline-flex',
  marginLeft: 8,
  padding: '2px 8px',
  borderRadius: 999,
  fontSize: 11,
  fontWeight: 700,
  background: '#fef08a',
  color: '#713f12',
  verticalAlign: 'middle',
}

const emailCardStyle = {
  borderRadius: 16,
  border: '1px solid #e2e8f0',
  background: '#f8fafc',
  padding: '16px 18px',
}

const emailBodyStyle = {
  borderRadius: 12,
  padding: '14px 16px',
  background: '#fff',
  border: '1px solid #e9d5ff',
  maxHeight: 320,
  overflowY: 'auto',
}

const statusBadgeStyle = {
  display: 'inline-flex',
  padding: '4px 10px',
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 700,
}
