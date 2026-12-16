const injectedStyles = new WeakMap()

export function injectStyles(documentLike, css) {
  if (
    !documentLike ||
    typeof documentLike.createElement !== 'function' ||
    !documentLike.head ||
    typeof documentLike.head.appendChild !== 'function' ||
    typeof css !== 'string'
  ) {
    return () => {}
  }
  let seen = injectedStyles.get(documentLike)
  if (!seen) {
    seen = new Set()
    injectedStyles.set(documentLike, seen)
  }
  if (seen.has(css)) return () => {}
  seen.add(css)

  const element = documentLike.createElement('style')
  if (typeof element.setAttribute === 'function') {
    element.setAttribute('data-hermes-preview', '')
  } else {
    element['data-hermes-preview'] = ''
  }
  element.textContent = css
  documentLike.head.appendChild(element)
  return () => {
    seen.delete(css)
    if (element.parentNode && typeof element.parentNode.removeChild === 'function') {
      element.parentNode.removeChild(element)
    } else if (typeof documentLike.head.removeChild === 'function') {
      documentLike.head.removeChild(element)
    }
  }
}
