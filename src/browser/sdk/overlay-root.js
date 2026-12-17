export function resolveOverlayRoot(documentLike) {
  const doc =
    documentLike === undefined ? (typeof document !== 'undefined' ? document : null) : documentLike
  if (!doc) return null
  try {
    if (typeof doc.querySelector === 'function') {
      const content = doc.querySelector('[data-hermes-preview-content]')
      if (content) return content
      const win = doc.querySelector('.pv-window')
      if (win) return win
    }
  } catch {
    // Fall back to document.body below.
  }
  return doc.body || null
}
