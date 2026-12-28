import { COLLECTION_NAMES, type Dataset, type DaySetup, type Language, type Settings } from '../shared/schema'

const schoolNight: DaySetup = { wake: '07:00', bed: '22:00', commuteToMin: 0, commuteFromMin: 0 }
const freeDay: DaySetup = { wake: '09:00', bed: '22:30', commuteToMin: 0, commuteFromMin: 0 }

/** Reasonable starting values; every one of them can be changed in the settings. */
export function defaultSettings(language: Language): Settings {
  return {
    language,
    theme: 'system',
    accent: 'orange',
    reducedMotion: false,
    levelsEnabled: true,
    onboardingDone: false,
    weekStartsOn: 1,
    week: {
      '1': { ...schoolNight },
      '2': { ...schoolNight },
      '3': { ...schoolNight },
      '4': { ...schoolNight },
      '5': { ...schoolNight, bed: '22:30' },
      '6': { ...freeDay },
      '7': { ...freeDay, bed: '22:00' },
    },
    study: {
      sessionMin: 30,
      breakMin: 10,
      maxSchoolDayMin: 90,
      maxFreeDayMin: 150,
      freeReservePct: 50,
      afterSchoolRestMin: 30,
      afterWakeMin: 60,
      beforeBedMin: 60,
      studyBeforeSchool: false,
      noStudyDays: [],
      mealWindows: [
        { start: '12:00', end: '13:15' },
        { start: '19:15', end: '20:15' },
      ],
    },
    sport: {
      availableDays: [3, 6],
      sessionsPerWeek: 2,
      sessionMin: 25,
      level: 'beginner',
      equipment: 'none',
      streetWorkout: true,
    },
    notifications: {
      enabled: false,
      deadline: true,
      deadlineTime: '17:30',
      task: true,
      habit: true,
      bedtime: true,
      bedtimeLeadMin: 30,
      activity: true,
      leadMin: 15,
      quietEnabled: true,
      quietStart: '22:30',
      quietEnd: '07:00',
      closeToTray: false,
    },
  }
}

export function emptyDataset(language: Language): Dataset {
  const collections = Object.fromEntries(COLLECTION_NAMES.map((name) => [name, []]))
  return { settings: defaultSettings(language), ...collections } as unknown as Dataset
}
