import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function AdminRoute() {
  const { profile, loading } = useAuth()

  if (loading) return null
  if (!profile || profile.role !== 'Admin') return <Navigate to="/dashboard" replace />

  return <Outlet />
}
