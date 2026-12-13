import process from 'node:process'
import console from 'node:console'
import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'

const windows = process.platform === 'win32'
const cwd = fileURLToPath(new URL('../android/', import.meta.url))
const env = { ...process.env }
if (windows) {
  const androidStudio = join(env.ProgramFiles ?? 'C:/Program Files', 'Android', 'Android Studio', 'jbr')
  const sdk = join(env.LOCALAPPDATA ?? '', 'Android', 'Sdk')
  if (!env.JAVA_HOME && existsSync(join(androidStudio, 'bin', 'java.exe'))) env.JAVA_HOME = androidStudio
  if (!env.ANDROID_HOME && existsSync(sdk)) env.ANDROID_HOME = sdk
}
const args = [':app:assembleDebug', '--console=plain']
const result = windows
  ? spawnSync('cmd.exe', ['/d', '/c', 'gradlew.bat', ...args], { cwd, env, stdio: 'inherit', windowsHide: true })
  : spawnSync('./gradlew', args, { cwd, env, stdio: 'inherit' })
if (result.error) throw result.error
process.exitCode = result.status ?? 1
if (!process.exitCode) console.log('APK: android/app/build/outputs/apk/debug/app-debug.apk')
