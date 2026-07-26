import { createContext, useContext, useEffect, useState, useRef } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const checkingLogin = useRef(false)
  const mergedUser = profile && user
    ? { ...user, ...profile, role: profile.role, username: profile.username, branch_name: profile.branch?.branch_name }
    : null

  async function doUpsertSession(u, p) {
    if (!u?.id) return
    try {
      await supabase.from('user_sessions').upsert({
        user_id: u.id,
        username: p?.username || u.email,
        role: p?.role || 'Cashier',
        branch_name: p?.branch?.branch_name || null,
        last_seen_at: new Date().toISOString(),
      }, { onConflict: 'user_id' })
    } catch {} // table may not exist yet
  }

  async function doRemoveSession(userId) {
    if (!userId) return
    try {
      await supabase.from('user_sessions').delete().eq('user_id', userId)
    } catch {}
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (session?.user) {
        const rememberMe = localStorage.getItem('opencode_remember')
        const isFreshStart = !sessionStorage.getItem('opencode_session_started')

        if (rememberMe !== 'true' && isFreshStart) {
          await supabase.auth.signOut()
          setLoading(false)
          return
        }

        sessionStorage.setItem('opencode_session_started', 'true')
        setUser(session.user)
        const p = await getProfile(session.user.id)
        setProfile(p)
        doUpsertSession(session.user, p)
        setLoading(false)
      } else {
        setLoading(false)
      }
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && checkingLogin.current) return
      if (session?.user) {
        setUser(session.user)
        fetchProfile(session.user.id)
      } else {
        setUser(null)
        setProfile(null)
        setLoading(false)
      }
    })

    return () => subscription?.unsubscribe()
  }, [])

  async function fetchProfile(userId) {
    try {
      const p = await getProfile(userId)
      setProfile(p)
      if (p && user) doUpsertSession(user, p)
    } catch {
      setProfile(null)
    } finally {
      setLoading(false)
    }
  }

  async function getProfile(userId) {
    const { data } = await supabase
      .from('profiles')
      .select('*, branch:branch_id(branch_name, status)')
      .eq('id', userId)
      .single()
    return data
  }

  async function signIn(email, password, rememberMe = true) {
    checkingLogin.current = true
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      checkingLogin.current = false
      throw error
    }

    localStorage.setItem('opencode_remember', rememberMe ? 'true' : 'false')
    if (rememberMe) {
      localStorage.setItem('saved_email', email)
    } else {
      localStorage.removeItem('saved_email')
    }
    sessionStorage.setItem('opencode_session_started', 'true')

    const profile = await getProfile(data.user.id)
    checkingLogin.current = false

    if (profile?.status !== 'Active') {
      await supabase.auth.signOut()
      throw new Error('This account is currently inactive. Contact an administrator.')
    }

    if (profile?.branch_id && profile?.branch?.status !== 'Active') {
      await supabase.auth.signOut()
      throw new Error('Your branch is currently inactive. Contact an administrator.')
    }

    setUser(data.user)
    doUpsertSession(data.user, profile)
    fetchProfile(data.user.id)
  }

  async function signOut() {
    if (user) await doRemoveSession(user.id)
    await supabase.auth.signOut()
    setUser(null)
    setProfile(null)
  }

  async function refreshProfile() {
    if (user) await fetchProfile(user.id)
  }

  useEffect(() => {
    if (!user?.id) return

    const channel = supabase
      .channel('profile-changes')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${user.id}`,
        },
        async (payload) => {
          const newStatus = payload.new?.status
          if (newStatus && newStatus !== 'Active') {
            signOut()
            return
          }
          const newBranchId = payload.new?.branch_id
          const oldBranchId = payload.old?.branch_id
          if (newBranchId && newBranchId !== oldBranchId) {
            const { data: branch } = await supabase
              .from('branch')
              .select('status')
              .eq('id', newBranchId)
              .single()
            if (branch?.status !== 'Active') {
              signOut()
            }
          }
        }
      )
      .subscribe()

    const branchId = profile?.branch_id
    const branchChannel = branchId
      ? supabase
          .channel('branch-changes')
          .on(
            'postgres_changes',
            {
              event: 'UPDATE',
              schema: 'public',
              table: 'branch',
              filter: `id=eq.${branchId}`,
            },
            (payload) => {
              if (payload.new?.status !== 'Active') {
                signOut()
              }
            }
          )
          .subscribe()
      : null

    return () => {
      supabase.removeChannel(channel)
      if (branchChannel) supabase.removeChannel(branchChannel)
    }
  }, [user?.id, profile?.branch_id])

  // Session heartbeat every 30s
  useEffect(() => {
    if (!mergedUser?.id) return
    const fn = () => doUpsertSession(mergedUser, profile)
    fn()
    const interval = setInterval(fn, 30000)
    return () => clearInterval(interval)
  }, [mergedUser?.id, profile])

  return (
    <AuthContext.Provider value={{ user, profile, loading, signIn, signOut, refreshProfile, mergedUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
