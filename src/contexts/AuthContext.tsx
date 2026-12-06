import React, { createContext, useContext, useState, useEffect } from 'react'
import { supabase, isDevelopmentMode } from '../lib/supabase'
import { UserRole } from '../types'

interface AuthContextType {
  user: any
  userProfile: any
  role: UserRole
  loading: boolean
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  isDevelopment: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(null)
  const [userProfile, setUserProfile] = useState<any>(null)
  const [role, setRole] = useState<UserRole>('viewer')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (isDevelopmentMode) {
      // Development/demo mode: full administrative access, clearly labeled in UI.
      setUser({ id: 'dev-user', email: 'demo@sasp.local' })
      setUserProfile({ display_name: 'Demo Administrator', role: 'admin' })
      setRole('admin')
      setLoading(false)
      return
    }

    // Check active session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
      if (session?.user) {
        fetchUserProfile(session.user.id)
      }
      setLoading(false)
    })

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      if (session?.user) {
        fetchUserProfile(session.user.id)
      } else {
        setUserProfile(null)
        setRole('viewer')
      }
      setLoading(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  const fetchUserProfile = async (userId: string) => {
    const { data } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('user_id', userId)
      .single()

    if (data) {
      setUserProfile(data)
      setRole(data.role as UserRole)
    }
  }

  const signIn = async (email: string, password: string) => {
    if (isDevelopmentMode) {
      setUser({ id: 'dev-user', email })
      setUserProfile({ display_name: 'Demo Administrator', role: 'admin' })
      setRole('admin')
      return
    }

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })
    if (error) throw error
  }

  const signOut = async () => {
    if (isDevelopmentMode) {
      setUser(null)
      setUserProfile(null)
      setRole('viewer')
      return
    }

    await supabase.auth.signOut()
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        role,
        loading,
        signIn,
        signOut,
        isDevelopment: isDevelopmentMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
