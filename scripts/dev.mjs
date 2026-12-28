// Development mode: Vite dev server + rebuild of the Electron processes + app restart on change.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import * as esbuild from 'esbuild'
import { createServer } from 'vite'
import { electronBuildOptions, electronBundles } from './build.mjs'

const electronPath = createRequire(import.meta.url)('electron')
const server = await createServer()
await server.listen()
const url = server.resolvedUrls.local[0]

let child = null
let restarting = false
let timer = null

function launch() {
  const env = { ...process.env, VITE_DEV_SERVER_URL: url }
  delete env.ELECTRON_RUN_AS_NODE
  child = spawn(electronPath, ['.'], { stdio: 'inherit', env })
  child.on('exit', async () => {
    if (restarting) return
    await server.close()
    process.exit(0)
  })
}

function scheduleRestart() {
  if (!child) return
  clearTimeout(timer)
  timer = setTimeout(() => {
    restarting = true
    child.once('exit', () => {
      restarting = false
      launch()
    })
    child.kill()
  }, 300)
}

for (const bundle of electronBundles) {
  const context = await esbuild.context({
    ...electronBuildOptions,
    ...bundle,
    sourcemap: 'inline',
    plugins: [{ name: 'restart', setup: (b) => b.onEnd(() => scheduleRestart()) }],
  })
  await context.rebuild()
  await context.watch()
}
launch()
