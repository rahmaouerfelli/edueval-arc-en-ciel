export function buildEvaluationStudentRoster(classKey, baseStudents = [], assignedByClass = {}) {
  if (!classKey) {
    return sortStudentsByName(baseStudents)
  }

  const promotedOutIds = new Set(
    Object.values(assignedByClass || {})
      .flat()
      .filter(student =>
        student?.transferType === 'promotion' &&
        student?.sourceClass === classKey &&
        student?.id
      )
      .map(student => student.id)
  )

  const rosterById = new Map()

  ;(Array.isArray(baseStudents) ? baseStudents : [])
    .filter(student => student?.id && !promotedOutIds.has(student.id))
    .forEach(student => {
      rosterById.set(student.id, {
        ...student,
        class_key: classKey,
      })
    })

  ;((assignedByClass && assignedByClass[classKey]) || [])
    .filter(student =>
      (student?.transferType === 'promotion' || student?.transferType === 'candidature') &&
      student?.id
    )
    .forEach(student => {
      const existing = rosterById.get(student.id) || {}
      rosterById.set(student.id, {
        ...existing,
        ...student,
        class_key: classKey,
      })
    })

  return sortStudentsByName(Array.from(rosterById.values()))
}

function sortStudentsByName(students = []) {
  return [...(Array.isArray(students) ? students : [])].sort((a, b) =>
    (a?.name || '').localeCompare(b?.name || '', 'fr', { sensitivity: 'base' })
  )
}
