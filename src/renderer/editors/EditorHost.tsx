import { GeneratorDialog } from '../features/planning/GeneratorDialog'
import { WeekToolsDialog } from '../features/planning/WeekToolsDialog'
import { useStore } from '../state/store'
import { DayOverrideDialog, EventEditor } from './EventEditor'
import { HabitEditor, NoteEditor } from './PersonalEditors'
import { ExamEditor, RevisionDialog } from './SchoolEditors'
import { LogTimeDialog, PostponeDialog, TaskEditor } from './TaskEditor'
import { ExerciseEditor, WorkoutEditor, WorkoutLogEditor } from './TrainingEditors'

export function EditorHost() {
  const { editor } = useStore()
  if (!editor) return null
  // The key resets the form when another record is opened.
  const key = JSON.stringify(editor)
  switch (editor.type) {
    case 'task': return <TaskEditor key={key} state={editor} />
    case 'postpone': return <PostponeDialog key={key} id={editor.id} />
    case 'logTime': return <LogTimeDialog key={key} id={editor.id} />
    case 'event': return <EventEditor key={key} state={editor} />
    case 'dayOverride': return <DayOverrideDialog key={key} date={editor.date} />
    case 'exam': return <ExamEditor key={key} id={editor.id} />
    case 'revision': return <RevisionDialog key={key} id={editor.id} />
    case 'habit': return <HabitEditor key={key} state={editor} />
    case 'note': return <NoteEditor key={key} state={editor} />
    case 'workoutLog': return <WorkoutLogEditor key={key} state={editor} />
    case 'workout': return <WorkoutEditor key={key} state={editor} />
    case 'exercise': return <ExerciseEditor key={key} id={editor.id} />
    case 'generator': return <GeneratorDialog key={key} startDate={editor.startDate} />
    case 'weekTools': return <WeekToolsDialog key={key} targetStart={editor.targetStart} />
  }
}
