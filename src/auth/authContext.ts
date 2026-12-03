import type { Session } from '@supabase/supabase-js'
import { createContext } from 'react'
import type { UserData } from '../lib/data'

export interface AuthState extends UserData {
  session: Session | null
  loading: boolean
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)
