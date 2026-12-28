import { minutesBetween } from '../../domain/progress'
import type { CalendarEvent } from '../../shared/schema'
import { useStore } from '../state/store'

export const sessionLogId = (eventId: string) => `session_${eventId}`

/** Done / skipped / planned for study and workout sessions. Done study time is recorded once. */
export function useSessionActions() {
  const { t, today, commit, stamp, openEditor } = useStore()
  const update = (event: CalendarEvent, sessionStatus: CalendarEvent['sessionStatus']): CalendarEvent => ({
    ...event, sessionStatus, updatedAt: stamp(),
  })

  return {
    markStudyDone(event: CalendarEvent, minutes = minutesBetween(event.start, event.end)) {
      return commit(
        {
          put: {
            events: [update(event, 'done')],
            studyLogs: [{
              id: sessionLogId(event.id), date: event.date > today ? today : event.date, minutes, taskId: event.taskId,
              subjectId: event.subjectId, eventId: event.id, demo: event.demo, createdAt: stamp(),
            }],
          },
        },
        { message: t.tasks.timeLogged, undo: true },
      )
    },
    logWorkout(event: CalendarEvent) {
      openEditor({
        type: 'workoutLog',
        workoutId: event.workoutId ?? undefined,
        defaults: { eventId: event.id, date: event.date > today ? today : event.date, durationMin: minutesBetween(event.start, event.end), demo: event.demo },
      })
    },
    skip(event: CalendarEvent) {
      return commit({ put: { events: [update(event, 'skipped')] }, remove: { studyLogs: [sessionLogId(event.id)] } }, { message: t.toasts.saved, undo: true })
    },
    reset(event: CalendarEvent) {
      return commit({ put: { events: [update(event, 'planned')] }, remove: { studyLogs: [sessionLogId(event.id)] } }, { message: t.toasts.saved, undo: true })
    },
  }
}
