import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { DatabaseProvider, useDatabase } from './lib/store'
import { usePermissions } from './lib/permissions'
import { ToastProvider } from './lib/toast'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import PersonnelArchive from './pages/PersonnelArchive'
import Dossier from './pages/Dossier'
import Pars from './pages/Pars'
import ParDetail from './pages/ParDetail'
import ParNew from './pages/ParNew'
import Cadets from './pages/Cadets'
import Subdivisions from './pages/Subdivisions'
import Discipline from './pages/Discipline'
import Career from './pages/Career'
import Audit from './pages/Audit'
import Settings from './pages/Settings'
import Permissions from './pages/Permissions'
import ModulePlaceholder from './pages/ModulePlaceholder'
import Applications from './pages/Applications'
import ApplicationDossier from './pages/ApplicationDossier'
import Trainees from './pages/Trainees'
import Blacklist from './pages/Blacklist'
import FtoReports from './pages/FtoReports'
import FtoChecklists from './pages/FtoChecklists'
import ResignedPersonnel from './pages/ResignedPersonnel'
import Login from './pages/Login'
import { FolderOpen, ShieldAlert } from 'lucide-react'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, isDevelopment } = useAuth()
  const { loading: dbLoading } = useDatabase()

  if (loading || dbLoading) {
    return (
      <div className="min-h-screen bg-paper flex flex-col items-center justify-center gap-4">
        <div className="w-10 h-10 rounded-xl bg-navyDeep flex items-center justify-center">
          <FolderOpen size={18} className="text-cream" />
        </div>
        <div className="text-[12px] uppercase tracking-micro text-muted font-semibold">Opening records…</div>
      </div>
    )
  }

  if (!user && !isDevelopment) return <Navigate to="/login" />
  return <>{children}</>
}

/** Client-side gate for new modules · RLS remains the real enforcement. */
function RequirePerm({ perm, children }: { perm: string; children: React.ReactNode }) {
  const { can, loading } = usePermissions()
  if (loading) return null
  if (!can(perm)) {
    return (
      <div className="max-w-xl mx-auto py-20 text-center">
        <div className="w-12 h-12 rounded-full bg-brickSoft text-brick flex items-center justify-center mx-auto mb-4">
          <ShieldAlert size={20} />
        </div>
        <div className="font-serif text-[20px] font-semibold text-ink mb-2">Restricted section</div>
        <p className="text-[13px] text-muted">
          Your account does not hold the <code className="font-mono text-[11.5px] bg-ivory px-1.5 py-0.5 rounded">{perm}</code> permission.
          Contact an administrator if you believe this is an error.
        </p>
      </div>
    )
  }
  return <>{children}</>
}

function App() {
  return (
    <AuthProvider>
      <DatabaseProvider>
        <ToastProvider>
        <Router>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              path="/*"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Dashboard />} />
              <Route path="personnel" element={<PersonnelArchive />} />
              <Route path="personnel/:id" element={<Dossier />} />
              <Route path="pars" element={<Pars />} />
              <Route path="pars/new" element={<ParNew />} />
              <Route path="pars/:id" element={<ParDetail />} />
              <Route path="cadets" element={<Cadets />} />
              <Route path="subdivisions" element={<Subdivisions />} />
              <Route path="discipline" element={<Discipline />} />
              <Route path="career" element={<Career />} />
              <Route path="audit" element={<Audit />} />
              <Route path="settings" element={<Settings />} />

              {/* Administration */}
              <Route path="permissions" element={<RequirePerm perm="permissions.manage"><Permissions /></RequirePerm>} />

              {/* Recruitment */}
              <Route path="applications" element={<RequirePerm perm="applications.view"><Applications /></RequirePerm>} />
              <Route path="applications/:id" element={<RequirePerm perm="applications.view"><ApplicationDossier /></RequirePerm>} />
              <Route path="trainees" element={<RequirePerm perm="trainees.view"><Trainees /></RequirePerm>} />
              <Route path="blacklist" element={<RequirePerm perm="blacklist.view"><Blacklist /></RequirePerm>} />

              {/* Training */}
              <Route path="fto-reports" element={<RequirePerm perm="fto.reports.view"><FtoReports /></RequirePerm>} />
              <Route path="fto-checklists" element={<RequirePerm perm="fto.checklists.view"><FtoChecklists /></RequirePerm>} />
              <Route path="practice-tests" element={<RequirePerm perm="practice_tests.view"><ModulePlaceholder eyebrow="Training" title="Cadet Practice Tests" description="Practice examinations for cadets · multiple choice, scoring, and attempt history." planned={['Practice examinations by training category', 'Multiple-choice questions with explanations', 'Score tracking and previous attempts', 'Cadet progress over time']} /></RequirePerm>} />

              {/* Department */}
              <Route path="sops" element={<RequirePerm perm="sops.view"><ModulePlaceholder eyebrow="Department" title="Trooper SOPs" description="Standard operating procedure documentation for SASP troopers." planned={['SOP categories and document titles', 'Uploaded documents with descriptions', 'Last-updated dates and version history', 'Content management for authorized administrators']} /></RequirePerm>} />
              <Route path="resources" element={<RequirePerm perm="resources.view"><ModulePlaceholder eyebrow="Department" title="Resource Guide" description="Internal links, tools, references, and department contacts." planned={['Useful links and internal tools', 'Department references and training resources', 'External documentation', 'Important contact information', 'Admin-managed organization']} /></RequirePerm>} />

              {/* Archives */}
              <Route path="resigned" element={<RequirePerm perm="resigned.view"><ResignedPersonnel /></RequirePerm>} />
            </Route>
          </Routes>
        </Router>
        </ToastProvider>
      </DatabaseProvider>
    </AuthProvider>
  )
}

export default App
