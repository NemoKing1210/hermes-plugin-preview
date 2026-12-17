import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createFilesService } from '../../src/browser/runtime/services/files.js'

test('files pick resolves empty without DOM support and handles change/cancel', async () => {
  const empty = createFilesService({ documentLike: null, windowLike: null })
  assert.deepEqual(await empty.pick(), [])

  const events = []
  let input = null
  const documentLike = {
    body: { appendChild() {}, removeChild() {} },
    createElement(tag) {
      events.push(['create', tag])
      input = {
        accept: '',
        multiple: false,
        style: {},
        click() {
          events.push(['click'])
        },
        addEventListener(name, listener) {
          events.push(['listen', name])
          this['on' + name] = listener
        },
        removeEventListener() {},
      }
      return input
    },
  }
  const files = createFilesService({ documentLike, windowLike: {} })
  const pending = files.pick({ accept: '.json', multiple: true })
  assert.equal(input.accept, '.json')
  assert.equal(input.multiple, true)
  const fakeFile = {
    name: 'a.json',
    size: 3,
    type: 'application/json',
    async text() {
      return '{}'
    },
  }
  input.onchange({ target: { files: [fakeFile] } })
  const picked = await pending
  assert.equal(picked.length, 1)
  assert.equal(picked[0].name, 'a.json')
  assert.equal(await picked[0].text(), '{}')

  const cancelled = files.pick()
  input.oncancel({})
  assert.deepEqual(await cancelled, [])
})

test('files download creates and revokes a blob link', () => {
  const created = []
  let revoked = null
  const documentLike = {
    body: { appendChild() {}, removeChild() {} },
    createElement(tag) {
      const node = {
        tag: tag,
        style: {},
        click() {
          created.push(node)
        },
      }
      return node
    },
  }
  const windowLike = {
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL: (url) => (revoked = url) },
  }
  const files = createFilesService({ documentLike, windowLike })
  assert.equal(files.download('a.txt', 'text/plain', 'hello'), true)
  assert.equal(created[0].download, 'a.txt')
  assert.equal(revoked, 'blob:x')
  assert.equal(createFilesService().download('a', 'text/plain', 'x'), false)
})
