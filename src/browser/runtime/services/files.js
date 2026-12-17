function resolveDocument(documentLike) {
  if (documentLike) return documentLike
  return typeof document !== 'undefined' ? document : null
}

function resolveWindow(windowLike) {
  if (windowLike) return windowLike
  return typeof window !== 'undefined' ? window : null
}

function fileInfo(file) {
  return {
    name: String(file.name || ''),
    size: Number(file.size || 0),
    type: String(file.type || ''),
    text() {
      try {
        if (typeof file.text === 'function') return Promise.resolve(file.text())
        if (typeof globalThis.FileReader === 'function') {
          return new Promise((resolve, reject) => {
            const reader = new globalThis.FileReader()
            reader.onload = () => resolve(String(reader.result || ''))
            reader.onerror = () => reject(reader.error || new Error('Could not read file'))
            reader.readAsText(file)
          })
        }
      } catch (error) {
        return Promise.reject(error)
      }
      return Promise.resolve('')
    },
  }
}

export function createFilesService({ windowLike, documentLike } = {}) {
  function pick({ accept, multiple } = {}) {
    const doc = resolveDocument(documentLike)
    if (!doc || typeof doc.createElement !== 'function') return Promise.resolve([])
    return new Promise((resolve) => {
      const input = doc.createElement('input')
      input.type = 'file'
      if (typeof accept === 'string') input.accept = accept
      input.multiple = Boolean(multiple)
      if (input.style) input.style.display = 'none'
      let settled = false
      const cleanup = () => {
        if (input.parentNode && typeof input.parentNode.removeChild === 'function') {
          input.parentNode.removeChild(input)
        } else if (doc.body && typeof doc.body.removeChild === 'function') {
          try {
            doc.body.removeChild(input)
          } catch {
            // Best effort.
          }
        }
      }
      const finish = (list) => {
        if (settled) return
        settled = true
        cleanup()
        resolve(list)
      }
      const onChange = (event) => {
        const source = event?.target?.files ?? input.files
        const list = source ? Array.from(source).map(fileInfo) : []
        finish(list)
      }
      const onCancel = () => finish([])
      if (typeof input.addEventListener === 'function') {
        input.addEventListener('change', onChange)
        input.addEventListener('cancel', onCancel)
      } else {
        input.onchange = onChange
        input.oncancel = onCancel
      }
      try {
        if (doc.body && typeof doc.body.appendChild === 'function') doc.body.appendChild(input)
        if (typeof input.click === 'function') input.click()
        else finish([])
      } catch {
        finish([])
      }
    })
  }

  function download(filename, contentType, content) {
    const win = resolveWindow(windowLike)
    const doc = resolveDocument(documentLike)
    if (!win || !doc || typeof doc.createElement !== 'function') return false
    const urlApi = win.URL || (typeof URL !== 'undefined' ? URL : null)
    if (!urlApi || typeof urlApi.createObjectURL !== 'function') return false
    try {
      const body =
        content instanceof Uint8Array ? content : [content == null ? '' : String(content)]
      const blob = new globalThis.Blob(body, { type: contentType || 'application/octet-stream' })
      const url = urlApi.createObjectURL(blob)
      const anchor = doc.createElement('a')
      anchor.href = url
      anchor.download = String(filename || 'download')
      if (anchor.style) anchor.style.display = 'none'
      if (doc.body && typeof doc.body.appendChild === 'function') doc.body.appendChild(anchor)
      anchor.click()
      if (anchor.parentNode && typeof anchor.parentNode.removeChild === 'function') {
        anchor.parentNode.removeChild(anchor)
      } else if (doc.body && typeof doc.body.removeChild === 'function') {
        doc.body.removeChild(anchor)
      }
      if (typeof urlApi.revokeObjectURL === 'function') urlApi.revokeObjectURL(url)
      return true
    } catch {
      return false
    }
  }

  return { pick, download }
}
