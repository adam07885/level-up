// End-to-end verification of the built app (or a packaged one with --exe <path>).
// It uses a temporary data folder, so real user data is never touched. Run: npm run build && npm run e2e
import { _electron } from 'playwright-core'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const exeIndex = process.argv.indexOf('--exe')
const packagedExe = exeIndex > 0 ? resolve(process.argv[exeIndex + 1]) : null
const shots = resolve('.e2e', packagedExe ? 'packaged' : 'screens')
rmSync(shots, { recursive: true, force: true })
mkdirSync(shots, { recursive: true })
const work = mkdtempSync(join(tmpdir(), 'levelup-e2e-'))
const dataDir = join(work, 'data')
const exportFile = join(work, 'export.json')

const results = []
const consoleErrors = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`)
}

const pad = (n) => String(n).padStart(2, '0')
const dayFromNow = (days) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d
}
const typed = (d) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

let app
let page

async function launch() {
  const env = { ...process.env, LEVELUP_DATA_DIR: dataDir }
  delete env.ELECTRON_RUN_AS_NODE
  delete env.VITE_DEV_SERVER_URL
  app = await _electron.launch(
    packagedExe ? { executablePath: packagedExe, args: [], env } : { executablePath: require('electron'), args: ['.'], env },
  )
  // Notifications are recorded instead of being shown on the real desktop.
  await app.evaluate(({ Notification }) => {
    globalThis.shownNotifications = []
    Notification.prototype.show = function show() {
      globalThis.shownNotifications.push({ title: this.title, body: this.body })
    }
  })
  // Errors logged by the main process would otherwise be invisible here.
  app.process().stderr?.on('data', (d) => {
    const text = String(d).trim()
    if (text && !/Debugger|devtools/i.test(text)) console.log('[main]', text.slice(0, 300))
  })
  page = await app.firstWindow()
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()))
  page.on('pageerror', (e) => consoleErrors.push(String(e)))
  // The test window ignores the physical mouse, so an accidental click cannot disturb the run.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setIgnoreMouseEvents(true))
  await resize(1366, 860)
}

async function resize(width, height) {
  await app.evaluate(({ BrowserWindow }, size) => {
    const win = BrowserWindow.getAllWindows()[0]
    if (win.isMaximized()) win.unmaximize()
    win.setContentSize(size[0], size[1])
  }, [width, height])
  await page.waitForTimeout(400)
  return page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`)
}

const load = () => page.evaluate(() => window.levelup.load().then((r) => r.data))
const dialog = () => page.locator('dialog[open]').last()
const button = (name, scope = page) => scope.getByRole('button', { name, exact: true }).first()
const field = (name, scope = dialog()) => scope.getByLabel(name, { exact: true }).first()
const nav = (name) => page.locator('.sidebar').getByRole('button', { name, exact: true }).click()
const shot = async (name) => {
  await page.evaluate(() => document.querySelectorAll('.toast').forEach((t) => (t.style.visibility = 'hidden')))
  await page.screenshot({ path: join(shots, `${name}.png`) })
  await page.evaluate(() => document.querySelectorAll('.toast').forEach((t) => (t.style.visibility = '')))
}
const closeToasts = async () => {
  for (const close of await page.locator('.toast .icon-btn').all()) await close.click().catch(() => {})
}
const confirmIfAsked = async (name) => {
  const confirm = page.locator('dialog.modal-small[open]').getByRole('button', { name, exact: true })
  if (await confirm.isVisible({ timeout: 800 }).catch(() => false)) await confirm.click()
}
const setField = async (locator, value) => {
  await locator.fill(value)
  await locator.press('Tab')
}
const settle = () => page.waitForTimeout(350)

/** Controls without an accessible name, and sideways page overflow. */
const audit = () =>
  page.evaluate(() => {
    const visible = (el) => el.getClientRects().length > 0
    const nameless = [...document.querySelectorAll('button, input, select, textarea')].filter(visible).filter((el) => {
      const labelled = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.labels?.length
      return !labelled && !(el.tagName === 'BUTTON' && el.textContent.trim())
    })
    const main = document.querySelector('.main')
    const sidebar = document.querySelector('.sidebar')?.getBoundingClientRect()
    const content = main?.getBoundingClientRect()
    return {
      nameless: nameless.map((el) => el.outerHTML.slice(0, 90)),
      overflow: main ? main.scrollWidth - main.clientWidth : 0,
      overlap: sidebar && content ? sidebar.right - content.left : 0,
      emoji: /\p{Extended_Pictographic}/u.test(document.body.innerText),
    }
  })

async function run() {
  await launch()

  // ---------- First launch and guided setup ----------
  await page.getByRole('heading', { name: 'Bienvenue dans LEVEL UP' }).waitFor({ timeout: 20000 }).catch(async () => {
    await button('Français').click()
  })
  check('application opens on the guided setup', await page.locator('.onboarding').isVisible())
  await button('Français').click()
  await settle()
  await shot('01-onboarding-welcome')
  await button('Commencer').click()
  await page.getByRole('radio', { name: 'Sombre', exact: true }).click({ force: true })
  await settle()
  check('theme choice applies at once', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark')
  await button('Continuer').click()

  await page.getByRole('radio', { name: 'Un simple bloc d’école' }).click({ force: true })
  await page.locator('.usual-week .btn', { hasText: 'Un simple bloc d’école' }).click()
  await button('Enregistrer', page.locator('.usual-week')).click()
  await settle()
  await setField(field('Trajet aller (min)', page), '20')
  await settle()
  await setField(field('Trajet retour (min)', page), '20')
  await settle()
  await setField(field('Début des cours', page), '8h')
  await settle()
  await setField(field('Fin des cours', page), '7h')
  check('an impossible time range shows a clear message', await page.getByText('La fin doit être après le début.').isVisible())
  await setField(field('Fin des cours', page), '16h30')
  await settle()
  await setField(field('Heure de lever', page), '6h45')
  await settle()
  // Typing a start time then moving on must not rebuild the row and lose the cursor.
  await field('Début des cours', page).fill('08:10')
  await page.keyboard.press('Tab')
  await settle()
  const focused = await page.evaluate(() => document.activeElement?.closest('.field')?.querySelector('label')?.textContent ?? document.activeElement?.tagName)
  check('autosave keeps the keyboard cursor on the next field', focused === 'Fin des cours', focused)
  await setField(field('Début des cours', page), '08:00')
  await settle()
  await page.locator('.duplicate-box summary').click()
  for (const day of ['Mardi', 'Jeudi', 'Vendredi']) await page.getByRole('checkbox', { name: day, exact: true }).click({ force: true })
  await button('Copier vers ces jours', page.locator('.duplicate-box')).click()
  await button('Copier vers ces jours', dialog()).click()
  await settle()
  let data = await load()
  const schoolDays = data.events.filter((e) => e.kind === 'school').flatMap((e) => e.recurrence?.weekdays ?? []).sort()
  check('school block saved and typical day copied', schoolDays.join() === '1,2,4,5' && data.settings.week['5'].wake === '06:45', schoolDays.join())
  await shot('02-onboarding-week')
  await button('Continuer').click()

  await button('Ajouter une activité').click()
  await field('Titre').fill('Judo (test)')
  await setField(field('Début'), '17h30')
  await setField(field('Fin'), '18h30')
  await button('Enregistrer', dialog()).click()
  await confirmIfAsked('Enregistrer quand même')
  await settle()
  check('fixed activity created during setup', (await load()).events.some((e) => e.title === 'Judo (test)' && e.recurrence))
  await button('Continuer').click()
  await shot('03-onboarding-preferences')
  await button('Continuer').click()
  await shot('04-onboarding-summary')
  await button('Terminer').click()
  await page.locator('.sidebar').waitFor()
  await closeToasts()
  data = await load()
  check('setup finishes without inventing data', data.settings.onboardingDone && data.tasks.length === 0 && data.habits.length === 0)
  await shot('05-home-first-use')

  // ---------- Task: add, edit, delete ----------
  await button('Ajouter un devoir').click()
  await field('Titre').fill('Devoir de vérification')
  await setField(field('Échéance'), typed(dayFromNow(3)))
  await setField(field('Durée estimée (min)'), '60')
  await button('Enregistrer', dialog()).click()
  await settle()
  data = await load()
  check('task is added', data.tasks.length === 1 && data.tasks[0].dueDate === iso(dayFromNow(3)) && data.tasks[0].estimatedMin === 60)

  await nav('Tâches')
  await button('Modifier — Devoir de vérification').click()
  await field('Titre').fill('Devoir de vérification modifié')
  await setField(field('Échéance'), 'pas une date')
  await button('Enregistrer', dialog()).click()
  check('an unreadable date is refused instead of saving the old one', await dialog().getByText('Date non reconnue').first().isVisible())
  await setField(field('Échéance'), typed(dayFromNow(4)))
  await button('Enregistrer', dialog()).click()
  await settle()
  data = await load()
  check('task is edited', data.tasks[0].title === 'Devoir de vérification modifié' && data.tasks[0].dueDate === iso(dayFromNow(4)))

  await button('Supprimer — Devoir de vérification modifié').click()
  check('deleting asks for confirmation', await dialog().getByText('Supprimer cette tâche ?').isVisible())
  await page.keyboard.press('Escape')
  await settle()
  check('Escape cancels the deletion', (await load()).tasks.length === 1)
  await button('Supprimer — Devoir de vérification modifié').click()
  await button('Supprimer', dialog()).click()
  await settle()
  check('task is deleted', (await load()).tasks.length === 0)
  await button('Annuler l’action', page.locator('.toasts')).click()
  await settle()
  check('deletion can be undone', (await load()).tasks.length === 1)
  await closeToasts()

  // ---------- School event ----------
  await nav('Planning')
  await button('Ajouter un événement').click()
  await field('Type').selectOption('course')
  await field('Titre').fill('Cours de vérification')
  await setField(field('Date'), typed(dayFromNow(5)))
  await setField(field('Début'), '10:00')
  await setField(field('Fin'), '11:00')
  await button('Enregistrer', dialog()).click()
  await confirmIfAsked('Enregistrer quand même')
  await settle()
  data = await load()
  check('school lesson is created', data.events.some((e) => e.title === 'Cours de vérification' && e.kind === 'course' && e.date === iso(dayFromNow(5))))

  await button('Ajouter un événement').click()
  await field('Titre').fill('Chevauchement de test')
  await setField(field('Date'), typed(dayFromNow(5)))
  await setField(field('Début'), '10:30')
  await setField(field('Fin'), '11:30')
  await button('Enregistrer', dialog()).click()
  const warned = await page.getByText('Cet horaire chevauche autre chose').isVisible({ timeout: 2000 }).catch(() => false)
  check('overlap is signalled before saving', warned)
  await button('Annuler', dialog()).click()
  await settle()
  await button('Annuler', dialog()).click()
  check('refused overlap is not saved', !(await load()).events.some((e) => e.title === 'Chevauchement de test'))

  // ---------- Drag and drop, week reuse, exam revision ----------
  await nav('Planning')
  await setField(page.getByLabel('Début de la période', { exact: true }), typed(dayFromNow(5)))
  await settle()
  const block = page.locator('.block', { hasText: 'Cours de vérification' }).first()
  await block.scrollIntoViewIfNeeded()
  const box = await block.boundingBox()
  const column = block.locator('xpath=ancestor::div[contains(@class,"timegrid-col")]')
  const columnBox = await column.boundingBox()
  // Two hours later in the same day (56 px per hour).
  await block.dragTo(column, { sourcePosition: { x: 12, y: 6 }, targetPosition: { x: 12, y: box.y - columnBox.y + 6 + 112 } })
  await confirmIfAsked('Déplacer quand même')
  await settle()
  const moved = (await load()).events.find((e) => e.title === 'Cours de vérification')
  check('an event can be moved by drag and drop', moved.start === '12:00' && moved.end === '13:00', `${moved.start}-${moved.end}`)
  await closeToasts()

  await button('Réutiliser une semaine').click()
  await setField(field('Semaine à reprendre (premier jour)'), typed(dayFromNow(5)))
  await setField(field('Semaine de destination (premier jour)'), typed(dayFromNow(19)))
  await settle()
  await button('Copier', dialog()).click()
  await settle()
  check('a week can be reused', (await load()).events.some((e) => e.title === 'Cours de vérification' && e.date === iso(dayFromNow(19))))
  await closeToasts()

  await nav('École')
  await page.getByRole('tab', { name: 'Contrôles', exact: true }).click()
  await button('Ajouter un contrôle').click()
  await field('Intitulé').fill('Contrôle de vérification')
  await setField(field('Date du contrôle'), typed(dayFromNow(8)))
  for (const topic of ['Sujet A', 'Sujet B']) {
    await field('Sujet').fill(topic)
    await button('Ajouter un sujet', dialog()).click()
  }
  await button('Proposer des révisions', dialog()).click()
  await settle()
  await dialog().getByRole('button', { name: /^Créer \d+ sessions?$/ }).click()
  await settle()
  const revisions = (await load()).tasks.filter((x) => x.examId)
  check('revision sessions are spread over several days before the test', revisions.length === 4 && new Set(revisions.map((x) => x.preferredDate)).size === 4 && revisions.every((x) => x.preferredDate < iso(dayFromNow(8))), revisions.map((x) => x.preferredDate).join())
  // Keep the single-task assumptions of the following checks.
  await page.evaluate(async () => {
    const { data } = await window.levelup.load()
    await window.levelup.commit({ remove: { tasks: data.tasks.filter((x) => x.examId).map((x) => x.id), exams: data.exams.map((x) => x.id) } })
  })
  await page.reload()
  await page.locator('.sidebar').waitFor()
  await closeToasts()

  // ---------- Sample data and generator ----------
  await nav('Paramètres')
  await button('Charger les exemples').click()
  await settle()
  data = await load()
  check('sample data is clearly labelled', data.tasks.filter((x) => x.demo).length > 0 && data.tasks.filter((x) => x.demo).every((x) => x.title.startsWith('[Exemple]')))
  await closeToasts()

  await nav('Planning')
  await button('Générer une proposition').click()
  await button('Voir la proposition', dialog()).click()
  await settle()
  await shot('06-generator-proposal')
  const slots = await page.locator('.proposal-row').count()
  check('generator shows a proposal before saving anything', slots > 0 && (await load()).events.every((e) => e.origin !== 'generator'), `${slots} slots`)
  const before = await page.locator('.proposal-row').allInnerTexts()
  await button('Régénérer', dialog()).click()
  await settle()
  check('regenerate offers another arrangement', JSON.stringify(before) !== JSON.stringify(await page.locator('.proposal-row').allInnerTexts()))

  const firstStart = page.locator('.proposal-row').first().getByLabel('Début', { exact: true })
  await setField(firstStart, '03:00')
  await settle()
  check('a slot moved into sleep time blocks acceptance', (await dialog().getByText('Ce créneau tombe pendant le sommeil.').isVisible()) && (await button('Accepter la proposition', dialog()).isDisabled()))
  await button('Changer les options', dialog()).click()
  await button('Voir la proposition', dialog()).click()
  await settle()
  const events0 = (await load()).events.length
  await button('Accepter la proposition', dialog()).click()
  await settle()
  data = await load()
  const generated = data.events.filter((e) => e.origin === 'generator')
  check('accepted sessions are saved and marked as generated', generated.length > 0 && data.plans.length === 1, `${generated.length} sessions`)
  await shot('07-planning-after-generation')
  await button('Annuler la dernière génération', page.locator('.plan-banner')).click()
  await button('Annuler la dernière génération', dialog()).click()
  await settle()
  data = await load()
  check('the generation can be undone', data.events.length === events0 && data.plans[0].undone)
  await button('Générer une proposition').click()
  await button('Voir la proposition', dialog()).click()
  await button('Accepter la proposition', dialog()).click()
  await settle()
  await closeToasts()

  // ---------- Habit, note, workout journal ----------
  await nav('Habitudes')
  await button('Nouvelle habitude').click()
  await field('Nom').fill('Habitude de vérification')
  await button('Enregistrer', dialog()).click()
  await settle()
  const card = page.locator('.habit-card', { hasText: 'Habitude de vérification' })
  await button('Accompli', card).click()
  await settle()
  data = await load()
  const habitId = data.habits.find((h) => h.title === 'Habitude de vérification')?.id
  check('habit is created and marked done', data.habitLogs.some((l) => l.habitId === habitId && l.status === 'done'))

  await nav('Notes')
  await button('Nouvelle note').click()
  await button('Ma prochaine petite étape', dialog()).click()
  await button('Enregistrer', dialog()).click()
  await settle()
  check('note is created from a template', (await load()).notes.some((n) => n.body.includes('Ma prochaine petite étape')))

  await button('Nouvelle note').click()
  await field('Contenu').fill('Texte long à ne pas perdre')
  await page.keyboard.press('Escape')
  await settle()
  const asked = await page.getByText('Abandonner les modifications ?').isVisible()
  if (asked) await button('Annuler', dialog()).click()
  await settle()
  const preserved = (await page.getByLabel('Contenu', { exact: true }).inputValue().catch(() => '')) === 'Texte long à ne pas perdre'
  check('Escape never throws away a note without asking', asked && preserved, `asked=${asked}, preserved=${preserved}`)
  if (preserved) {
    await page.keyboard.press('Escape')
    await button('Abandonner', dialog()).click()
  }
  await settle()

  await nav('Tâches')
  await button('Modifier — Devoir de vérification modifié').click()
  const quickBefore = await dialog().locator('.quick-actions button').count()
  await field('Titre').fill('Titre pas encore enregistré')
  const quickAfter = await dialog().locator('.quick-actions button').count()
  check('quick actions never discard unsaved edits', quickBefore > 0 && quickAfter === 0, `${quickBefore} -> ${quickAfter}`)
  await button('Annuler', dialog()).click()
  await confirmIfAsked('Abandonner')
  await settle()

  await nav('Entraînement')
  await button('Noter cette séance').click()
  await page.getByRole('radio', { name: 'Interrompue' }).click({ force: true })
  check('an interrupted session shows the pain advice', await dialog().getByText('parles-en à un parent', { exact: false }).isVisible())
  await field('Effort ressenti').selectOption('2')
  await button('Enregistrer', dialog()).click()
  await settle()
  check('workout is added to the journal', (await load()).workoutLogs.some((l) => l.status === 'interrupted' && l.effort === 2))
  await closeToasts()

  // ---------- Visual pass: every screen, dark then light ----------
  const routes = [['Accueil', 'home'], ['Planning', 'planning'], ['Calendrier', 'calendar'], ['Tâches', 'tasks'], ['École', 'school'], ['Entraînement', 'training'], ['Habitudes', 'habits'], ['Notes', 'notes'], ['Progression', 'progress'], ['Paramètres', 'settings']]
  const problems = { nameless: [], overflow: [], overlap: [], emoji: [] }
  const inspect = async (label) => {
    const report = await audit()
    if (report.nameless.length) problems.nameless.push(`${label}: ${report.nameless[0]}`)
    if (report.overflow > 1) problems.overflow.push(`${label}: ${report.overflow}px`)
    if (report.overlap > 1) problems.overlap.push(label)
    if (report.emoji) problems.emoji.push(label)
  }
  for (const [name, id] of routes) {
    await nav(name)
    await settle()
    await inspect(`dark ${id}`)
    await shot(`10-dark-${id}`)
  }
  await nav('Paramètres')
  await page.getByRole('radio', { name: 'Clair', exact: true }).click({ force: true })
  await settle()
  for (const [name, id] of routes) {
    await nav(name)
    await settle()
    await inspect(`light ${id}`)
    await shot(`11-light-${id}`)
  }
  const smallSize = await resize(760, 560)
  check('the window really shrinks to the minimum size', smallSize === '760x560', smallSize)
  for (const [name, id] of routes) {
    await nav(name)
    await settle()
    await inspect(`small ${id}`)
    await shot(`12-small-${id}`)
  }
  await resize(1366, 860)
  await nav('Progression')
  await page.locator('.chart-grid').scrollIntoViewIfNeeded()
  await page.locator('.main').evaluate((el) => (el.scrollTop = el.querySelector('.chart-grid').offsetTop - 20))
  await page.locator('.bars-plot li').nth(7).hover()
  await settle()
  await shot('16-progress-charts')
  await nav('Accueil')
  await page.evaluate(() => { window.location.hash = '/planning' })
  await settle()
  await page.getByRole('button', { name: 'Semaine', exact: true }).first().isVisible().catch(() => false)
  await button('Période suivante').click()
  await settle()
  await page.locator('.main').evaluate((el) => (el.scrollTop = el.querySelector('.timegrid-scroll').offsetTop - 10))
  await shot('17-planning-next-week')
  check('every visible control has an accessible name', !problems.nameless.length, problems.nameless.slice(0, 3).join(' | '))
  check('no screen scrolls sideways (including 760×560)', !problems.overflow.length, problems.overflow.join(' | '))
  check('navigation never covers the content', !problems.overlap.length, problems.overlap.join(' | '))
  check('no emoji on any screen', !problems.emoji.length, problems.emoji.join(' | '))

  // ---------- Contrast of the theme colours, for every accent ----------
  const contrast = await page.evaluate(() => {
    const root = document.documentElement
    const saved = { ...root.dataset }
    const probe = document.createElement('canvas').getContext('2d')
    const rgb = (value) => {
      probe.fillStyle = value
      const hex = probe.fillStyle
      return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    }
    const lum = (value) => rgb(value).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0)
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
    const text = [['--text', '--bg'], ['--text', '--surface'], ['--text-2', '--surface'], ['--text-3', '--surface'], ['--text-3', '--bg'], ['--text-3', '--surface-2'], ['--on-accent', '--accent'], ['--on-accent', '--accent-hover'], ['--accent-text', '--surface'], ['--accent-text', '--accent-soft'], ['--text', '--accent-soft'], ['--danger', '--surface'], ['--warn', '--warn-soft'], ['--ok', '--ok-soft'], ['--danger', '--danger-soft']]
    const graphics = [['--control-line', '--surface'], ['--chart', '--surface'], ['--accent-text', '--bg']]
    const failures = []
    for (const theme of ['light', 'dark']) {
      for (const accent of ['orange', 'blue', 'green', 'violet', 'teal']) {
        root.dataset.theme = theme
        root.dataset.accent = accent
        const value = (name) => getComputedStyle(root).getPropertyValue(name).trim()
        for (const [pairs, min] of [[text, 4.5], [graphics, 3]]) {
          for (const [fg, bg] of pairs) {
            const r = ratio(value(fg), value(bg))
            if (r < min) failures.push(`${theme}/${accent} ${fg} on ${bg} = ${r.toFixed(2)}`)
          }
        }
        const danger = ratio('#ffffff', value('--danger-fill'))
        if (danger < 4.5) failures.push(`${theme} white on --danger-fill = ${danger.toFixed(2)}`)
      }
    }
    root.dataset.theme = saved.theme
    root.dataset.accent = saved.accent
    return [...new Set(failures)]
  })
  check('theme colours meet contrast targets (text 4.5:1, graphics 3:1)', !contrast.length, contrast.slice(0, 8).join(' | '))

  // ---------- Language ----------
  await nav('Paramètres')
  const countBefore = (await load()).tasks.length
  await page.getByRole('radio', { name: 'English', exact: true }).click({ force: true })
  await settle()
  const labels = await page.locator('.sidebar .nav-label').allTextContents()
  check('interface switches to English without losing data', labels.join() === 'Home,Planner,Calendar,Tasks,School,Training,Habits,Notes,Progress,Settings' && (await load()).tasks.length === countBefore)
  // Remove user-typed and sample content from the page text, then look for French interface words.
  const french = /\b(Accueil|Ajouter|Aujourd|Paramètres|Tâche|Semaine|Devoir|Enregistrer|Supprimer|Annuler|Aucun|Séance|Échéance|lundi|mardi|janvier|décembre)\b/i
  const leaks = []
  for (const [, id] of routes) {
    await page.evaluate((route) => { window.location.hash = `/${route}` }, id)
    await settle()
    const owned = await load()
    const userTexts = [...owned.tasks, ...owned.events, ...owned.exams, ...owned.habits, ...owned.notes, ...owned.workoutLogs, ...owned.subjects].flatMap((x) => [x.title, x.name, x.body, ...(x.topics?.map((p) => p.title) ?? []), ...(x.subtasks?.map((p) => p.title) ?? [])]).filter(Boolean).sort((a, b) => b.length - a.length)
    let text = await page.locator('.main').evaluate((el) => el.innerText + ' ' + [...el.querySelectorAll('[aria-label],[title]')].map((n) => `${n.getAttribute('aria-label') ?? ''} ${n.getAttribute('title') ?? ''}`).join(' '))
    for (const value of userTexts) for (const line of value.split('\n')) if (line.trim()) text = text.split(line.trim()).join(' ').split(line.trim().slice(0, 40)).join(' ')
    const found = french.exec(text)
    if (found) leaks.push(`${id}: "${text.slice(Math.max(0, found.index - 30), found.index + 30).replace(/\s+/g, ' ')}"`)
    await shot(`13-english-${id}`)
  }
  check('no French interface text remains in English mode', !leaks.length, leaks.slice(0, 4).join(' | '))

  // ---------- Export, import, backup (temporary files) ----------
  await nav('Settings')
  await app.evaluate(({ dialog }, file) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: file })
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] })
  }, exportFile)
  await button('Export my data').click()
  await settle()
  const exported = existsSync(exportFile) ? JSON.parse(readFileSync(exportFile, 'utf8')) : null
  const snapshot = await load()
  check('export writes a readable JSON file with all records', exported?.format === 'levelup-export' && exported.data.tasks.length === snapshot.tasks.length && exported.data.events.length === snapshot.events.length)

  await button('Remove samples').click()
  await settle()
  check('sample data can be removed without touching own entries', (await load()).tasks.every((x) => !x.demo) && (await load()).tasks.length === 1)
  await closeToasts()
  await button('Choose a file to import').click()
  await page.getByText('Preview before replacing').waitFor()
  await shot('14-import-preview')
  check('import shows a preview before replacing', (await load()).tasks.length === 1)
  await button('Replace my data', dialog()).click()
  await settle()
  const restored = await load()
  check('import restores exactly what was exported', JSON.stringify(restored.tasks) === JSON.stringify(snapshot.tasks) && JSON.stringify(restored.events) === JSON.stringify(snapshot.events) && JSON.stringify(restored.habitLogs) === JSON.stringify(snapshot.habitLogs))

  writeFileSync(exportFile, '{"format":"levelup-export","formatVersion":1,"data":{"tasks":[{"id":"x"}]}}')
  await button('Choose a file to import').click()
  await settle()
  check('an invalid file is refused with an explanation and changes nothing', (await page.getByText('Some data in the file is not valid. Nothing was changed.').isVisible()) && JSON.stringify((await load()).tasks) === JSON.stringify(snapshot.tasks))

  await button('Back up now').click()
  await settle()
  const backups = await page.evaluate(() => window.levelup.listBackups())
  check('backups: automatic, manual and before-import copies exist', ['auto', 'manual', 'before-import'].every((kind) => backups.some((b) => b.kind === kind)), backups.map((b) => b.kind).join())

  // ---------- Reminders reach the app ----------
  const now = new Date()
  const due = `${pad(now.getHours())}:${pad(now.getMinutes())}`
  const commitResult = await page.evaluate(async ([today, time]) => {
    const { data } = await window.levelup.load()
    const task = { ...data.tasks[0], status: 'todo', completedAt: null, completedDate: null, reminder: { date: today, time } }
    return window.levelup.commit({ put: { tasks: [task] }, settings: { ...data.settings, notifications: { ...data.settings.notifications, enabled: true, quietEnabled: false } } })
  }, [iso(now), due])
  check('reminder settings are saved', commitResult.ok, commitResult.message ?? '')
  const look = async () => {
    const s = (await load()).settings
    return [s.language, s.theme, s.accent, s.notifications.enabled].join()
  }
  const lookBefore = await look()
  const reminderToast = page.locator('.toast', { hasText: 'Task reminder' })
  const appeared = await reminderToast.first().waitFor({ timeout: 40_000 }).then(() => true, () => false)
  // A reminder must still be readable by someone who was looking elsewhere when it arrived.
  await page.waitForTimeout(9_000)
  const stillThere = await reminderToast.count()
  const lookAfter = await look()
  check('the test window was left alone during the wait (do not click in it)', lookBefore === lookAfter, `${lookBefore} -> ${lookAfter}`)
  const shown = await app.evaluate(() => globalThis.shownNotifications)
  check('the scheduler sends a due reminder once to Windows', shown.filter((n) => n.title === 'Task reminder').length === 1, JSON.stringify(shown.map((n) => n.title)))
  check('the in-app reminder appears and stays until dismissed', appeared && stillThere === 1, `appeared=${appeared}, after 9 s=${stillThere}`)

  // ---------- Network, restart, delete everything ----------
  if (packagedExe) {
    const blocked = await page.evaluate(() => fetch('https://example.com').then(() => false, () => true))
    check('the installed app cannot reach the network', blocked)
    consoleErrors.splice(0, consoleErrors.length, ...consoleErrors.filter((e) => !e.includes('example.com')))
  }
  // A failed write must be explained inside the open form, without losing what was typed.
  // (The restart that follows brings the real save handler back.)
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('levelup:commit')
    ipcMain.handle('levelup:commit', () => ({ ok: false, message: 'disk full (simulated)' }))
  })
  await nav('Tasks')
  await closeToasts()
  const tasksBefore = JSON.stringify((await load()).tasks)
  await button('New task').click()
  await field('Title').fill('Never saved')
  await button('Save', dialog()).click()
  await settle()
  const explained = await dialog().getByRole('alert').filter({ hasText: 'Saving failed. Nothing was changed.' }).isVisible()
  const kept = (await field('Title').inputValue()) === 'Never saved'
  check('a failed save is explained in the form and keeps the input', explained && kept && JSON.stringify((await load()).tasks) === tasksBefore, `explained=${explained}, kept=${kept}`)
  await shot('18-save-error')
  await button('Cancel', dialog()).click()

  const countTasks = (await load()).tasks.length
  await app.close()
  await launch()
  await page.locator('.sidebar').waitFor()
  check('data survives a restart', (await load()).tasks.length === countTasks && (await load()).settings.language === 'en')

  await nav('Settings')
  await button('Delete all my data…').click()
  check('full deletion is locked until the word is typed', await button('Delete permanently', dialog()).isDisabled())
  await field('To confirm, type DELETE').fill('DELETE')
  await dialog().getByRole('checkbox', { name: 'Also delete every backup' }).click()
  await shot('15-delete-all')
  await button('Delete permanently', dialog()).click()
  await page.locator('.onboarding').waitFor()
  data = await load()
  const left = await page.evaluate(() => window.levelup.listBackups())
  check('all data and backups are deleted', data.tasks.length === 0 && data.events.length === 0 && data.notes.length === 0 && left.length === 0)

  check('no error in the interface console', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
}

try {
  await run()
} catch (error) {
  check('scenario ran to the end', false, String(error).split('\n').slice(0, 6).join(' / '))
  if (page) await page.screenshot({ path: join(shots, 'failure.png') }).catch(() => {})
  if (consoleErrors.length) console.log('Console errors:', consoleErrors.slice(0, 5))
} finally {
  await app?.close().catch(() => {})
  rmSync(work, { recursive: true, force: true })
}

const failed = results.filter((r) => !r.ok).length
console.log(`\n${results.length - failed} passed, ${failed} failed. Screenshots: ${shots}`)
process.exit(failed ? 1 : 0)
