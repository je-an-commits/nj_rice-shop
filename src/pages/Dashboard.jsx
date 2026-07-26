import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { getProducts, getUsers, getCategories } from '../lib/api'
import { supabase } from '../lib/supabase'
import { Package, ShoppingCart, Users as UsersIcon, TrendingUp, Loader2, Circle } from 'lucide-react'
import usePageTitle from '../usePageTitle'

export default function Dashboard() {
  usePageTitle('Dashboard')
  const { mergedUser } = useAuth()
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [sessions, setSessions] = useState([])
  const isAdmin = mergedUser?.role === 'Admin'

  useEffect(() => {
    const branchId = isAdmin ? null : mergedUser?.branch_id
    Promise.all([
      getProducts(),
      getUsers(branchId),
      getCategories(),
    ])
      .then(([products, users, categories]) => {
        setStats({
          totalProducts: products.length,
          activeProducts: products.filter((p) => p.status === 'Active').length,
          totalCategories: categories.length,
          totalUsers: users.length,
        })
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    supabase
      .from('user_sessions')
      .select('*')
      .gte('last_seen_at', new Date(Date.now() - 120000).toISOString())
      .order('last_seen_at', { ascending: false })
      .then(({ data }) => {
        if (data) setSessions(data)
      })
      .catch(() => {})

    const channel = supabase
      .channel('sessions-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_sessions' }, () => {
        supabase.from('user_sessions').select('*').gte('last_seen_at', new Date(Date.now() - 120000).toISOString()).order('last_seen_at', { ascending: false }).then(({ data }) => {
          if (data) setSessions(data)
        }).catch(() => {})
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [])

  const cards = [
    { label: 'Total Products', value: stats?.totalProducts ?? '-', icon: Package, color: 'bg-blue-500' },
    { label: 'Active Products', value: stats?.activeProducts ?? '-', icon: TrendingUp, color: 'bg-green-500' },
    { label: 'Categories', value: stats?.totalCategories ?? '-', icon: ShoppingCart, color: 'bg-amber-500' },
    ...(isAdmin ? [{ label: 'Staff Users', value: stats?.totalUsers ?? '-', icon: UsersIcon, color: 'bg-purple-500' }] : []),
  ]

  return (
    <div className="p-3 sm:p-6">
      <div className="mb-4 sm:mb-6">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Dashboard</h1>
        <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
          Welcome back, {mergedUser?.username || 'User'}
        </p>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin w-6 h-6 text-gray-400" />
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row gap-4">
          {cards.map((card) => (
            <div key={card.label} className="w-full sm:flex-1 sm:min-w-[180px] bg-white rounded-xl shadow-sm border border-gray-200 p-5 flex items-center gap-4">
              <div className={`${card.color} rounded-lg p-3`}>
                <card.icon className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-800">{card.value}</p>
                <p className="text-sm text-gray-500">{card.label}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {stats && (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-200 p-5">
            <h2 className="text-lg font-bold text-gray-800 mb-1">Quick Overview</h2>
            <p className="text-sm text-gray-500">
              The system is running. Use the sidebar to manage products, process POS transactions, and view reports.
            </p>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
              <div className="flex items-center gap-2 mb-3">
                <Circle className="w-3 h-3 fill-green-500 text-green-500 animate-pulse" />
                <h2 className="text-lg font-bold text-gray-800">Active Users</h2>
              </div>
              {sessions.length > 0 ? (
              <div className="space-y-2">
                {sessions.map((s) => (
                  <div key={s.id} className="flex items-center justify-between py-1.5 border-b border-gray-100 last:border-0">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-green-100 flex items-center justify-center">
                        <span className="text-xs font-bold text-green-700">
                          {s.username.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-800">{s.username}</p>
                        <p className="text-[10px] text-gray-400">{s.role}{s.branch_name ? ` · ${s.branch_name}` : ''}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-green-500" />
                      <span className="text-[10px] text-gray-400">active</span>
                    </div>
                  </div>
                ))}
              </div>
              ) : (
                <p className="text-sm text-gray-400">No active users at the moment</p>
              )}
            </div>
        </div>
      )}
    </div>
  )
}
