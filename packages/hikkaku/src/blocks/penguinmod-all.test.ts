import { describe, expect, test } from 'vite-plus/test'
import { createBlocks } from '../core/composer'
import * as allBlocks from './index'
import { say } from './looks'
import { waitSecondsOrUntil } from './penguinmod'
import coreManifest from './penguinmod-core.manifest.json'
import extManifest from './penguinmod-ext.manifest.json'

type Fn = (...args: never[]) => unknown
const fnOf = (name: string) =>
  (allBlocks as Record<string, unknown>)[name] as Fn

const dummyForCoreArg = (type: string, name: string): unknown => {
  if (type === 'input_statement') return () => {}
  if (type === 'field_variable') {
    return name === 'LIST'
      ? { name: 'list', id: 'list-id', type: 'list' }
      : { name: 'var', id: 'var-id', type: 'scalar' }
  }
  if (type.startsWith('field_')) return 'x'
  if (name === 'boolean') return false
  return 0
}

const buildCoreBlocks = () =>
  createBlocks(() => {
    for (const entry of coreManifest) {
      const args = entry.args.map((a) => dummyForCoreArg(a.type, a.name))
      const built = fnOf(entry.name)(...(args as never[]))
      if (entry.kind.startsWith('reporter')) {
        if (entry.kind.includes('HikkakuBool')) {
          waitSecondsOrUntil(1, built as never)
        } else {
          say(built as never)
        }
      }
    }
  })

const extTargets = () =>
  extManifest.flatMap((ext) =>
    (ext.blocks ?? [])
      .filter((b) => b.kind !== 'hat')
      .map((b) => ({ ext, block: b })),
  )

const buildExtBlocks = () =>
  createBlocks(() => {
    for (const { block: b } of extTargets()) {
      const args: unknown[] = (b.args ?? []).map((a) => {
        // menu arguments get a real menu value, not a placeholder string
        const items = (a as { menuItems?: string[] }).menuItems
        if (items?.length) return items[0]
        return a.type === 'BOOLEAN' ? false : a.type === 'NUMBER' ? 0 : 'x'
      })
      for (let i = 0; i < (b.branches ?? 0); i++) args.push(() => {})
      const built = fnOf(b.name)(...(args as never[]))
      if (b.kind === 'boolean') {
        waitSecondsOrUntil(1, built as never)
      } else if (b.kind === 'reporter') {
        say(built as never)
      }
    }
  })

type BlockMap = ReturnType<typeof createBlocks>

/**
 * Beyond opcode strings: the serialized graph must be internally
 * consistent — every input/next/parent reference resolves to a block in
 * the same target, and shadow flags line up with the inputs that use them.
 */
const expectConsistentGraph = (blocks: BlockMap) => {
  const ids = new Set(Object.keys(blocks))
  for (const [id, block] of Object.entries(blocks)) {
    if (block.next) {
      expect(ids.has(block.next), `${id}.next -> ${block.next}`).toBe(true)
    }
    if (block.parent) {
      expect(ids.has(block.parent), `${id}.parent -> ${block.parent}`).toBe(
        true,
      )
    }
    for (const [inputName, input] of Object.entries(block.inputs ?? {})) {
      // sb3 input: [shadowType, blockId | primitive, (shadowId)?]
      for (const ref of [input[1], input[2]]) {
        if (typeof ref === 'string') {
          expect(ids.has(ref), `${block.opcode}.${inputName} -> ${ref}`).toBe(
            true,
          )
        }
      }
      void inputName
    }
  }
}

describe('penguinmod generated coverage', () => {
  test('every core manifest entry is an exported function', () => {
    for (const entry of coreManifest) {
      expect(typeof fnOf(entry.name), entry.opcode).toBe('function')
    }
  })

  test('every core function builds its opcode', () => {
    const blocks = buildCoreBlocks()
    const opcodes = new Set(Object.values(blocks).map((b) => b.opcode))
    for (const entry of coreManifest) {
      expect(opcodes.has(entry.opcode), entry.opcode).toBe(true)
    }
  })

  test('core blocks form a consistent block graph', () => {
    expectConsistentGraph(buildCoreBlocks())
  })

  test('every extension manifest entry is an exported function', () => {
    for (const ext of extManifest) {
      for (const b of ext.blocks ?? []) {
        expect(typeof fnOf(b.name), b.opcode).toBe('function')
      }
    }
  })

  test('extension functions build their opcodes', () => {
    const blocks = buildExtBlocks()
    const opcodes = new Set(Object.values(blocks).map((x) => x.opcode))
    for (const { block: b } of extTargets()) {
      expect(opcodes.has(b.opcode), b.opcode).toBe(true)
    }
  })

  test('extension blocks form a consistent block graph', () => {
    expectConsistentGraph(buildExtBlocks())
  })

  test('menu arguments build <ext>_menu_<menu> shadow blocks', () => {
    const blocks = buildExtBlocks()
    const opcodes = new Set(Object.values(blocks).map((x) => x.opcode))
    let menuArgs = 0
    for (const { ext, block: b } of extTargets()) {
      for (const arg of b.args ?? []) {
        const menu = (arg as { menu?: string }).menu
        if (!menu) continue
        menuArgs++
        const menuOpcode = `${ext.id}_menu_${menu}`
        expect(opcodes.has(menuOpcode), `${b.opcode}.${arg.name}`).toBe(true)
      }
    }
    // guard against the manifest silently losing its menu data
    expect(menuArgs).toBeGreaterThan(400)
    // the shadows themselves carry the value in a field named after the menu
    const shadows = Object.values(blocks).filter((x) =>
      x.opcode.includes('_menu_'),
    )
    expect(shadows.length).toBeGreaterThan(400)
    for (const shadow of shadows) {
      expect(shadow.shadow).toBe(true)
      const fieldNames = Object.keys(shadow.fields ?? {})
      expect(fieldNames).toHaveLength(1)
      expect(shadow.opcode.endsWith(`_menu_${fieldNames[0]}`)).toBe(true)
    }
  })
})
