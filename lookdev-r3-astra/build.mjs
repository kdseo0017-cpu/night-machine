import { build } from 'esbuild'
import { readFile, mkdir, writeFile } from 'node:fs/promises'

const bundle = await build({
  entryPoints: ['main.js'],
  write: false,
  bundle: true,
  format: 'iife',
  minify: true,
  target: 'es2022',
  legalComments: 'inline',
})
const html = await readFile('shell.html', 'utf8')
await mkdir('dist', { recursive: true })
await writeFile(
  'dist/index.html',
  html.replace('/* bundle */', () => bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')),
)
