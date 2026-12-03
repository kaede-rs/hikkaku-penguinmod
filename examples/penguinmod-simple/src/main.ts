import { Project } from 'hikkaku'
import {
  join3,
  moveStepsBack,
  newLine,
  power,
  repeatForSeconds,
  replaceAll,
  say,
  waitSecondsOrUntil,
  waitTick,
  whenFlagClicked,
  xor,
} from 'hikkaku/blocks'

const project = new Project({ target: 'penguinmod' })

const items = project.stage.createList('items', ['a', 'b'])

project.stage.run(() => {
  whenFlagClicked(() => {
    // PenguinMod-only blocks: repeat for 2 seconds, wait a tick,
    // 2^3 steps back, and string helpers that vanilla Scratch lacks.
    repeatForSeconds(2, () => {
      moveStepsBack(power(2, 3))
      waitTick()
    })
    waitSecondsOrUntil(1, xor(true, false))
    say(join3('items: ', replaceAll('a-b', '-', '+'), newLine()))
    void items
  })
})

export default project
