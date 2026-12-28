/**
 * Built-in bodyweight library for a beginner teenager: no equipment, modest ranges,
 * an easier option for every movement, and nothing that rewards pushing through pain.
 * Ranges are suggestions, never targets that must be reached.
 */
import type { Exercise, Language, Workout, WorkoutFocus, WorkoutItem } from '../shared/schema'

type Texts = { name: string; explanation: string; technique: string; easier: string; harder: string }

export type BuiltinExercise = {
  id: string
  unit: 'reps' | 'seconds'
  min: number
  max: number
  perSide: boolean
  level: 1 | 2
  restSec: number
  needsSupport: boolean
  fr: Texts
  en: Texts
}

type Meta = [unit: 'reps' | 'seconds', min: number, max: number, level: 1 | 2, restSec: number, flags?: { perSide?: boolean; support?: boolean }]

const t = (name: string, explanation: string, technique: string, easier: string, harder: string): Texts => ({
  name, explanation, technique, easier, harder,
})

function exercise(id: string, [unit, min, max, level, restSec, flags]: Meta, fr: Texts, en: Texts): BuiltinExercise {
  return { id, unit, min, max, level, restSec, perSide: !!flags?.perSide, needsSupport: !!flags?.support, fr, en }
}

export const BUILTIN_EXERCISES: BuiltinExercise[] = [
  exercise('squat', ['reps', 6, 12, 1, 60],
    t('Squat', 'Plier les jambes comme pour s’asseoir, puis se relever.', 'Pieds à plat, genoux dans l’axe des pieds, dos long. Descends seulement aussi bas que tu restes stable.', 'Assis-debout depuis une chaise stable, posée contre un mur.', 'Descendre en trois secondes, avec une courte pause en bas.'),
    t('Squat', 'Bend your legs as if sitting down, then stand back up.', 'Feet flat, knees in line with your toes, long back. Only go as low as you stay steady.', 'Sit-to-stand from a sturdy chair placed against a wall.', 'Lower over three seconds and pause briefly at the bottom.')),
  exercise('reverse-lunge', ['reps', 4, 8, 2, 60, { perSide: true }],
    t('Fente arrière', 'Faire un pas en arrière et fléchir les deux jambes, puis revenir.', 'Buste droit, le genou avant reste au-dessus du pied. Pose le pied arrière en douceur.', 'Pas plus court, une main contre un mur.', 'Descendre plus lentement et marquer une courte pause.'),
    t('Reverse lunge', 'Step back, bend both legs, then come back.', 'Upright chest, front knee stays above the foot. Place the back foot down softly.', 'Shorter step, one hand on a wall.', 'Lower more slowly and pause briefly.')),
  exercise('glute-bridge', ['reps', 8, 12, 1, 45],
    t('Pont fessier', 'Allongé sur le dos, soulever le bassin.', 'Pieds à plat près des fesses. Monte jusqu’à aligner épaules, hanches et genoux, sans cambrer.', 'Monter moins haut.', 'Tenir deux secondes en haut à chaque répétition.'),
    t('Glute bridge', 'Lying on your back, lift your hips.', 'Feet flat close to your hips. Rise until shoulders, hips and knees line up, without arching.', 'Lift less high.', 'Hold for two seconds at the top of each repetition.')),
  exercise('calf-raise', ['reps', 8, 15, 1, 45, { support: true }],
    t('Montées sur pointes', 'Monter sur la pointe des pieds puis redescendre.', 'Mouvement lent, poids réparti sur les gros orteils. Garde un mur à portée de main.', 'Les deux mains contre le mur.', 'Une jambe à la fois, une main contre le mur.'),
    t('Calf raise', 'Rise onto the balls of your feet, then come down.', 'Move slowly, weight over your big toes. Keep a wall within reach.', 'Both hands on the wall.', 'One leg at a time, one hand on the wall.')),
  exercise('single-leg-balance', ['seconds', 15, 30, 1, 30, { perSide: true }],
    t('Équilibre sur une jambe', 'Tenir debout sur un pied.', 'Regarde un point fixe, genou d’appui souple, respire normalement.', 'Garder un doigt sur un mur.', 'Bouger lentement les bras en gardant l’équilibre.'),
    t('Single-leg balance', 'Stand on one foot.', 'Look at a fixed point, keep the standing knee soft and breathe normally.', 'Keep one finger on a wall.', 'Move your arms slowly while keeping your balance.')),
  exercise('wall-push-up', ['reps', 6, 12, 1, 60, { support: true }],
    t('Pompes au mur', 'Pompes debout, les mains contre un mur.', 'Corps gainé et aligné, mains à hauteur de poitrine, coudes à environ 45° du corps.', 'Se rapprocher du mur.', 'Reculer un peu les pieds, ou passer aux pompes inclinées.'),
    t('Wall push-up', 'Standing push-ups with your hands on a wall.', 'Body braced and straight, hands at chest height, elbows about 45° from your sides.', 'Stand closer to the wall.', 'Step your feet back a little, or move to incline push-ups.')),
  exercise('incline-push-up', ['reps', 4, 10, 1, 75, { support: true }],
    t('Pompes inclinées', 'Pompes avec les mains sur un support en hauteur.', 'Choisis un support lourd et immobile (plan de travail, banc calé). Corps aligné, descente contrôlée.', 'Revenir aux pompes au mur.', 'Pompes sur les genoux au sol.'),
    t('Incline push-up', 'Push-ups with your hands on a raised support.', 'Use a heavy support that cannot move (kitchen counter, wedged bench). Straight body, controlled descent.', 'Go back to wall push-ups.', 'Knee push-ups on the floor.')),
  exercise('knee-push-up', ['reps', 4, 10, 2, 75],
    t('Pompes sur les genoux', 'Pompes au sol en appui sur les genoux.', 'Ligne droite des genoux à la tête, ventre serré, amplitude qui reste confortable.', 'Pompes inclinées sur un support stable.', 'Quelques pompes complètes, une à une, technique propre.'),
    t('Knee push-up', 'Floor push-ups resting on your knees.', 'Straight line from knees to head, braced core, only a comfortable range.', 'Incline push-ups on a stable support.', 'A few full push-ups, one at a time, with clean form.')),
  exercise('plank', ['seconds', 10, 30, 1, 45],
    t('Gainage sur les avant-bras', 'Tenir le corps immobile en appui sur les avant-bras.', 'Coudes sous les épaules, ventre et fessiers serrés, sans bloquer la respiration. Arrête dès que le dos se creuse.', 'Genoux au sol.', 'Sur la pointe des pieds, ou lever très légèrement un pied.'),
    t('Forearm plank', 'Hold your body still on your forearms.', 'Elbows under shoulders, abs and glutes tight, keep breathing. Stop as soon as your lower back sags.', 'Knees on the floor.', 'On your toes, or lift one foot very slightly.')),
  exercise('side-plank', ['seconds', 10, 20, 2, 45, { perSide: true }],
    t('Gainage latéral sur les genoux', 'Tenir sur le côté, en appui sur un avant-bras et les genoux.', 'Coude sous l’épaule, hanches hautes, tête dans l’axe.', 'Poser la main libre au sol devant toi.', 'Jambes tendues, appui sur les pieds.'),
    t('Knee side plank', 'Hold on your side, resting on one forearm and your knees.', 'Elbow under shoulder, hips high, head in line.', 'Rest your free hand on the floor in front of you.', 'Straight legs, resting on your feet.')),
  exercise('bird-dog', ['reps', 5, 8, 1, 45, { perSide: true }],
    t('Bird dog', 'À quatre pattes, tendre un bras et la jambe opposée.', 'Dos immobile comme une table, mouvement lent, bassin qui ne tourne pas.', 'Bouger seulement une jambe, ou seulement un bras.', 'Tenir trois secondes bras et jambe tendus.'),
    t('Bird dog', 'On all fours, reach one arm and the opposite leg.', 'Keep your back still like a table, move slowly, hips level.', 'Move only one leg, or only one arm.', 'Hold for three seconds with arm and leg extended.')),
  exercise('dead-bug', ['reps', 5, 8, 1, 45, { perSide: true }],
    t('Dead bug', 'Sur le dos, jambes pliées en l’air, éloigner un bras et la jambe opposée.', 'Le bas du dos reste en contact avec le sol. Va seulement aussi loin que tu le gardes.', 'Poser un talon au sol à chaque fois, sans bouger les bras.', 'Tendre davantage la jambe, plus lentement.'),
    t('Dead bug', 'On your back, legs bent in the air, reach one arm and the opposite leg away.', 'Keep your lower back on the floor. Only reach as far as you can keep it there.', 'Tap one heel to the floor each time without moving your arms.', 'Straighten the leg a little more, and slow down.')),
  exercise('back-extension', ['reps', 6, 10, 1, 45],
    t('Extension du dos allongé', 'Sur le ventre, décoller doucement le haut du buste et les bras.', 'Petit mouvement, regard vers le sol, nuque longue, aucune douleur dans le bas du dos.', 'Garder les mains au sol et soulever à peine la poitrine.', 'Former un Y puis un T avec les bras, lentement.'),
    t('Prone back extension', 'Lying face down, gently lift your upper chest and arms.', 'Small movement, eyes to the floor, long neck, no lower back pain.', 'Keep your hands on the floor and barely lift your chest.', 'Make a Y then a T shape with your arms, slowly.')),
  exercise('wall-slide', ['reps', 6, 10, 1, 45, { support: true }],
    t('Glissés au mur', 'Dos au mur, faire glisser les bras vers le haut et le bas.', 'Bas du dos proche du mur, épaules loin des oreilles. Reste dans une amplitude confortable.', 'S’éloigner un peu du mur ou monter moins haut.', 'Plus lentement, avec une pause en haut.'),
    t('Wall slide', 'With your back to a wall, slide your arms up and down.', 'Lower back close to the wall, shoulders away from your ears. Stay in a comfortable range.', 'Step slightly away from the wall or reach less high.', 'Go slower, with a pause at the top.')),
  exercise('scapular-push-up', ['reps', 5, 10, 2, 60],
    t('Pompes scapulaires', 'Bras tendus, rapprocher puis écarter les omoplates.', 'Les coudes ne plient pas : seul le haut du dos bouge. Sur les genoux au début.', 'Le même mouvement debout contre un mur.', 'Sur la pointe des pieds, corps aligné.'),
    t('Scapular push-up', 'With straight arms, squeeze then spread your shoulder blades.', 'Elbows do not bend: only your upper back moves. Start on your knees.', 'The same movement standing against a wall.', 'On your toes, with a straight body.')),
  exercise('hollow-hold', ['seconds', 10, 20, 2, 60],
    t('Position creuse genoux pliés', 'Sur le dos, tenir épaules et pieds légèrement décollés.', 'Bas du dos plaqué au sol, genoux pliés, menton rentré sans forcer sur la nuque.', 'Garder les pieds au sol et ne décoller que les épaules.', 'Tendre un peu les jambes, si le dos reste plaqué.'),
    t('Tucked hollow hold', 'On your back, hold your shoulders and feet just off the floor.', 'Lower back pressed down, knees bent, chin tucked without straining your neck.', 'Keep your feet down and lift only your shoulders.', 'Straighten your legs a little, if your back stays down.')),
  exercise('wrist-prep', ['seconds', 20, 40, 1, 20],
    t('Préparation des poignets', 'Cercles et appuis très légers pour préparer les poignets.', 'Cercles lents dans les deux sens, puis appui doux à quatre pattes.', 'Faire seulement les cercles, sans appui.', 'Bascules lentes d’avant en arrière à quatre pattes.'),
    t('Wrist preparation', 'Circles and very light pressure to prepare your wrists.', 'Slow circles both ways, then gentle pressure on all fours.', 'Do the circles only, with no pressure.', 'Slow rocking back and forth on all fours.')),
  exercise('cat-cow', ['reps', 6, 10, 1, 20],
    t('Dos rond, dos creux', 'À quatre pattes, arrondir puis creuser doucement le dos.', 'Suis ta respiration, sans forcer les positions extrêmes.', 'Le faire assis sur une chaise.', 'Ralentir et sentir chaque partie du dos bouger.'),
    t('Cat-cow', 'On all fours, gently round then arch your back.', 'Follow your breath without forcing the end positions.', 'Do it sitting on a chair.', 'Slow down and feel each part of your back move.')),
  exercise('thoracic-rotation', ['reps', 5, 8, 1, 20, { perSide: true }],
    t('Rotation du haut du dos', 'À quatre pattes, ouvrir un coude vers le plafond.', 'Le bassin reste immobile, le regard suit le coude.', 'Réduire l’amplitude.', 'Tenir deux secondes en position ouverte.'),
    t('Upper back rotation', 'On all fours, open one elbow towards the ceiling.', 'Hips stay still and your eyes follow the elbow.', 'Use a smaller range.', 'Hold the open position for two seconds.')),
  exercise('hip-flexor-stretch', ['seconds', 20, 30, 1, 20, { perSide: true }],
    t('Étirement de l’avant de la hanche', 'Un genou au sol, avancer doucement le bassin.', 'Fessier serré, buste droit. La sensation doit rester légère.', 'Coussin sous le genou et main sur un appui.', 'Lever le bras du côté du genou au sol.'),
    t('Hip flexor stretch', 'With one knee down, gently shift your hips forward.', 'Squeeze your glute, keep your chest upright. It should feel mild.', 'Cushion under the knee and a hand on a support.', 'Raise the arm on the side of the knee that is down.')),
  exercise('hamstring-stretch', ['seconds', 20, 30, 1, 20, { perSide: true }],
    t('Étirement de l’arrière de la cuisse', 'Talon posé devant, pencher légèrement le buste.', 'Dos long, genou souple, pas d’à-coups.', 'Se pencher moins.', 'Allongé sur le dos, jambe levée tenue avec les mains derrière la cuisse.'),
    t('Hamstring stretch', 'Heel forward on the floor, tilt your chest slightly.', 'Long back, soft knee, no bouncing.', 'Lean less.', 'Lying on your back, hold your raised leg with your hands behind the thigh.')),
  exercise('chest-opener', ['seconds', 20, 30, 1, 20, { perSide: true, support: true }],
    t('Ouverture de poitrine au mur', 'Avant-bras contre un mur, tourner doucement le buste à l’opposé.', 'Épaule basse, intensité douce.', 'Placer le bras plus bas.', 'Placer le bras un peu plus haut.'),
    t('Wall chest opener', 'With your forearm on a wall, gently turn your chest away.', 'Keep your shoulder down and the stretch gentle.', 'Place your arm lower.', 'Place your arm a little higher.')),
  exercise('childs-pose', ['seconds', 30, 60, 1, 20],
    t('Posture de l’enfant', 'Assis sur les talons, buste vers l’avant et bras allongés.', 'Respire lentement et relâche les épaules.', 'Coussin sous le buste.', 'Marcher les mains d’un côté puis de l’autre.'),
    t('Child’s pose', 'Sit back on your heels, chest forward and arms long.', 'Breathe slowly and relax your shoulders.', 'Cushion under your chest.', 'Walk your hands to one side, then the other.')),
]

export type BuiltinWorkout = {
  id: string
  focus: WorkoutFocus
  durationMin: number
  items: WorkoutItem[]
  fr: { name: string; description: string }
  en: { name: string; description: string }
}

const item = (exerciseId: string, setsMin: number, setsMax: number, amountMin: number, amountMax: number): WorkoutItem => ({
  exerciseId, setsMin, setsMax, amountMin, amountMax,
})

export const BUILTIN_WORKOUTS: BuiltinWorkout[] = [
  {
    id: 'builtin:general', focus: 'general', durationMin: 25,
    fr: { name: 'Séance générale au poids du corps', description: 'Tout le corps, à ton rythme.' },
    en: { name: 'General bodyweight session', description: 'Whole body, at your own pace.' },
    items: [item('squat', 2, 3, 6, 12), item('wall-push-up', 2, 3, 6, 12), item('glute-bridge', 2, 3, 8, 12), item('bird-dog', 1, 2, 5, 8), item('plank', 1, 3, 10, 30), item('calf-raise', 1, 2, 8, 15)],
  },
  {
    id: 'builtin:mobility', focus: 'mobility', durationMin: 15,
    fr: { name: 'Mobilité', description: 'Bouger en douceur, aussi un bon choix les jours calmes.' },
    en: { name: 'Mobility', description: 'Gentle movement, also a good choice on quiet days.' },
    items: [item('cat-cow', 1, 2, 6, 10), item('thoracic-rotation', 1, 2, 5, 8), item('hip-flexor-stretch', 1, 2, 20, 30), item('hamstring-stretch', 1, 2, 20, 30), item('chest-opener', 1, 2, 20, 30), item('childs-pose', 1, 1, 30, 60)],
  },
  {
    id: 'builtin:legs', focus: 'legs', durationMin: 20,
    fr: { name: 'Jambes et équilibre', description: 'Force des jambes et stabilité.' },
    en: { name: 'Legs and balance', description: 'Leg strength and stability.' },
    items: [item('squat', 2, 3, 6, 12), item('reverse-lunge', 1, 2, 4, 8), item('glute-bridge', 2, 3, 8, 12), item('calf-raise', 1, 2, 8, 15), item('single-leg-balance', 1, 2, 15, 30)],
  },
  {
    id: 'builtin:upper', focus: 'upper', durationMin: 20,
    fr: { name: 'Haut du corps', description: 'Pousser, tenir et protéger les épaules, avec des variantes accessibles.' },
    en: { name: 'Upper body', description: 'Push, hold and look after your shoulders, with accessible options.' },
    items: [item('wall-slide', 1, 2, 6, 10), item('wall-push-up', 2, 3, 6, 12), item('incline-push-up', 1, 2, 4, 10), item('back-extension', 1, 2, 6, 10), item('side-plank', 1, 2, 10, 20)],
  },
  {
    id: 'builtin:street', focus: 'street', durationMin: 20,
    fr: { name: 'Préparation au street workout', description: 'Les bases sans barre : poignets, épaules et gainage.' },
    en: { name: 'Street workout preparation', description: 'The basics with no bar: wrists, shoulders and core.' },
    items: [item('wrist-prep', 1, 1, 20, 40), item('scapular-push-up', 1, 2, 5, 10), item('incline-push-up', 2, 3, 4, 10), item('dead-bug', 1, 2, 5, 8), item('hollow-hold', 1, 2, 10, 20), item('plank', 1, 2, 10, 30)],
  },
]

export const WARMUP: Record<Language, string[]> = {
  fr: ['Marche sur place, 1 à 2 minutes', 'Cercles lents avec les bras et les épaules', 'Cercles avec les hanches et les chevilles', '5 petits squats à mi-hauteur', 'Cercles doux avec les poignets'],
  en: ['March on the spot for 1 to 2 minutes', 'Slow arm and shoulder circles', 'Hip and ankle circles', '5 small half squats', 'Gentle wrist circles'],
}

export const COOLDOWN: Record<Language, string[]> = {
  fr: ['Marche tranquille et respiration calme, 2 minutes', 'Un ou deux étirements doux, sans forcer'],
  en: ['Easy walking and calm breathing for 2 minutes', 'One or two gentle stretches, without forcing'],
}

export type ExerciseView = Omit<BuiltinExercise, 'fr' | 'en'> & Texts & { custom: boolean }

export function exerciseView(exerciseData: BuiltinExercise, language: Language): ExerciseView {
  const { fr, en, ...meta } = exerciseData
  return { ...meta, ...(language === 'fr' ? fr : en), custom: false }
}

/** Built-in and user-created exercises, in the shape the interface needs. */
export function allExercises(custom: Exercise[], language: Language): ExerciseView[] {
  return [
    ...BUILTIN_EXERCISES.map((e) => exerciseView(e, language)),
    ...custom.map((e): ExerciseView => ({ ...e, perSide: false, custom: true })),
  ]
}

export type WorkoutView = {
  id: string
  name: string
  description: string
  focus: WorkoutFocus
  durationMin: number
  items: WorkoutItem[]
  custom: boolean
}

export function workoutView(workout: BuiltinWorkout, language: Language): WorkoutView {
  const { fr, en, ...meta } = workout
  return { ...meta, ...(language === 'fr' ? fr : en), custom: false }
}

export function allWorkouts(custom: Workout[], language: Language): WorkoutView[] {
  return [
    ...BUILTIN_WORKOUTS.map((w) => workoutView(w, language)),
    ...custom.map((w): WorkoutView => ({ ...w, custom: true })),
  ]
}
