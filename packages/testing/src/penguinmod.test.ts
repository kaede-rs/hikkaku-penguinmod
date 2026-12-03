import { Project } from 'hikkaku'
import {
  add,
  changeVariableBy,
  equals,
  ifElse,
  join,
  repeat,
  setVariableTo,
  whenFlagClicked,
} from 'hikkaku/blocks'
import { describe, expect, test } from 'vite-plus/test'
import { runProjectUntilIdle } from './harness'
import { getSnapshotVariable } from './snapshot'

// Execution (not just serialization) for PenguinMod-target projects:
// the project.json a PenguinMod project emits — meta.vm, meta.platform,
// extensionURLs/extensionsData — must still load and run in a VM, and the
// block graph must actually compute. PenguinMod-only opcodes are covered
// by the live-editor check documented in ../../PENGUINMOD.md; MoonScratch
// implements the vanilla opcode set, so these projects use vanilla blocks
// inside a penguinmod-target project.
describe('penguinmod project execution', () => {
  test('penguinmod meta survives conversion and the project runs', async () => {
    const project = new Project({ target: 'penguinmod' })
    project.registerExtension('myExt', 'https://example.com/ext.js', { a: 1 })
    const score = project.stage.createVariable('score', 0)
    project.stage.run(() => {
      whenFlagClicked(() => {
        setVariableTo(score, add(20, 22))
      })
    })

    const result = await runProjectUntilIdle(project, { maxFrames: 40 })
    const meta = result.project.meta as unknown as Record<string, unknown>
    expect(meta.vm).toBe('0.2.0')
    expect(meta.platform).toEqual({
      name: 'PenguinMod',
      url: 'https://penguinmod.com/',
      version: 'stable',
    })
    expect(
      getSnapshotVariable(result.snapshot, result.project, 'Stage', 'score'),
    ).toBeLooselyEqual(42)
  })

  test('loops and conditionals compute inside a penguinmod project', async () => {
    const project = new Project({ target: 'penguinmod' })
    const total = project.stage.createVariable('total', 0)
    const label = project.stage.createVariable('label', '')
    project.stage.run(() => {
      whenFlagClicked(() => {
        repeat(4, () => {
          changeVariableBy(total, 3)
        })
        ifElse(
          equals(total.get(), 12),
          () => {
            setVariableTo(label, join('to', 'tal'))
          },
          () => {
            setVariableTo(label, 'wrong')
          },
        )
      })
    })

    const result = await runProjectUntilIdle(project, { maxFrames: 60 })
    expect(
      getSnapshotVariable(result.snapshot, result.project, 'Stage', 'total'),
    ).toBeLooselyEqual(12)
    expect(
      getSnapshotVariable(result.snapshot, result.project, 'Stage', 'label'),
    ).toBe('total')
  })
})
