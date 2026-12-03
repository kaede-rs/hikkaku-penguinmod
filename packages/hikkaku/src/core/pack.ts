import { zipSync } from 'fflate'
import type { Project } from './project'

export type ProjectFileFormat = 'sb3' | 'pmp'

/**
 * Pack a project into the .sb3 / .pmp zip container.
 * The bytes are identical for both formats; only the file name differs
 * (see `projectFileName`). Use the project's target platform to pick it:
 * PenguinMod projects are saved as `project.pmp`, Scratch as `project.sb3`.
 */
export const packProject = (project: Project): Uint8Array => {
  const files: Record<string, Uint8Array> = {
    'project.json': new TextEncoder().encode(
      JSON.stringify(project.toScratch()),
    ),
  }
  for (const [name, data] of project.getAdditionalAssets()) {
    files[name] = data
  }
  return zipSync(files)
}

export const projectFileName = (
  formatOrProject: ProjectFileFormat | Project,
): string => {
  const format =
    typeof formatOrProject === 'string'
      ? formatOrProject
      : formatOrProject.targetPlatform === 'penguinmod'
        ? 'pmp'
        : 'sb3'
  return format === 'pmp' ? 'project.pmp' : 'project.sb3'
}
