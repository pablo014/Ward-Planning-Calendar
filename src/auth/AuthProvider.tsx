import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { EMPTY_USER_DATA, errorMessage, loadUserData, type UserData } from '../lib/data'
import { supabase } from '../lib/supabase'
import { AuthContext, type AuthState } from './authContext'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [sessionReady, setSessionReady] = useState(false)
  const [data, setData] = useState<UserData>(EMPTY_USER_DATA)
  const userId = session?.user.id ?? null

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setSessionReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => sub.subscription.unsubscribe()
  }, [])

  const refresh = useCallback(async () => {
    if (!userId) {
      setData(EMPTY_USER_DATA)
      return
    }
    try {
      setData(await loadUserData(userId))
    } catch (e) {
      setData({ ...EMPTY_USER_DATA, loadedFor: userId, error: errorMessage(e) })
    }
  }, [userId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
  }, [])

  const value = useMemo<AuthState>(
    () => ({
      ...data,
      session,
      loading: !sessionReady || (userId !== null && data.loadedFor !== userId),
      refresh,
      signOut,
    }),
    [data, session, sessionReady, userId, refresh, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
