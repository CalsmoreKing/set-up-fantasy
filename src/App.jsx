import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import AuthPage      from './pages/AuthPage'
import ResetPage     from './pages/ResetPage'
import MainPage      from './pages/MainPage'
import StandingsPage from './pages/StandingsPage'
import AdminPage     from './pages/AdminPage'
import RulesPage     from './pages/RulesPage'
import ProfilePage   from './pages/ProfilePage'
import SeasonLandingPage from './pages/SeasonLandingPage'
import Season2027Page from './pages/Season2027Page'
import Vote2027Page from './pages/Vote2027Page'
import Layout        from './components/Layout'

function RequireAuth({ children }) {
  const { user, loading } = useAuth()
  if (loading) return (
    <div style={{display:'flex',alignItems:'center',justifyContent:'center',
      minHeight:'100dvh',fontFamily:'Orbitron,sans-serif',color:'#E10600',
      fontSize:12,letterSpacing:3,background:'#0A0A0A'}}>
      SET-UP FANTASY
    </div>
  )
  if (!user) return <Navigate to="/login" replace />
  return children
}

function RequireAdmin({ children }) {
  const { isAdmin, loading } = useAuth()
  if (loading) return <div className="season-2027-loading">SET-UP FANTASY</div>
  return isAdmin ? children : <Navigate to="/" replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/vote-2027" element={<Vote2027Page />} />
      <Route path="/login" element={<AuthPage />} />
      <Route path="/reset-password" element={<ResetPage />} />
      <Route path="/" element={<RequireAuth><SeasonLandingPage /></RequireAuth>} />
      <Route path="/2027" element={<RequireAuth><RequireAdmin><Season2027Page /></RequireAdmin></RequireAuth>} />
      <Route path="/archive" element={<RequireAuth><Layout /></RequireAuth>}>
        <Route index element={<MainPage />} />
        <Route path="table" element={<StandingsPage />} />
        <Route path="rules" element={<RulesPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="admin" element={<AdminPage />} />
      </Route>
      <Route path="/table" element={<Navigate to="/archive/table" replace />} />
      <Route path="/rules" element={<Navigate to="/archive/rules" replace />} />
      <Route path="/profile" element={<Navigate to="/archive/profile" replace />} />
      <Route path="/admin" element={<Navigate to="/archive/admin" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
