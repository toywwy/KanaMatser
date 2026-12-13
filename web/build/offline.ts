import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import type { Plugin } from 'vite'

export function offline(): Plugin {
  return {
    name: 'kana-offline',
    apply: 'build',
    async writeBundle(output) {
      const directory = resolve(output.dir ?? 'dist')
      const files = (await readdir(directory, { recursive: true, withFileTypes: true }))
        .filter(entry => entry.isFile() && !entry.name.startsWith('_') && entry.name !== 'sw.js')
        .map(entry => resolve(entry.parentPath, entry.name).slice(directory.length + 1).split(sep).join('/'))
        .sort()
      const digest = createHash('sha256')
      for (const file of files) digest.update(file).update(await readFile(resolve(directory, file)))
      const worker = await readFile(new URL('./service-worker.js', import.meta.url), 'utf8')
      digest.update(worker)
      const manifest = `const CACHE = 'kana-master-${digest.digest('hex').slice(0, 16)}';\nconst FILES = ${JSON.stringify(files.map(file => '/' + file))};\n`
      await writeFile(resolve(directory, 'sw.js'), manifest + worker)
    },
  }
}
