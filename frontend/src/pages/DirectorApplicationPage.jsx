import { useMemo, useState } from 'react'
import { useApp } from '../context/AppContext'
import {
  DIRECTOR_CLASS_FLOW,
  DIRECTOR_CRITERIA,
  getClassLabel,
} from '../constants/director'

const INITIAL_SCORES = DIRECTOR_CRITERIA.reduce((acc, criterion) => {
  acc[criterion.id] = ''
  return acc
}, {})

function getApplicationNonCompliantCriteria(application) {
  if (Array.isArray(application.nonCompliantCriteria) && application.nonCompliantCriteria.length > 0) {
    return application.nonCompliantCriteria
  }

  const criteriaScores = application.criteriaScores || {}

  return DIRECTOR_CRITERIA
    .filter(criterion => criteriaScores[criterion.id] === 'no' || criteriaScores[criterion.id] === false)
    .map(criterion => criterion.title)
}

export default function DirectorApplicationPage() {
  const { directorWorkspace, registerDirectorApplication } = useApp()

  const [candidateName, setCandidateName] = useState('')
  const [scores, setScores] = useState(INITIAL_SCORES)
  const [assignedClass, setAssignedClass] = useState('')
  const [flashMessage, setFlashMessage] = useState('')

  const allCriteriaScored = DIRECTOR_CRITERIA.every(criterion => scores[criterion.id] !== '')
  const isFormComplete = candidateName.trim() && allCriteriaScored

  const nonCompliantCriteria = useMemo(
    () => DIRECTOR_CRITERIA
      .filter(criterion => scores[criterion.id] === 'no')
      .map(criterion => criterion.title),
    [scores]
  )

  const isAdmitted = isFormComplete && nonCompliantCriteria.length === 0
  const canSubmit = isFormComplete && (!isAdmitted || assignedClass)

  const handleScoreChange = (criterionId, value) => {
    setScores(prev => ({ ...prev, [criterionId]: value }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!canSubmit) return

    try {
      await registerDirectorApplication({
        candidateName: candidateName.trim(),
        admitted: isAdmitted,
        assignedClass: isAdmitted ? assignedClass : '',
        criteriaScores: DIRECTOR_CRITERIA.reduce((acc, criterion) => {
          acc[criterion.id] = scores[criterion.id]
          return acc
        }, {}),
        nonCompliantCriteria,
      })

      setCandidateName('')
      setScores(INITIAL_SCORES)
      setAssignedClass('')
      setFlashMessage(
        isAdmitted
          ? `Candidature conforme enregistrée et placée dans ${getClassLabel(assignedClass)}.`
          : `Candidature non conforme. Critères non conformes : ${nonCompliantCriteria.join(', ')}.`
      )
    } catch (submitError) {
      setFlashMessage(
        submitError.response?.data?.detail ||
        "Impossible d'enregistrer cette candidature dans la liste des élèves."
      )
    }
  }

  const applications = directorWorkspace.applications || []
  const compliantApplicationsCount = applications.filter(application => application.admitted).length
  const nonCompliantApplicationsCount = applications.length - compliantApplicationsCount

  return (
    <div style={pageStyle}>
      <section style={heroStyle}>
        <span style={heroBadgeStyle}>Direction</span>
        <h1 style={heroTitleStyle}>Évaluation des candidatures</h1>
        <p style={heroTextStyle}>
          Chaque critère est validé par Oui ou Non. Le candidat est conforme uniquement
          si tous les critères sont sur Oui, puis la classe d'affectation peut être choisie.
        </p>
      </section>

      <section style={statsGridStyle}>
        <div style={summaryCardStyle}>
          <div style={summaryLabelStyle}>Candidatures</div>
          <div style={{ ...summaryValueStyle, color: '#6d28d9' }}>{applications.length}</div>
        </div>
        <div style={summaryCardStyle}>
          <div style={summaryLabelStyle}>Candidats conformes</div>
          <div style={{ ...summaryValueStyle, color: '#15803d' }}>{compliantApplicationsCount}</div>
        </div>
        <div style={summaryCardStyle}>
          <div style={summaryLabelStyle}>Candidats non conformes</div>
          <div style={{ ...summaryValueStyle, color: '#dc2626' }}>{nonCompliantApplicationsCount}</div>
        </div>
      </section>

      <div style={contentGridStyle}>
        <section style={panelStyle}>
          <div style={sectionTagStyle}>Nouveau dossier</div>
          <h2 style={panelTitleStyle}>Candidature à évaluer</h2>
          <p style={panelSubStyle}>
            Toute réponse "Non" rend automatiquement la candidature non conforme.
          </p>

          {flashMessage && (
            <div style={flashStyle}>
              {flashMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <label style={fieldStyle}>
              <span style={labelStyle}>Nom du candidat</span>
              <input
                value={candidateName}
                onChange={event => setCandidateName(event.target.value)}
                placeholder="Ex: Mohamed Ben Salah"
                style={inputStyle}
              />
            </label>

            <div style={{ display: 'grid', gap: 14 }}>
              {DIRECTOR_CRITERIA.map((criterion, index) => (
                <div key={criterion.id} style={criterionCardStyle}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={criterionNumberStyle}>Critère {index + 1}</div>
                    <div style={criterionTitleStyle}>{criterion.title}</div>
                    <div style={criterionHintStyle}>{criterion.hint}</div>
                  </div>

                  <div style={scoreRowStyle}>
                    {[
                      { value: 'yes', label: 'Oui', activeBg: '#15803d', activeShadow: '0 10px 24px rgba(21,128,61,0.18)' },
                      { value: 'no', label: 'Non', activeBg: '#dc2626', activeShadow: '0 10px 24px rgba(220,38,38,0.18)' },
                    ].map(option => {
                      const active = scores[criterion.id] === option.value
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => handleScoreChange(criterion.id, option.value)}
                          style={{
                            ...scoreButtonStyle,
                            background: active ? option.activeBg : '#fff',
                            color: active ? '#fff' : '#3f3f46',
                            borderColor: active ? option.activeBg : '#d4d4d8',
                            boxShadow: active ? option.activeShadow : 'none',
                          }}
                        >
                          {option.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div
              style={{
                ...decisionBoxStyle,
                background: allCriteriaScored
                  ? (isAdmitted ? '#ecfdf3' : '#fef2f2')
                  : '#f5f3ff',
                borderColor: allCriteriaScored
                  ? (isAdmitted ? '#86efac' : '#fecaca')
                  : '#ddd6fe',
              }}
            >
              <div style={decisionLabelStyle}>Decision automatique</div>
              {!allCriteriaScored ? (
                <div style={decisionTextStyle}>
                  Sélectionnez Oui ou Non pour chaque critère afin d'afficher la décision.
                </div>
              ) : isAdmitted ? (
                <div style={{ ...decisionTextStyle, color: '#166534' }}>
                  Candidat conforme. Tous les critères sont validés.
                </div>
              ) : (
                <div style={{ ...decisionTextStyle, color: '#b91c1c' }}>
                  Candidat non conforme. Critères non conformes : {nonCompliantCriteria.join(', ')}.
                </div>
              )}
            </div>

            {isAdmitted && (
              <label style={fieldStyle}>
                <span style={labelStyle}>Classe d'affectation</span>
                <select
                  value={assignedClass}
                  onChange={event => setAssignedClass(event.target.value)}
                  style={inputStyle}
                >
                  <option value="">Choisir un niveau</option>
                  {DIRECTOR_CLASS_FLOW.map(classKey => (
                    <option key={classKey} value={classKey}>
                      {getClassLabel(classKey)}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              style={{
                ...submitButtonStyle,
                opacity: canSubmit ? 1 : 0.55,
              }}
            >
              Enregistrer la candidature
            </button>
          </form>
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={panelStyle}>
            <div style={sectionTagStyle}>Historique</div>
            <h2 style={panelTitleStyle}>Dernières candidatures</h2>

            {applications.length === 0 ? (
              <div style={emptyStateStyle}>
                Aucune candidature enregistrée pour le moment.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 12 }}>
                {applications.map(application => {
                  const applicationNonCompliantCriteria = getApplicationNonCompliantCriteria(application)

                  return (
                    <div key={application.id} style={historyItemStyle}>
                      <div style={historyHeaderStyle}>
                        <div>
                          <div style={historyNameStyle}>{application.candidateName}</div>
                          <div style={historyMetaStyle}>
                            {application.admitted
                              ? 'Tous les critères sont conformes.'
                              : 'Vérification terminée.'}
                          </div>
                        </div>
                        <span style={{
                          ...historyBadgeStyle,
                          background: application.admitted ? '#dcfce7' : '#fee2e2',
                          color: application.admitted ? '#166534' : '#b91c1c',
                        }}>
                          {application.admitted ? 'Conforme' : 'Non conforme'}
                        </span>
                      </div>

                      <div style={historyMetaStyle}>
                        {application.admitted && application.assignedClass
                          ? `Placé dans ${getClassLabel(application.assignedClass)}`
                          : `Critères non conformes : ${applicationNonCompliantCriteria.join(', ') || 'Non renseignés'}`}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

const pageStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 24,
}

const heroStyle = {
  background: 'linear-gradient(135deg, #3b0764 0%, #6d28d9 55%, #9333ea 100%)',
  borderRadius: 24,
  padding: '36px 32px',
  color: '#fff',
  boxShadow: '0 16px 38px rgba(109,40,217,0.24)',
}

const heroBadgeStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '5px 12px',
  borderRadius: 999,
  background: 'rgba(255,255,255,0.16)',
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
  color: 'rgba(255,255,255,0.88)',
  fontSize: 15,
}

const contentGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
  gap: 18,
  alignItems: 'start',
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
  border: '1px solid #e9ddff',
  boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
}

const summaryCardStyle = {
  background: '#fff',
  borderRadius: 20,
  padding: 20,
  border: '1px solid #e9ddff',
  boxShadow: '0 10px 30px rgba(15,23,42,0.06)',
}

const summaryLabelStyle = {
  fontSize: 13,
  color: '#6b7280',
  marginBottom: 10,
}

const summaryValueStyle = {
  fontSize: 32,
  fontWeight: 800,
}

const sectionTagStyle = {
  display: 'inline-flex',
  padding: '4px 10px',
  borderRadius: 999,
  background: '#f3e8ff',
  color: '#7c3aed',
  fontSize: 11,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: 0.7,
}

const panelTitleStyle = {
  fontSize: 24,
  fontWeight: 800,
  color: '#2e1065',
  margin: '10px 0 6px',
}

const panelSubStyle = {
  fontSize: 14,
  color: '#6b7280',
  lineHeight: 1.6,
  marginBottom: 18,
}

const flashStyle = {
  marginBottom: 16,
  padding: '12px 14px',
  borderRadius: 14,
  background: '#f5f3ff',
  border: '1px solid #ddd6fe',
  color: '#6d28d9',
  fontSize: 14,
  lineHeight: 1.6,
}

const fieldStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
}

const labelStyle = {
  fontSize: 13,
  fontWeight: 700,
  color: '#3f3f46',
}

const inputStyle = {
  width: '100%',
  borderRadius: 14,
  border: '1px solid #d4d4d8',
  padding: '12px 14px',
  fontSize: 14,
  outline: 'none',
  background: '#fff',
}

const criterionCardStyle = {
  borderRadius: 18,
  border: '1px solid #ede9fe',
  background: '#fcfbff',
  padding: 16,
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
}

const criterionNumberStyle = {
  fontSize: 11,
  fontWeight: 700,
  color: '#7c3aed',
  textTransform: 'uppercase',
  letterSpacing: 0.8,
}

const criterionTitleStyle = {
  fontSize: 17,
  fontWeight: 700,
  color: '#2e1065',
}

const criterionHintStyle = {
  fontSize: 13,
  color: '#6b7280',
  lineHeight: 1.6,
}

const scoreRowStyle = {
  display: 'flex',
  gap: 10,
  flexWrap: 'wrap',
}

const scoreButtonStyle = {
  minWidth: 88,
  height: 46,
  borderRadius: 14,
  border: '1px solid #d4d4d8',
  fontWeight: 800,
  fontSize: 15,
}

const decisionBoxStyle = {
  borderRadius: 16,
  border: '1px solid #ddd6fe',
  padding: '14px 16px',
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
}

const decisionLabelStyle = {
  fontSize: 12,
  fontWeight: 800,
  textTransform: 'uppercase',
  letterSpacing: 0.7,
  color: '#4c1d95',
}

const decisionTextStyle = {
  fontSize: 14,
  lineHeight: 1.6,
  color: '#4b5563',
}

const submitButtonStyle = {
  border: 'none',
  borderRadius: 16,
  padding: '14px 18px',
  background: 'linear-gradient(135deg, #7c3aed, #9333ea)',
  color: '#fff',
  fontSize: 15,
  fontWeight: 700,
  boxShadow: '0 12px 26px rgba(124,58,237,0.25)',
}

const emptyStateStyle = {
  borderRadius: 16,
  padding: '18px 16px',
  background: '#faf5ff',
  border: '1px dashed #ddd6fe',
  color: '#6b7280',
}

const historyItemStyle = {
  borderRadius: 16,
  padding: 16,
  background: '#fafafa',
  border: '1px solid #ececf1',
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
}

const historyHeaderStyle = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'flex-start',
  gap: 12,
  flexWrap: 'wrap',
}

const historyNameStyle = {
  fontSize: 16,
  fontWeight: 700,
  color: '#1f2937',
}

const historyMetaStyle = {
  fontSize: 13,
  color: '#6b7280',
  lineHeight: 1.6,
}

const historyBadgeStyle = {
  padding: '6px 10px',
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 700,
}
