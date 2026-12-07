import { calendarOf, formatTime, type CalendarEvent } from '../lib/events'
import { BringList } from './BringList'

/** How one event is shown: calendar label, title, time, place, details, and bring list. */
export function EventDetails({ event: e, calendarName }: { event: CalendarEvent; calendarName: string }) {
  return (
    <span>
      <span className={`chip ${calendarOf(e)?.kind ?? ''}`}>{calendarName || 'Calendar'}</span> <strong>{e.title}</strong>
      <br />
      <span className="muted">
        {e.all_day ? 'All day' : formatTime(e.starts_at) + (e.ends_at ? ` – ${formatTime(e.ends_at)}` : '')}
        {e.location && ` · ${e.location}`}
      </span>
      {e.description && <p className="desc">{e.description}</p>}
      <BringList text={e.bring_list} />
    </span>
  )
}
