import { touchedSessions, undoPlan } from '../../../domain/planner'
import { useStore } from '../../state/store'

/** Confirms, warns about sessions changed since, then restores the previous planning. */
export function useUndoPlan() {
  const { getData, t, confirm, commit } = useStore()

  return async (planId: string) => {
    const touched = touchedSessions(getData(), planId).length
    const body = touched ? `${t.generator.undoBody} ${t.generator.undoTouched(touched)}` : t.generator.undoBody
    if (!(await confirm(t.generator.undoTitle, body, t.planning.undoLast, 'primary'))) return
    await commit(undoPlan(getData(), planId), { message: t.generator.undone })
  }
}
