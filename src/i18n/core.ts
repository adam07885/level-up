// Each area keeps French and English side by side; `typeof fr` makes a missing key a build error.
const fr = {
  common: {
    save: 'Enregistrer', cancel: 'Annuler', close: 'Fermer', delete: 'Supprimer', edit: 'Modifier', add: 'Ajouter',
    create: 'Créer', done: 'Terminé', back: 'Retour', next: 'Continuer', undo: 'Annuler l’action', confirm: 'Confirmer',
    optional: 'facultatif', none: 'Aucun', all: 'Tout', search: 'Rechercher', today: 'Aujourd’hui', tomorrow: 'Demain',
    yesterday: 'Hier', loading: 'Chargement…', saved: 'Enregistré', details: 'Détails', remove: 'Retirer',
    duplicate: 'Dupliquer', open: 'Ouvrir', date: 'Date', start: 'Début', end: 'Fin', title: 'Titre', notes: 'Notes',
    description: 'Description', duration: 'Durée', minutes: 'minutes', subject: 'Matière', noSubject: 'Sans matière',
    retry: 'Réessayer', example: 'Exemple', reset: 'Réinitialiser',
    discardTitle: 'Abandonner les modifications ?', discardBody: 'Ce que tu viens de saisir sera perdu.', discard: 'Abandonner',
  },
  validation: {
    required: 'Ce champ est nécessaire.',
    time: 'Heure non reconnue. Exemples : 8h30, 17:45, 830.',
    date: 'Date non reconnue. Format attendu : jj/mm/aaaa.',
    endAfterStart: 'La fin doit être après le début.',
    range: (min: number, max: number) => `Entre un nombre entre ${min} et ${max}.`,
    weekday: 'Choisis au moins un jour.',
    endDate: 'La date de fin doit suivre la date de début.',
    invalid: 'Certaines valeurs ne sont pas valides. Vérifie les champs puis réessaie.',
  },
  pickers: {
    datePlaceholder: 'jj/mm/aaaa', timePlaceholder: 'hh:mm', openCalendar: 'Ouvrir le calendrier',
    previousMonth: 'Mois précédent', nextMonth: 'Mois suivant', clearDate: 'Effacer la date',
  },
  nav: {
    home: 'Accueil', planning: 'Planning', calendar: 'Calendrier', tasks: 'Tâches', school: 'École',
    training: 'Entraînement', habits: 'Habitudes', notes: 'Notes', progress: 'Progression', settings: 'Paramètres',
    label: 'Navigation principale', skip: 'Aller au contenu',
  },
  kinds: {
    course: 'Cours', school: 'École', activity: 'Activité', event: 'Événement', study: 'Travail scolaire',
    workout: 'Séance de sport', break: 'Pause', meal: 'Repas', commute: 'Trajet', deadline: 'Échéance',
    exam: 'Contrôle', habit: 'Habitude',
  },
  categories: {
    homework: 'Devoir', revision: 'Révision', personal: 'Tâche personnelle', sport: 'Sport', routine: 'Routine', other: 'Autre',
  },
  priority: { low: 'Basse', normal: 'Normale', high: 'Haute' },
  status: { todo: 'À faire', in_progress: 'En cours', done: 'Terminé', postponed: 'Reporté', cancelled: 'Annulé' },
  errors: {
    saveFailed: 'L’enregistrement a échoué. Rien n’a été modifié.',
    loadFailed: 'Impossible de lire tes données.',
    actionFailed: 'L’action a échoué.',
    technical: (message: string) => `Détail technique : ${message}`,
  },
  toasts: { undone: 'Action annulée.', saved: 'Modifications enregistrées.', deleted: 'Élément supprimé.' },
}

const en: typeof fr = {
  common: {
    save: 'Save', cancel: 'Cancel', close: 'Close', delete: 'Delete', edit: 'Edit', add: 'Add',
    create: 'Create', done: 'Done', back: 'Back', next: 'Continue', undo: 'Undo', confirm: 'Confirm',
    optional: 'optional', none: 'None', all: 'All', search: 'Search', today: 'Today', tomorrow: 'Tomorrow',
    yesterday: 'Yesterday', loading: 'Loading…', saved: 'Saved', details: 'Details', remove: 'Remove',
    duplicate: 'Duplicate', open: 'Open', date: 'Date', start: 'Start', end: 'End', title: 'Title', notes: 'Notes',
    description: 'Description', duration: 'Duration', minutes: 'minutes', subject: 'Subject', noSubject: 'No subject',
    retry: 'Try again', example: 'Sample', reset: 'Reset',
    discardTitle: 'Discard your changes?', discardBody: 'What you just typed will be lost.', discard: 'Discard',
  },
  validation: {
    required: 'This field is needed.',
    time: 'Time not recognised. Examples: 8:30, 17:45, 830.',
    date: 'Date not recognised. Expected format: dd/mm/yyyy.',
    endAfterStart: 'The end must be after the start.',
    range: (min: number, max: number) => `Enter a number between ${min} and ${max}.`,
    weekday: 'Pick at least one day.',
    endDate: 'The end date must follow the start date.',
    invalid: 'Some values are not valid. Check the fields and try again.',
  },
  pickers: {
    datePlaceholder: 'dd/mm/yyyy', timePlaceholder: 'hh:mm', openCalendar: 'Open calendar',
    previousMonth: 'Previous month', nextMonth: 'Next month', clearDate: 'Clear date',
  },
  nav: {
    home: 'Home', planning: 'Planner', calendar: 'Calendar', tasks: 'Tasks', school: 'School',
    training: 'Training', habits: 'Habits', notes: 'Notes', progress: 'Progress', settings: 'Settings',
    label: 'Main navigation', skip: 'Skip to content',
  },
  kinds: {
    course: 'Lesson', school: 'School', activity: 'Activity', event: 'Event', study: 'Schoolwork',
    workout: 'Workout', break: 'Break', meal: 'Meal', commute: 'Travel', deadline: 'Due date',
    exam: 'Test', habit: 'Habit',
  },
  categories: {
    homework: 'Homework', revision: 'Revision', personal: 'Personal task', sport: 'Sport', routine: 'Routine', other: 'Other',
  },
  priority: { low: 'Low', normal: 'Normal', high: 'High' },
  status: { todo: 'To do', in_progress: 'In progress', done: 'Done', postponed: 'Postponed', cancelled: 'Cancelled' },
  errors: {
    saveFailed: 'Saving failed. Nothing was changed.',
    loadFailed: 'Your data could not be read.',
    actionFailed: 'The action failed.',
    technical: (message: string) => `Technical detail: ${message}`,
  },
  toasts: { undone: 'Action undone.', saved: 'Changes saved.', deleted: 'Item deleted.' },
}

export const core = { fr, en }
