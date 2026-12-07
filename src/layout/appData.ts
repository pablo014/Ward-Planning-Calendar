import { useOutletContext } from 'react-router'
import type { Template } from '../lib/templates'
import type { Unit } from '../lib/types'

/** Data shared by every page, loaded once by the layout. */
export interface AppData {
  units: Unit[]
  templates: Template[]
  reloadUnits: () => Promise<void>
  reloadTemplates: () => Promise<void>
}

export function useAppData(): AppData {
  return useOutletContext<AppData>()
}
