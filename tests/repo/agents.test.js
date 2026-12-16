import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const SKILL_ROOT = fileURLToPath(new URL('../../skills/hermes-plugin-preview', import.meta.url))

function read(relative) {
  return readFileSync(`${SKILL_ROOT}/${relative}`, 'utf8')
}

test('agent skill has valid frontmatter and workflow sections', () => {
  const skill = read('SKILL.md')
  assert.match(skill, /^---\nname: hermes-plugin-preview\ndescription: .+\n---\n/)
  assert.match(skill, /## Workflow/)
  assert.match(skill, /## Do not/)
  assert.match(skill, /\bdefinePreview\b/)
  assert.match(skill, /\bdefineStaticBackend\b/)
  assert.match(skill, /\bcreate_backend\b/)
  assert.match(skill, /hermes-preview init/)
  assert.match(skill, /hermes-preview build|preview:build/)
})

test('agent skill references all linked files', () => {
  const skill = read('SKILL.md')
  const links = [...skill.matchAll(/\]\((references\/[^)#]+)\)/g)].map((match) => match[1])
  assert.ok(links.length > 0, 'SKILL.md should link to references')
  for (const link of links) {
    assert.ok(existsSync(`${SKILL_ROOT}/${link}`), `missing reference ${link}`)
    assert.ok(read(link).trim().length > 100, `reference ${link} should have content`)
  }
})

test('agent rule files point at the canonical skill', () => {
  const cursor = read('rules/cursor.mdc')
  const copilot = read('rules/copilot.instructions.md')
  assert.match(cursor, /^---\ndescription: .+\nglobs: .+\nalwaysApply: false\n---\n/)
  assert.match(cursor, /\.claude\/skills\/hermes-plugin-preview\/SKILL\.md/)
  assert.match(copilot, /^---\napplyTo: .+\n---\n/)
  assert.match(copilot, /\.claude\/skills\/hermes-plugin-preview\/SKILL\.md/)
  assert.match(cursor, /definePreview/)
  assert.match(copilot, /definePreview/)
})
