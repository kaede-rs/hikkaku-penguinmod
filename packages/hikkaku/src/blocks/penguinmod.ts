import { InputType, Shadow } from 'sb3-types/enum'
import { fromBooleanSource, fromPrimitiveSource } from '../core/block-helper'
import { block, substack, valueBlock } from '../core/composer'
import type {
  HikkakuBool,
  HikkakuNumber,
  HikkakuString,
  ListReference,
  PrimitiveSource,
} from '../core/types'

// PenguinMod-only blocks. Opcodes and input names were verified against
// PenguinMod/PenguinMod-Vm src/blocks/scratch3_{control,operators,motion,data}.js
// (getPrimitives + the arg names each primitive reads). These blocks do not
// exist in vanilla Scratch and require the PenguinMod editor/VM to run.

type Num = PrimitiveSource<HikkakuNumber>
type Str = PrimitiveSource<HikkakuString>
type Bool = PrimitiveSource<HikkakuBool>

// ---- Control (PenguinMod) ----

/** repeat for (seconds) seconds { } */
export const repeatForSeconds = (seconds: Num, handler: () => void) => {
  const substackId = substack(handler)
  return block('control_repeatForSeconds', {
    inputs: {
      TIMES: fromPrimitiveSource(InputType.Number, seconds, 1),
      ...(substackId ? { SUBSTACK: [Shadow.NoShadow, substackId] } : {}),
    },
  })
}

/** wait 1 tick */
export const waitTick = () => block('control_waittick', {})

/** wait (seconds) seconds or until <condition> */
export const waitSecondsOrUntil = (seconds: Num, condition: Bool) => {
  return block('control_waitsecondsoruntil', {
    inputs: {
      DURATION: fromPrimitiveSource(InputType.Number, seconds, 1),
      CONDITION: fromBooleanSource(condition),
    },
  })
}

/** break out of the current loop (PenguinMod: escape loop) */
export const exitLoop = () => block('control_exitLoop', {})

/** skip to the next iteration of the current loop */
export const continueLoop = () => block('control_continueLoop', {})

/** decrement counter (getCounter / incrCounter / clearCounter already exist in control.ts) */
export const decrementCounter = () => block('control_decr_counter', {})

// ---- Operators (PenguinMod) ----

const num2 = (opcode: string, a: Num, b: Num) =>
  valueBlock<HikkakuNumber>(opcode, {
    inputs: {
      NUM1: fromPrimitiveSource(InputType.Number, a, 0),
      NUM2: fromPrimitiveSource(InputType.Number, b, 0),
    },
  })

const cmp = (opcode: string, a: Str | Num, b: Str | Num) =>
  valueBlock<HikkakuBool>(opcode, {
    inputs: {
      OPERAND1: fromPrimitiveSource(InputType.String, a, ''),
      OPERAND2: fromPrimitiveSource(InputType.String, b, ''),
    },
  })

const logic2 = (opcode: string, a: Bool, b: Bool) =>
  valueBlock<HikkakuBool>(opcode, {
    inputs: {
      OPERAND1: fromBooleanSource(a),
      OPERAND2: fromBooleanSource(b),
    },
  })

/** (a) ^ (b) */
export const power = (a: Num, b: Num) => num2('operator_power', a, b)

/** a ≠ b */
export const notEquals = (a: Str | Num, b: Str | Num) =>
  cmp('operator_notequal', a, b)

/** a ≤ b */
export const lessOrEquals = (a: Str | Num, b: Str | Num) =>
  cmp('operator_ltorequal', a, b)

/** a ≥ b */
export const greaterOrEquals = (a: Str | Num, b: Str | Num) =>
  cmp('operator_gtorequal', a, b)

export const xor = (a: Bool, b: Bool) => logic2('operator_xor', a, b)
export const xnor = (a: Bool, b: Bool) => logic2('operator_xnor', a, b)
export const nand = (a: Bool, b: Bool) => logic2('operator_nand', a, b)
export const nor = (a: Bool, b: Bool) => logic2('operator_nor', a, b)

/** join three strings */
export const join3 = (a: Str, b: Str, c: Str) =>
  valueBlock<HikkakuString>('operator_join3', {
    inputs: {
      STRING1: fromPrimitiveSource(InputType.String, a, ''),
      STRING2: fromPrimitiveSource(InputType.String, b, ''),
      STRING3: fromPrimitiveSource(InputType.String, c, ''),
    },
  })

const replace = (opcode: string, text: Str, term: Str, replacement: Str) =>
  // PenguinMod VM reads lowercase input names: args.text / args.term / args.res
  valueBlock<HikkakuString>(opcode, {
    inputs: {
      text: fromPrimitiveSource(InputType.String, text, ''),
      term: fromPrimitiveSource(InputType.String, term, ''),
      res: fromPrimitiveSource(InputType.String, replacement, ''),
    },
  })

/** replace all [term] in [text] with [replacement] */
export const replaceAll = (text: Str, term: Str, replacement: Str) =>
  replace('operator_replaceAll', text, term, replacement)

/** replace first [term] in [text] with [replacement] */
export const replaceFirst = (text: Str, term: Str, replacement: Str) =>
  replace('operator_replaceFirst', text, term, replacement)

/** letters (from) to (to) of [text] (1-based, PenguinMod fixed variant) */
export const substring = (text: Str, from: Num, to: Num) =>
  valueBlock<HikkakuString>('operator_getLettersFromIndexToIndexInTextFixed', {
    inputs: {
      TEXT: fromPrimitiveSource(InputType.String, text, ''),
      INDEX1: fromPrimitiveSource(InputType.Number, from, 1),
      INDEX2: fromPrimitiveSource(InputType.Number, to, 1),
    },
  })

/** lerp (one) to (two) by (amount) */
export const lerp = (one: Num, two: Num, amount: Num) =>
  valueBlock<HikkakuNumber>('operator_lerpFunc', {
    inputs: {
      ONE: fromPrimitiveSource(InputType.Number, one, 0),
      TWO: fromPrimitiveSource(InputType.Number, two, 0),
      AMOUNT: fromPrimitiveSource(InputType.Number, amount, 0),
    },
  })

/** constrain (value) between (min) and (max). VM reads lowercase min/inp/max. */
export const constrainNumber = (value: Num, min: Num, max: Num) =>
  valueBlock<HikkakuNumber>('operator_constrainnumber', {
    inputs: {
      inp: fromPrimitiveSource(InputType.Number, value, 0),
      min: fromPrimitiveSource(InputType.Number, min, 0),
      max: fromPrimitiveSource(InputType.Number, max, 0),
    },
  })

/** newline character */
export const newLine = () => valueBlock<HikkakuString>('operator_newLine', {})

/** tab character */
export const tabCharacter = () =>
  valueBlock<HikkakuString>('operator_tabCharacter', {})

export const trueBoolean = () =>
  valueBlock<HikkakuBool>('operator_trueBoolean', {})
export const falseBoolean = () =>
  valueBlock<HikkakuBool>('operator_falseBoolean', {})
export const randomBoolean = () =>
  valueBlock<HikkakuBool>('operator_randomBoolean', {})

// ---- Motion (PenguinMod) ----

/** move (-steps) steps */
export const moveStepsBack = (steps: Num) =>
  block('motion_movebacksteps', {
    inputs: { STEPS: fromPrimitiveSource(InputType.Number, steps, 10) },
  })

/** turn around (180 degrees) */
export const turnAround = () => block('motion_turnaround', {})

/** point towards x: (x) y: (y) */
export const pointTowardsXY = (x: Num, y: Num) =>
  block('motion_pointtowardsxy', {
    inputs: {
      X: fromPrimitiveSource(InputType.Number, x, 0),
      Y: fromPrimitiveSource(InputType.Number, y, 0),
    },
  })

// ---- Data / lists (PenguinMod) ----

const listField = (list: ListReference) => ({
  fields: { LIST: [list.name, list.id] as [string, string] },
})

/** reverse [list] */
export const reverseList = (list: ListReference) =>
  block('data_reverselist', { ...listField(list) })

/** [list] is empty? */
export const listIsEmpty = (list: ListReference) =>
  valueBlock<HikkakuBool>('data_listisempty', { ...listField(list) })

/** item (index) exists in [list]? */
export const itemExistsInList = (list: ListReference, index: Num | Str) =>
  valueBlock<HikkakuBool>('data_itemexistslist', {
    inputs: { INDEX: fromPrimitiveSource(InputType.String, index, 1) },
    ...listField(list),
  })
