import type { Reminder } from '../domain/reminders'
import type { Language } from '../shared/schema'
import { core } from './core'
import { schedule } from './schedule'
import { system } from './system'
import { tracking } from './tracking'

const build = (language: Language) => ({
  ...core[language],
  ...schedule[language],
  ...tracking[language],
  ...system[language],
})

export const dictionaries = { fr: build('fr'), en: build('en') }
export type Dictionary = ReturnType<typeof build>
export const dictionary = (language: Language): Dictionary => dictionaries[language]

/** Notification and in-app reminder wording. Only titles of items are ever included. */
export function reminderMessage(t: Dictionary, reminder: Reminder): { title: string; body: string } {
  const text = t.reminderText
  const subject = reminder.subject || (reminder.source === 'event' ? t.kinds.workout : t.kinds.study)
  switch (reminder.source) {
    case 'exam':
      return { title: text.deadlineTitle, body: text.deadlineExam(subject) }
    case 'task':
      return reminder.type === 'deadline'
        ? { title: text.deadlineTitle, body: text.deadlineTask(subject) }
        : { title: text.taskTitle, body: subject }
    case 'session':
      return { title: text.sessionTitle, body: text.at(subject, reminder.at!) }
    case 'habit':
      return { title: text.habitTitle, body: subject }
    case 'sleep':
      return { title: text.bedtimeTitle, body: text.bedtimeBody(reminder.at!) }
    case 'event':
      return { title: text.activityTitle, body: text.at(subject, reminder.at!) }
  }
}
