import { describe, expect, test } from 'vite-plus/test'
import { createBlocks } from '../core/composer'
import { packProject } from '../core/pack'
import { Project } from '../core/project'
import { whenFlagClicked } from './events'
import { say } from './looks'
import {
  constrainNumber,
  continueLoop,
  decrementCounter,
  exitLoop,
  greaterOrEquals,
  join3,
  lerp,
  lessOrEquals,
  listIsEmpty,
  moveStepsBack,
  newLine,
  notEquals,
  pointTowardsXY,
  power,
  randomBoolean,
  repeatForSeconds,
  replaceAll,
  reverseList,
  substring,
  turnAround,
  waitSecondsOrUntil,
  waitTick,
  xor,
} from './penguinmod'

describe('blocks/penguinmod', () => {
  test('builds penguinmod blocks with verified opcodes', () => {
    const project = new Project({ target: 'penguinmod' })
    const list = project.stage.createList('items', ['a'])
    const blocks = createBlocks(() => {
      repeatForSeconds(2, () => {
        waitTick()
        exitLoop()
        continueLoop()
      })
      waitSecondsOrUntil(1, randomBoolean())
      moveStepsBack(power(2, 3))
      turnAround()
      pointTowardsXY(10, 20)
      reverseList(list)
      decrementCounter()
      say(join3('a', newLine(), replaceAll('a-a', 'a', 'b')))
      say(substring('hello', 1, 3))
    })
    const opcodes = Object.values(blocks).map((b) => b.opcode)
    for (const op of [
      'control_repeatForSeconds',
      'control_waittick',
      'control_exitLoop',
      'control_continueLoop',
      'control_waitsecondsoruntil',
      'motion_movebacksteps',
      'motion_turnaround',
      'motion_pointtowardsxy',
      'data_reverselist',
      'control_decr_counter',
      'operator_power',
      'operator_join3',
      'operator_newLine',
      'operator_replaceAll',
      'operator_getLettersFromIndexToIndexInTextFixed',
    ]) {
      expect(opcodes).toContain(op)
    }
  })

  test('reporter helpers build', () => {
    const project = new Project({ target: 'penguinmod' })
    const list = project.stage.createList('items', [])
    const blocks = createBlocks(() => {
      moveStepsBack(lerp(0, 100, 0.5))
      moveStepsBack(constrainNumber(200, 0, 100))
      waitSecondsOrUntil(1, xor(true, false))
      waitSecondsOrUntil(1, notEquals(1, 2))
      waitSecondsOrUntil(1, lessOrEquals(1, 2))
      waitSecondsOrUntil(1, greaterOrEquals(1, 2))
      waitSecondsOrUntil(1, randomBoolean())
      waitSecondsOrUntil(1, listIsEmpty(list))
    })
    const opcodes = Object.values(blocks).map((b) => b.opcode)
    expect(opcodes).toContain('operator_lerpFunc')
    expect(opcodes).toContain('operator_constrainnumber')
    expect(opcodes).toContain('operator_xor')
    expect(opcodes).toContain('operator_notequal')
    expect(opcodes).toContain('data_listisempty')
  })
})

describe('core/penguinmod project', () => {
  test('emits penguinmod meta, platform and extension tables', () => {
    const project = new Project({ target: 'penguinmod' })
    project.registerExtension('myExt', 'https://example.com/ext.js', { a: 1 })
    project.stage.run(() => {
      whenFlagClicked(() => {
        say('hi')
      })
    })
    const json = project.toScratch() as unknown as {
      meta: Record<string, unknown>
      extensionURLs: Record<string, string>
      extensionsData: Record<string, unknown>
      extensions: string[]
    }
    expect(json.meta.semver).toBe('3.0.0')
    expect(json.meta.vm).toBe('0.2.0')
    expect(json.meta.platform).toEqual({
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

  test('scratch target stays unchanged', () => {
    const project = new Project()
    const json = project.toScratch() as unknown as Record<string, unknown>
    expect(json.extensionURLs).toBeUndefined()
    expect((json.meta as Record<string, unknown>).platform).toBeUndefined()
  })

  test('packProject returns a zip (pmp/sb3 container)', () => {
    const project = new Project({ target: 'penguinmod' })
    const data = packProject(project)
    // zip magic PK\x03\x04
    expect(Array.from(data.slice(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04])
    expect(new TextDecoder().decode(data)).toContain('project.json')
  })
})
