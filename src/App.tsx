import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { DatabaseProvider, useDatabase } from './lib/store'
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
import Login from './pages/Login'
import { FolderOpen } from 'lucide-react'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, isDevelopment } = useAuth()
  const { loading: dbLoading } = useDatabase()

  if (loading || dbLoading) {
    return (
      <div className="min-h-screen bg-paper flex flex-col items-center justify-center gap-4">
        <div className="w-10 h-10 rounded-xl bg-navyDeep flex items-center justify-center">
          <FolderOpen size={18} className="text-paper" />
        </div>
        <div className="text-[12px] uppercase tracking-micro text-muted font-semibold">Opening records…</div>
      </div>
    )
  }

  if (!user && !isDevelopment) return <Navigate to="/login" />
  return <>{children}</>
}

function App() {
  return (
    <AuthProvider>
      <DatabaseProvider>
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
            </Route>
          </Routes>
        </Router>
      </DatabaseProvider>
    </AuthProvider>
  )
}

export default App
