import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const PACKAGE_ROOT = resolve(fileURLToPath(new URL('../../..', import.meta.url)))
export const BROWSER_DIR = resolve(fileURLToPath(new URL('../../browser', import.meta.url)))
export const PYTHON_SRC = resolve(fileURLToPath(new URL('../../python', import.meta.url)))
export const ENTRY_PATH = join(BROWSER_DIR, 'entry.js')
export const NODE_MODULES_DIR = join(PACKAGE_ROOT, 'node_modules')
export const SKILLS_DIR = join(PACKAGE_ROOT, 'skills')
