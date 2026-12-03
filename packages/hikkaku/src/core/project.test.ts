import { describe, expect, test } from 'vite-plus/test'
import { svg } from '../assets/helpers'
import { whenFlagClicked } from '../blocks/events'
import { say } from '../blocks/looks'
import { moveSteps } from '../blocks/motion'
import {
  __unstable_getBuildTarget,
  PENGUINMOD_PLATFORM,
  PENGUINMOD_VM_VERSION,
  Project,
} from './project'

describe('core/project', () => {
  test('creates stage/sprite and exports scratch project', () => {
    const project = new Project()
    const sprite = project.createSprite('Cat', { x: 10, y: 20, size: 80 })

    project.stage.run(() => {
      whenFlagClicked(() => {
        say('hello')
      })
    })
    sprite.run(() => {
      moveSteps(10)
    })

    const json = project.toScratch()
    expect(json.targets).toHaveLength(2)
    expect(json.meta.semver).toBe('3.0.0')
  })

  test('supports variables, lists and assets', () => {
    const project = new Project()
    const stage = project.stage
    const bytes = new Uint8Array([1, 2, 3])

    const variable = stage.createVariable('score', 0, {
      monitor: { mode: 'default' },
    })
    const list = stage.createList('items', ['a'], {
      monitor: {},
    })
    stage.addCostume({ ...svg('costume-1'), _data: bytes })
    stage.addSound({
      name: 's',
      assetId: 'snd',
      dataFormat: 'wav',
      _data: bytes,
    })

    const projectJson = project.toScratch() as unknown as {
      monitors: unknown[]
    }
    expect(variable.id).toBeTruthy()
    expect(list.id).toBeTruthy()
    expect(projectJson.monitors.length).toBe(2)
    expect(project.getAdditionalAssets().size).toBe(2)
  })

  test('exposes current build target inside run', () => {
    const project = new Project()
    const stage = project.stage

    stage.run(() => {
      const target = __unstable_getBuildTarget()
      expect(target).toBe(stage)
    })

    expect(__unstable_getBuildTarget()).toBeNull()
  })
})

describe('core/project (penguinmod target)', () => {
  type PenguinJson = {
    meta: Record<string, unknown>
    extensions: string[]
    extensionURLs?: Record<string, string>
    extensionsData?: Record<string, unknown>
  }
  const toJson = (project: Project) =>
    project.toScratch() as unknown as PenguinJson

  test('emits meta.vm and meta.platform for penguinmod', () => {
    const project = new Project({ target: 'penguinmod' })
    expect(project.targetPlatform).toBe('penguinmod')
    const json = toJson(project)
    expect(json.meta.semver).toBe('3.0.0')
    expect(json.meta.vm).toBe(PENGUINMOD_VM_VERSION)
    expect(json.meta.vm).toBe('0.2.0')
    expect(json.meta.platform).toEqual({ ...PENGUINMOD_PLATFORM })
    expect(json.meta.platform).toEqual({
      name: 'PenguinMod',
      url: 'https://penguinmod.com/',
      version: 'stable',
    })
  })

  test('emits empty extension tables by default', () => {
    const json = toJson(new Project({ target: 'penguinmod' }))
    expect(json.extensionURLs).toEqual({})
    expect(json.extensionsData).toEqual({})
    expect(json.extensions).toEqual([])
  })

  test('serializes constructor extensionURLs / extensionsData options', () => {
    const project = new Project({
      target: 'penguinmod',
      extensionURLs: { extA: 'https://example.com/a.js' },
      extensionsData: { extA: { volume: 3 } },
    })
    const json = toJson(project)
    expect(json.extensionURLs).toEqual({
      extA: 'https://example.com/a.js',
    })
    expect(json.extensionsData).toEqual({ extA: { volume: 3 } })
  })

  test('registerExtension stores url/data and lists the id once, sorted', () => {
    const project = new Project({ target: 'penguinmod' })
    project.registerExtension('zeta', 'https://example.com/z.js', [1, 2])
    project.registerExtension('alpha')
    project.registerExtension('zeta', 'https://example.com/z2.js')
    const json = toJson(project)
    expect(json.extensions).toEqual(['alpha', 'zeta'])
    // second registration overwrites the URL; data from the first is kept
    expect(json.extensionURLs).toEqual({
      zeta: 'https://example.com/z2.js',
    })
    expect(json.extensionsData).toEqual({ zeta: [1, 2] })
  })

  test('registerExtension without url/data adds no table entries', () => {
    const project = new Project({ target: 'penguinmod' })
    project.registerExtension('bare')
    const json = toJson(project)
    expect(json.extensions).toEqual(['bare'])
    expect(json.extensionURLs).toEqual({})
    expect(json.extensionsData).toEqual({})
  })

  test('scratch target emits none of the penguinmod fields', () => {
    const project = new Project()
    project.registerExtension('extA', 'https://example.com/a.js', { x: 1 })
    const json = toJson(project)
    expect(json.meta.vm).toBeUndefined()
    expect(json.meta.platform).toBeUndefined()
    expect(json.extensionURLs).toBeUndefined()
    expect(json.extensionsData).toBeUndefined()
    // the id itself is still listed as an extension for scratch
    expect(json.extensions).toEqual(['extA'])
  })

  test('serialized tables are copies, not live references', () => {
    const project = new Project({
      target: 'penguinmod',
      extensionURLs: { extA: 'https://example.com/a.js' },
    })
    const first = toJson(project)
    if (first.extensionURLs) {
      first.extensionURLs.extB = 'https://example.com/b.js'
    }
    const second = toJson(project)
    expect(second.extensionURLs).toEqual({
      extA: 'https://example.com/a.js',
    })
  })

  test('penguinmod project still serializes targets and blocks', () => {
    const project = new Project({ target: 'penguinmod' })
    project.stage.run(() => {
      whenFlagClicked(() => {
        say('hi')
      })
    })
    const json = project.toScratch()
    expect(json.targets).toHaveLength(1)
    const opcodes = Object.values(json.targets[0]?.blocks ?? {}).map((b) =>
      typeof b === 'object' && b !== null && 'opcode' in b ? b.opcode : '',
    )
    expect(opcodes).toContain('event_whenflagclicked')
    expect(opcodes).toContain('looks_say')
  })
})
