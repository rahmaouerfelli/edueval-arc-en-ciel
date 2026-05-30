import axios from 'axios'

const client = axios.create({
  baseURL: 'http://localhost:8000',  // direct, pas de proxy
  timeout: 60000,
  headers: { 'Content-Type': 'application/json' },
})

// Intercepteur pour déboguer les erreurs
client.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error('[API Error]', error.config?.url, error.response?.status, error.message)
    return Promise.reject(error)
  }
)

export const studentsApi = {
  getClasses: () => client.get('/students/classes'),
  getStudentsByClass: (classKey) => client.get(`/students/class/${classKey}`),
  getStudent: (id) => client.get(`/students/${id}`),
  createAdmittedCandidate: (data) => client.post('/students/admitted-candidate', data),
}

export const evalApi = {
  getCriteria: (classKey) => client.get(`/eval/criteria/${classKey}`),
  evaluateIndividual: (data) => client.post('/eval/individual', data, { timeout: 120000 }),
  evaluateClass: (data) => client.post('/eval/class', data, { timeout: 180000 }),
  getStudentHistory: (studentId, limit = 20) =>
    client.get(`/eval/history/student/${studentId}`, { params: { limit } }),
  getClassHistory: (classKey, limit = 20) =>
    client.get(`/eval/history/class/${classKey}`, { params: { limit } }),
}

export const chatApi = {
  send: (message, context = '') => client.post('/chat/', { message, context }),
}

export default client

export const enseignantesApi = {
  getAll: () => client.get('/enseignantes/'),
  getById: (id) => client.get(`/enseignantes/${id}`),
}

export const fundraisingApi = {
  getWebsites: () => client.get('/fundraising/websites'),
  addWebsite: (data) => client.post('/fundraising/websites', data),
  deleteWebsite: (id) => client.delete(`/fundraising/websites/${id}`),
  scanWebsite: (id) => client.post(`/fundraising/websites/${id}/scan`, {}, { timeout: 120000 }),
  previewWebsite: (id) => client.get(`/fundraising/websites/${id}/preview`, { timeout: 45000 }),
  triggerFullScan: () => client.post('/fundraising/scan', {}, { timeout: 600000 }),
  getOpportunities: (limit = 100) => client.get('/fundraising/opportunities', { params: { limit } }),
  markOpportunitySeen: (id) => client.patch(`/fundraising/opportunities/${id}/seen`),
  draftEmail: (opportunityId) => client.post(`/fundraising/opportunities/${opportunityId}/draft-email`, {}, { timeout: 120000 }),
  getEmails: (limit = 100) => client.get('/fundraising/emails', { params: { limit } }),
  updateEmailStatus: (id, status) => client.patch(`/fundraising/emails/${id}/status`, { status }),
  updateEmail: (id, data) => client.patch(`/fundraising/emails/${id}`, data),
  deleteEmail: (id) => client.delete(`/fundraising/emails/${id}`),
  sendEmail: (id) => client.post(`/fundraising/emails/${id}/send`, {}, { timeout: 30000 }),
  getOrgProfile: () => client.get('/fundraising/org-profile'),
  updateOrgProfile: (data) => client.patch('/fundraising/org-profile', data),
  triggerDigest: () => client.post('/fundraising/digest/send', {}, { timeout: 30000 }),
  notifyDirectorWhatsapp: (opportunityId) =>
    client.post(`/fundraising/opportunities/${opportunityId}/whatsapp-director`, {}),
}


