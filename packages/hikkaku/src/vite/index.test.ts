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
})
