import { unzipSync } from 'fflate'
import { describe, expect, test } from 'vite-plus/test'
import { svg } from '../assets/helpers'
import { whenFlagClicked } from '../blocks/events'
import { say } from '../blocks/looks'
import { packProject, projectFileName } from './pack'
import { Project } from './project'

const unpackProjectJson = (data: Uint8Array) => {
  const files = unzipSync(data)
  const entry = files['project.json']
  expect(entry, 'zip contains project.json').toBeDefined()
  return {
    files,
    json: JSON.parse(new TextDecoder().decode(entry)) as Record<
      string,
      unknown
    >,
  }
}

describe('core/pack', () => {
  test('packProject(penguinmod) zips the penguinmod project.json', () => {
    const project = new Project({ target: 'penguinmod' })
    project.registerExtension('myExt', 'https://example.com/ext.js', { a: 1 })
    project.stage.run(() => {
      whenFlagClicked(() => {
        say('hi')
      })
    })
    const { json } = unpackProjectJson(packProject(project))
    expect(json).toEqual(JSON.parse(JSON.stringify(project.toScratch())))
    expect((json.meta as Record<string, unknown>).vm).toBe('0.2.0')
    expect((json.meta as Record<string, unknown>).platform).toEqual({
      name: 'PenguinMod',
      url: 'https://penguinmod.com/',
      version: 'stable',
    })
    expect(json.extensionURLs).toEqual({
      myExt: 'https://example.com/ext.js',
    })
    expect(json.extensionsData).toEqual({ myExt: { a: 1 } })
    expect(json.extensions).toContain('myExt')
  })

  test('packProject(scratch) zips a project.json without penguinmod fields', () => {
    const project = new Project()
    const { json } = unpackProjectJson(packProject(project))
    expect(json.extensionURLs).toBeUndefined()
    expect((json.meta as Record<string, unknown>).platform).toBeUndefined()
  })

  test('packProject includes costume/sound asset files', () => {
    const project = new Project({ target: 'penguinmod' })
    const bytes = new Uint8Array([9, 8, 7])
    const costume = svg('costume-1')
    project.stage.addCostume({ ...costume, _data: bytes })
    project.stage.addSound({
      name: 's',
      assetId: 'snd',
      dataFormat: 'wav',
      _data: bytes,
    })
    const { files } = unpackProjectJson(packProject(project))
    expect(files[`${costume.assetId}.${costume.dataFormat}`]).toEqual(bytes)
    expect(files['snd.wav']).toEqual(bytes)
  })

  test('projectFileName resolves from format or project target', () => {
    expect(projectFileName('pmp')).toBe('project.pmp')
    expect(projectFileName('sb3')).toBe('project.sb3')
    expect(projectFileName(new Project({ target: 'penguinmod' }))).toBe(
      'project.pmp',
    )
    expect(projectFileName(new Project())).toBe('project.sb3')
  })
})
