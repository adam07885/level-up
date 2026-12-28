// Production build: renderer with Vite, main and preload processes with esbuild.
import * as esbuild from 'esbuild'
import { rm } from 'node:fs/promises'
import { build as viteBuild } from 'vite'

export const electronBundles = [
  { entryPoints: ['src/main/main.ts'], outfile: 'dist/main/main.cjs' },
  { entryPoints: ['src/preload/preload.ts'], outfile: 'dist/preload/preload.cjs' },
]

export const electronBuildOptions = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  external: ['electron'],
  logLevel: 'warning',
}

if (process.argv[1]?.endsWith('build.mjs')) {
  await rm('dist', { recursive: true, force: true })
  await viteBuild()
  for (const bundle of electronBundles) {
    await esbuild.build({ ...electronBuildOptions, ...bundle, minify: true })
  }
  console.log('Build complete: dist/')
}
