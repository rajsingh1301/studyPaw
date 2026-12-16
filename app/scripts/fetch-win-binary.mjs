// get-windows reads window titles on Windows through a prebuilt native addon
// that npm only downloads for the machine you install on. Before packaging the
// Windows app (possibly from macOS/Linux), fetch the win32-x64 build as well.
// Without it, detection on Windows would silently see no windows at all.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkgDir = join(appDir, 'node_modules', 'get-windows')
const binary = join(pkgDir, 'lib', 'binding', 'napi-9-win32-unknown-x64', 'node-get-windows.node')

if (existsSync(binary)) {
  console.log('[fetch-win-binary] Windows binary already present')
} else {
  const preGyp = join(appDir, 'node_modules', '.bin', process.platform === 'win32' ? 'node-pre-gyp.cmd' : 'node-pre-gyp')
  execFileSync(preGyp, ['install', '--target_platform=win32', '--target_arch=x64', '--target_libc=unknown'], {
    cwd: pkgDir,
    stdio: 'inherit',
    shell: process.platform === 'win32'
  })
  if (!existsSync(binary)) {
    console.error('[fetch-win-binary] Could not get the Windows binary for get-windows')
    process.exit(1)
  }
}
