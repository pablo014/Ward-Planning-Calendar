import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { Calendar } from '../components/Calendar'
import { JoinRequests } from '../components/JoinRequests'
import { Members } from '../components/Members'
import { Tank } from '../components/Tank'
import { Templates } from '../components/Templates'
import { Units } from '../components/Units'
import { Upcoming } from '../components/Upcoming'
import { useAppData } from '../layout/appData'
import { roleAtLeast, type Role } from '../lib/types'

/** Redirects to the calendar unless the person's role is high enough. */
export function RequireRole({ min, children }: { min: Role; children: ReactNode }) {
  const { profile } = useAuth()
  if (!roleAtLeast(profile?.role, min)) return <Navigate to="/" replace />
  return children
}

export function CalendarPage() {
  const { profile, unit } = useAuth()
  const { units, templates, reloadTemplates } = useAppData()
  if (!profile) return null
  return (
    <Calendar
      units={units}
      role={profile.role}
      myUnit={unit}
      templates={templates}
      onTemplatesChanged={reloadTemplates}
    />
  )
}

export function UpcomingPage() {
  const { units } = useAppData()
  return <Upcoming units={units} />
}

export function TankPage() {
  const { profile, unit, session } = useAuth()
  const { units, templates } = useAppData()
  if (!profile || !session) return null
  return <Tank myId={session.user.id} units={units} role={profile.role} myUnit={unit} templates={templates} />
}

export function TemplatesPage() {
  const { profile, unit } = useAuth()
  const { units, templates, reloadTemplates } = useAppData()
  if (!profile) return null
  return (
    <Templates templates={templates} units={units} role={profile.role} myUnit={unit} onChanged={reloadTemplates} />
  )
}

export function RequestsPage() {
  const { session } = useAuth()
  const { units } = useAppData()
  if (!session) return null
  return <JoinRequests myId={session.user.id} units={units} />
}

export function MembersPage() {
  const { session } = useAuth()
  const { units } = useAppData()
  if (!session) return null
  return <Members myId={session.user.id} units={units} />
}

export function UnitsPage() {
  const { profile } = useAuth()
  const { units, reloadUnits } = useAppData()
  if (!profile) return null
  return <Units units={units} role={profile.role} onChanged={reloadUnits} />
}
