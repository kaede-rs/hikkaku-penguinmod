import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'
import { pathToFileURL } from 'node:url'
import { unzipSync } from 'fflate'
import { createBuilder } from 'vite'
import { describe, expect, test } from 'vite-plus/test'
import hikkaku, { EDITOR_BASE_URLS, resolveEditor } from './index'

describe('vite/index', () => {
  test('creates vite plugins', () => {
    const plugins = hikkaku({ entry: '/tmp/project.ts' })
    expect(Array.isArray(plugins)).toBe(true)
    if (Array.isArray(plugins)) {
      expect(plugins.length).toBeGreaterThan(0)
    }
  })

  test('dev preview editor follows the output format by default', () => {
    expect(resolveEditor({ entry: '/tmp/project.ts' })).toBe('scratch')
    expect(resolveEditor({ entry: '/tmp/project.ts', format: 'sb3' })).toBe(
      'scratch',
    )
    expect(resolveEditor({ entry: '/tmp/project.ts', format: 'pmp' })).toBe(
      'penguinmod',
    )
  })

  test('explicit editor option wins over the format default', () => {
    expect(
      resolveEditor({ entry: '/tmp/project.ts', editor: 'penguinmod' }),
    ).toBe('penguinmod')
    expect(
      resolveEditor({
        entry: '/tmp/project.ts',
        format: 'pmp',
        editor: 'scratch',
      }),
    ).toBe('scratch')
  })

  test('penguinmod editor is the PenguinMod studio GUI', () => {
    expect(EDITOR_BASE_URLS.penguinmod).toBe('https://studio.penguinmod.com/')
    expect(EDITOR_BASE_URLS.scratch).toContain('scratch-gui')
  })

  test('build emits project.pmp with the penguinmod project.json', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'hikkaku-pmp-'))
    const entry = path.join(dir, 'main.ts')
    const originalCwd = process.cwd()
    await writeFile(
      path.join(dir, 'index.html'),
      '<!doctype html><html><body></body></html>',
    )
    await writeFile(
      entry,
      `import { Project } from ${JSON.stringify(
        pathToFileURL(path.resolve(import.meta.dirname, '../index.ts')).href,
      )}
const project = new Project({ target: 'penguinmod' })
export default project
`,
    )

    process.chdir(dir)
    try {
      const builder = await createBuilder({
        root: dir,
        configFile: false,
        logLevel: 'silent',
        plugins: [hikkaku({ entry, format: 'pmp' })],
      })
      await builder.buildApp()

      const pmp = await readFile(path.join(dir, 'dist/project.pmp'))
      const files = unzipSync(pmp)
      expect(Object.keys(files)).toEqual(['project.json'])
      const project = JSON.parse(
        new TextDecoder().decode(files['project.json']),
      ) as {
        meta: { vm?: string; platform?: { name?: string } }
      }
      expect(project.meta.vm).toBe('0.2.0')
      expect(project.meta.platform?.name).toBe('PenguinMod')
    } finally {
      process.chdir(originalCwd)
      await rm(dir, { recursive: true, force: true })
    }
  }, 30_000)
})
