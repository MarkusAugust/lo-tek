import { mkdirSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

/**
 * How Firefox is started. On macOS it gets a home folder of its own: with the
 * user's, it did not start at all on macOS 27 ("RenderCompositorSWGL failed
 * mapping default framebuffer"), and every run here stopped before its first
 * test.
 */
export function firefoxLaunch(): { env?: NodeJS.ProcessEnv } {
  if (process.platform !== "darwin") return {}
  const home = join(tmpdir(), "lotek-firefox-home")
  for (const folder of ["Application Support", "Caches"])
    mkdirSync(join(home, "Library", folder), { recursive: true })
  return { env: { ...process.env, HOME: home, CFFIXED_USER_HOME: home } }
}
