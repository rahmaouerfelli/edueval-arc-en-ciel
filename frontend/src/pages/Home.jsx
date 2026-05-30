import { Link, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { studentsApi } from '../api/client'
import { useApp } from '../context/AppContext'

const MODULES = [
  {
    to: '/evaluation',
    tag: 'Individuel',
    title: 'Évaluation individuelle',
    desc: 'Évaluer un élève, analyser ses acquis et générer un retour pédagogique clair.',
    accent: '#1F4E6D',
    surface: '#E7F0F4',
    stat: 'Suivi par élève',
  },
  {
    to: '/classe',
    tag: 'Collectif',
    title: 'Mode classe',
    desc: 'Piloter une classe entière avec classement, synthèse globale et lecture d\'ensemble.',
    accent: '#2F6B5F',
    surface: '#E7F3EF',
    stat: 'Vue de classe',
  },
  {
    to: '/orientation',
    tag: 'GS Finale',
    title: 'Orientation GS',
    desc: 'Accompagner la décision d\'orientation finale avec des recommandations structurées.',
    accent: '#8A6A2F',
    surface: '#F6EEDD',
    stat: 'Aide à la décision',
  },
  {
    to: '/historique',
    tag: 'Archives',
    title: 'Historique des évaluations',
    desc: 'Retrouver les anciennes évaluations des élèves avec leur date et leurs résultats enregistrés.',
    accent: '#5B4EA1',
    surface: '#EEEAFD',
    stat: 'Mémoire pédagogique',
  },
]

const FEATURES = [
  {
    index: '01',
    title: 'Suivi précis des compétences',
    desc: 'Critères alignés sur le programme, lecture synthétique des résultats et repères utiles pour la remédiation.',
  },
  {
    index: '02',
    title: 'Gain de temps pour les enseignants',
    desc: 'Les comptes rendus sont générés automatiquement pour réduire la charge de saisie et accélérer le suivi.',
  },
  {
    index: '03',
    title: 'Analyse intelligente des performances',
    desc: 'L\'IA aide à interpréter les scores, à formuler une synthèse et à repérer les besoins prioritaires.',
  },
  {
    index: '04',
    title: 'Aide à l\'orientation en fin de cycle',
    desc: 'La plateforme structure l\'aide à la décision pour la GS finale sans alourdir le travail des éducatrices.',
  },
]

const SCALE = [
  {
    n: 1,
    label: 'Très insuffisant',
    summary: 'Le niveau attendu n\'est pas atteint et un accompagnement renforcé est nécessaire.',
    color: '#8C2F39',
  },
  {
    n: 2,
    label: 'Insuffisant',
    summary: 'Le niveau reste faible et l\'objectif n\'est atteint que rarement.',
    color: '#B85C38',
  },
  {
    n: 3,
    label: 'Moyen / Satisfaisant',
    summary: 'La base est correcte mais irrégulière et mérite encore des consolidations.',
    color: '#C59B3F',
  },
  {
    n: 4,
    label: 'Bon',
    summary: 'Les objectifs sont globalement atteints avec seulement quelques oublis ponctuels.',
    color: '#3F7B69',
  },
  {
    n: 5,
    label: 'Excellent',
    summary: 'Les objectifs sont atteints avec une très bonne autonomie et une grande régularité.',
    color: '#1F5A67',
  },
]

const INITIAL_OVERVIEW = {
  totalClasses: 0,
  totalCycles: 0,
  totalStudents: 0,
  totalStreams: 3,
  rosterByClass: {},
}

export default function Home() {
  const navigate = useNavigate()
  const { evaluationProgress } = useApp()

  const [hoveredCard, setHoveredCard] = useState(null)
  const [overview, setOverview] = useState(INITIAL_OVERVIEW)
  const [overviewLoading, setOverviewLoading] = useState(true)
  const [overviewError, setOverviewError] = useState('')

  useEffect(() => {
    let active = true

    async function loadOverview() {
      setOverviewLoading(true)
      setOverviewError('')

      try {
        const classesResponse = await studentsApi.getClasses()
        const classKeys = classesResponse.data.classes || []
        const studentResponses = await Promise.all(
          classKeys.map(classKey => studentsApi.getStudentsByClass(classKey))
        )

        if (!active) return

        const rosterByClass = {}
        const allStudents = []

        studentResponses.forEach((response, index) => {
          const classKey = classKeys[index]
          const students = response.data.students || []
          rosterByClass[classKey] = students
          allStudents.push(...students)
        })

        setOverview({
          totalClasses: classKeys.length,
          totalCycles: new Set(allStudents.map(student => student.cycle)).size,
          totalStudents: allStudents.length,
          totalStreams: 3,
          rosterByClass,
        })
      } catch (error) {
        if (!active) return
        setOverviewError("Impossible de charger la vue d'ensemble pour le moment.")
      } finally {
        if (active) setOverviewLoading(false)
      }
    }

    loadOverview()
    return () => {
      active = false
    }
  }, [])

  const trackedStudents = evaluationProgress?.studentsById || {}
  const trackedClasses = evaluationProgress?.classesByKey || {}
  const evaluatedStudentIds = new Set(Object.keys(trackedStudents))
  const classKeys = Object.keys(overview.rosterByClass || {})

  const evaluatedClasses = classKeys.filter(classKey => {
    if (trackedClasses[classKey]) return true

    const students = overview.rosterByClass[classKey] || []
    return students.length > 0 && students.every(student => evaluatedStudentIds.has(student.id))
  }).length

  const evaluatedStudents = evaluatedStudentIds.size
  const fallbackEvaluatedClasses = Object.keys(trackedClasses).length
  const remainingClasses = Math.max(overview.totalClasses - evaluatedClasses, 0)
  const remainingStudents = Math.max(overview.totalStudents - evaluatedStudents, 0)
  const hasOverviewData = !overviewLoading && !overviewError
  const completionRate = hasOverviewData && overview.totalStudents > 0
    ? Math.round((evaluatedStudents / overview.totalStudents) * 100)
    : 0

  const overviewStats = [
    {
      value: hasOverviewData ? overview.totalClasses : overviewLoading ? '...' : '--',
      label: 'Classes',
      note: 'Niveaux actuellement suivis',
    },
    {
      value: hasOverviewData ? overview.totalCycles : overviewLoading ? '...' : '--',
      label: 'Cycles',
      note: 'Petite, moyenne et grande section',
    },
    {
      value: hasOverviewData ? overview.totalStudents : overviewLoading ? '...' : '--',
      label: 'Élèves',
      note: 'Effectif total disponible',
    },
    {
      value: hasOverviewData ? overview.totalStreams : overviewLoading ? '...' : '--',
      label: 'Filières GS',
      note: 'Axes d\'orientation finale',
    },
  ]

  const progressStats = [
    {
      value: evaluatedStudents,
      label: 'Élèves évalués',
      tone: '#DDEEE9',
      accent: '#2F6B5F',
    },
    {
      value: hasOverviewData ? evaluatedClasses : fallbackEvaluatedClasses,
      label: 'Classes évaluées',
      tone: '#DCE8EF',
      accent: '#1F4E6D',
    },
    {
      value: hasOverviewData ? remainingClasses : '--',
      label: 'Classes restantes',
      tone: '#F3E7D7',
      accent: '#8A6A2F',
    },
    {
      value: hasOverviewData ? remainingStudents : '--',
      label: 'Élèves non évalués',
      tone: '#F4E1E3',
      accent: '#8C2F39',
    },
  ]

  const summaryLine = overviewError
    ? overviewError
    : hasOverviewData
      ? `${evaluatedStudents} élève${evaluatedStudents > 1 ? 's' : ''} déjà évalué${evaluatedStudents > 1 ? 's' : ''} sur ${overview.totalStudents}, soit ${completionRate}% de progression globale.`
      : 'Mise à jour de la vue d\'ensemble en cours...'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 40 }}>
      <section style={{
        background: 'linear-gradient(135deg, #0F2233 0%, #17324A 55%, #214A55 100%)',
        borderRadius: 28,
        padding: '44px 40px 34px',
        position: 'relative',
        overflow: 'hidden',
        color: '#F8FBFC',
        boxShadow: '0 18px 50px rgba(16, 34, 49, 0.18)',
      }}>
        <div style={{
          position: 'absolute',
          inset: 0,
          background: 'radial-gradient(circle at top right, rgba(255,255,255,0.10), transparent 28%), radial-gradient(circle at bottom left, rgba(111,168,161,0.18), transparent 24%)',
          pointerEvents: 'none',
        }} />

        <div style={{
          position: 'relative',
          zIndex: 1,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: 24,
          alignItems: 'start',
        }}>
          <div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              padding: '7px 14px',
              borderRadius: 999,
              background: 'rgba(255,255,255,0.10)',
              border: '1px solid rgba(255,255,255,0.10)',
              marginBottom: 20,
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: 0.4,
              color: '#BFD1D8',
            }}>
              Tableau de bord pédagogique
            </div>

            <h1 style={{
              margin: 0,
              fontSize: 42,
              lineHeight: 1.12,
              letterSpacing: -1.2,
              maxWidth: 620,
            }}>
              Vue d'ensemble
              <br />
              de la plateforme Arc en Ciel
            </h1>

            <p style={{
              margin: '18px 0 0',
              maxWidth: 620,
              color: 'rgba(248,251,252,0.76)',
              fontSize: 17,
              lineHeight: 1.7,
            }}>
              Une lecture claire de la structure des classes, des cycles suivis et de l'avancement des évaluations pour mieux piloter le travail pédagogique.
            </p>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 28 }}>
              <button
                onClick={() => navigate('/evaluation')}
                style={{
                  padding: '13px 22px',
                  borderRadius: 12,
                  border: 'none',
                  background: '#2F6B5F',
                  color: '#fff',
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 10px 28px rgba(47,107,95,0.28)',
                  transition: 'transform 0.15s, box-shadow 0.15s',
                }}
                onMouseEnter={event => {
                  event.currentTarget.style.transform = 'translateY(-2px)'
                  event.currentTarget.style.boxShadow = '0 14px 32px rgba(47,107,95,0.36)'
                }}
                onMouseLeave={event => {
                  event.currentTarget.style.transform = ''
                  event.currentTarget.style.boxShadow = '0 10px 28px rgba(47,107,95,0.28)'
                }}
              >
                Commencer une évaluation
              </button>

              <button
                onClick={() => navigate('/classe')}
                style={{
                  padding: '13px 22px',
                  borderRadius: 12,
                  border: '1px solid rgba(255,255,255,0.18)',
                  background: 'rgba(255,255,255,0.06)',
                  color: '#F8FBFC',
                  fontSize: 15,
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'background 0.15s, border-color 0.15s',
                }}
                onMouseEnter={event => {
                  event.currentTarget.style.background = 'rgba(255,255,255,0.10)'
                  event.currentTarget.style.borderColor = 'rgba(255,255,255,0.28)'
                }}
                onMouseLeave={event => {
                  event.currentTarget.style.background = 'rgba(255,255,255,0.06)'
                  event.currentTarget.style.borderColor = 'rgba(255,255,255,0.18)'
                }}
              >
                Évaluer une classe
              </button>
            </div>

            <div style={{
              marginTop: 28,
              padding: '16px 18px',
              borderRadius: 16,
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.08)',
              color: '#D8E5E9',
              fontSize: 14,
              lineHeight: 1.7,
              maxWidth: 700,
            }}>
              {summaryLine}
            </div>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(140px, 1fr))',
            gap: 14,
          }}>
            {overviewStats.map(stat => (
              <MetricTile
                key={stat.label}
                value={stat.value}
                label={stat.label}
                note={stat.note}
              />
            ))}
          </div>
        </div>

        <div style={{
          position: 'relative',
          zIndex: 1,
          marginTop: 28,
          paddingTop: 24,
          borderTop: '1px solid rgba(255,255,255,0.10)',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 14,
        }}>
          {progressStats.map(stat => (
            <ProgressTile
              key={stat.label}
              value={stat.value}
              label={stat.label}
              tone={stat.tone}
              accent={stat.accent}
            />
          ))}
        </div>
      </section>

      <section>
        <SectionHeader
          label="Modules"
          title="Que souhaitez-vous faire ?"
        />
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: 18,
        }}>
          {MODULES.map((module, index) => (
            <Link key={module.to} to={module.to} style={{ textDecoration: 'none' }}>
              <div
                onMouseEnter={() => setHoveredCard(index)}
                onMouseLeave={() => setHoveredCard(null)}
                style={{
                  background: '#FFFFFF',
                  borderRadius: 20,
                  padding: 28,
                  border: `1px solid ${module.surface}`,
                  boxShadow: hoveredCard === index
                    ? `0 16px 36px ${module.accent}18`
                    : '0 8px 24px rgba(16, 34, 49, 0.06)',
                  transform: hoveredCard === index ? 'translateY(-4px)' : 'translateY(0)',
                  transition: 'all 0.22s ease',
                  minHeight: 220,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    borderRadius: 999,
                    background: module.surface,
                    color: module.accent,
                    padding: '5px 12px',
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: 0.6,
                    textTransform: 'uppercase',
                    marginBottom: 18,
                  }}>
                    {module.tag}
                  </div>

                  <div style={{
                    display: 'inline-flex',
                    borderRadius: 999,
                    background: '#F6F8F9',
                    color: module.accent,
                    padding: '4px 10px',
                    fontSize: 11,
                    fontWeight: 700,
                    marginBottom: 14,
                  }}>
                    {module.stat}
                  </div>

                  <h2 style={{
                    fontSize: 20,
                    fontWeight: 800,
                    color: '#152836',
                    margin: '0 0 10px',
                  }}>
                    {module.title}
                  </h2>

                  <p style={{
                    margin: 0,
                    fontSize: 14,
                    color: '#62727D',
                    lineHeight: 1.75,
                  }}>
                    {module.desc}
                  </p>
                </div>

                <div style={{
                  marginTop: 22,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  color: module.accent,
                  fontSize: 13,
                  fontWeight: 700,
                }}>
                  <span>Accéder</span>
                  <span style={{
                    fontSize: 16,
                    transition: 'transform 0.15s',
                    transform: hoveredCard === index ? 'translateX(4px)' : 'translateX(0)',
                  }}>
                    →
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <SectionHeader
          label="Pourquoi cette plateforme ?"
          title="Des outils pensés pour les enseignants"
        />
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: 16,
        }}>
          {FEATURES.map(feature => (
            <div key={feature.title} style={{
              background: '#FFFFFF',
              borderRadius: 18,
              padding: 22,
              boxShadow: '0 8px 24px rgba(16, 34, 49, 0.05)',
              border: '1px solid #E4EAEE',
            }}>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 42,
                height: 42,
                borderRadius: 12,
                background: '#E7F0F4',
                color: '#1F4E6D',
                fontSize: 13,
                fontWeight: 800,
                marginBottom: 14,
              }}>
                {feature.index}
              </div>

              <h3 style={{
                margin: '0 0 8px',
                fontSize: 16,
                fontWeight: 700,
                color: '#152836',
              }}>
                {feature.title}
              </h3>

              <p style={{
                margin: 0,
                fontSize: 13,
                color: '#667682',
                lineHeight: 1.7,
              }}>
                {feature.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <SectionHeader
          label="Échelle d'évaluation"
          title="Repères synthétiques des 5 niveaux"
        />
        <div style={{
          background: '#FFFFFF',
          borderRadius: 22,
          padding: '28px 26px',
          boxShadow: '0 10px 28px rgba(16, 34, 49, 0.05)',
          border: '1px solid #E4EAEE',
        }}>
          <p style={{
            margin: '0 0 22px',
            color: '#61717C',
            fontSize: 14,
            lineHeight: 1.75,
            maxWidth: 820,
          }}>
            L'échelle ci-dessous donne une lecture rapide du niveau global observé, sans entrer dans le détail de chaque critère.
          </p>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: 14,
          }}>
            {SCALE.map(level => (
              <div key={level.n} style={{
                borderRadius: 16,
                border: '1px solid #E7ECEF',
                background: '#FBFCFD',
                padding: 18,
                minHeight: 170,
              }}>
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: level.color,
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: 14,
                  marginBottom: 14,
                }}>
                  {level.n}
                </div>

                <h3 style={{
                  margin: '0 0 8px',
                  fontSize: 15,
                  fontWeight: 800,
                  color: '#152836',
                }}>
                  {level.label}
                </h3>

                <p style={{
                  margin: 0,
                  fontSize: 13,
                  color: '#667682',
                  lineHeight: 1.7,
                }}>
                  {level.summary}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}

function SectionHeader({ label, title }) {
  return (
    <div style={{ marginBottom: 22 }}>
      <div style={{
        display: 'inline-block',
        background: '#E7F0F4',
        color: '#1F4E6D',
        borderRadius: 999,
        padding: '5px 12px',
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        marginBottom: 10,
      }}>
        {label}
      </div>
      <h2 style={{ fontSize: 24, fontWeight: 800, color: '#152836', margin: 0 }}>
        {title}
      </h2>
    </div>
  )
}

function MetricTile({ value, label, note }) {
  return (
    <div style={{
      background: 'rgba(255,255,255,0.08)',
      border: '1px solid rgba(255,255,255,0.10)',
      borderRadius: 18,
      padding: '18px 18px 16px',
      minHeight: 122,
      backdropFilter: 'blur(4px)',
    }}>
      <div style={{
        fontSize: 30,
        fontWeight: 800,
        color: '#FFFFFF',
        marginBottom: 8,
        letterSpacing: -0.8,
      }}>
        {value}
      </div>
      <div style={{
        fontSize: 14,
        fontWeight: 700,
        color: '#DDE8EC',
        marginBottom: 4,
      }}>
        {label}
      </div>
      <div style={{
        fontSize: 12,
        color: 'rgba(221,232,236,0.72)',
        lineHeight: 1.6,
      }}>
        {note}
      </div>
    </div>
  )
}

function ProgressTile({ value, label, tone, accent }) {
  return (
    <div style={{
      background: tone,
      borderRadius: 16,
      padding: '16px 18px',
      border: '1px solid rgba(255,255,255,0.08)',
    }}>
      <div style={{
        fontSize: 28,
        fontWeight: 800,
        color: accent,
        marginBottom: 6,
        letterSpacing: -0.6,
      }}>
        {value}
      </div>
      <div style={{
        fontSize: 13,
        fontWeight: 700,
        color: '#173042',
      }}>
        {label}
      </div>
    </div>
  )
}
