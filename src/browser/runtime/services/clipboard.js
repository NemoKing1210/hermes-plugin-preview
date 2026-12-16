export function createClipboard(windowLike) {
  return {
    async writeText(text) {
      const value = String(text ?? '')
      const nav =
        windowLike && windowLike.navigator
          ? windowLike.navigator
          : typeof navigator !== 'undefined'
            ? navigator
            : null
      try {
        if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
          await nav.clipboard.writeText(value)
          return true
        }
      } catch {
        // Fall through to the textarea fallback.
      }
      try {
        const doc =
          windowLike && windowLike.document
            ? windowLike.document
            : typeof document !== 'undefined'
              ? document
              : null
        if (!doc || typeof doc.createElement !== 'function' || !doc.body) return false
        const area = doc.createElement('textarea')
        area.value = value
        if (typeof area.setAttribute === 'function') area.setAttribute('readonly', '')
        if (area.style) {
          area.style.position = 'fixed'
          area.style.opacity = '0'
        }
        doc.body.appendChild(area)
        let ok = false
        try {
          if (typeof area.select === 'function') area.select()
          ok = typeof doc.execCommand === 'function' ? doc.execCommand('copy') : false
        } finally {
          if (doc.body && typeof doc.body.removeChild === 'function') {
            doc.body.removeChild(area)
          }
        }
        return Boolean(ok)
      } catch {
        return false
      }
    },
  }
}
