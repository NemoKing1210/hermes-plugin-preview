/**
 * Browser download helpers and static backend reply constructors.
 */

/**
 * @typedef {Object} DownloadPayload
 * @property {string} filename
 * @property {string} contentType
 * @property {string | ArrayBufferView} content
 */

/**
 * @typedef {Object} PreviewReplyDownload
 * @property {'download'} __previewReply
 * @property {string} filename
 * @property {string} contentType
 * @property {string | ArrayBufferView} content
 */

/**
 * @typedef {Object} PreviewReplyStatus
 * @property {'status'} __previewReply
 * @property {number} status
 * @property {unknown} body
 * @property {Record<string, string>} headers
 */

/**
 * @typedef {PreviewReplyDownload | PreviewReplyStatus} PreviewReply
 */

/**
 * Trigger a browser file download from a string or binary buffer.
 *
 * @param {Partial<DownloadPayload>} [payload]
 * @returns {void}
 */
export function triggerDownload({
  filename = 'download',
  contentType = 'application/octet-stream',
  content = '',
} = {}) {
  const blob = new globalThis.Blob([content], {
    type: contentType || 'application/octet-stream',
  })
  const objectUrl = globalThis.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename || 'download'
  link.rel = 'noopener'
  link.style.display = 'none'
  document.body.appendChild(link)
  try {
    link.click()
  } finally {
    link.remove()
    setTimeout(() => globalThis.URL.revokeObjectURL(objectUrl), 1000)
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Tagged reply constructors understood by the static engine.
 */
export const reply = Object.freeze({
  /**
   * @param {string} filename
   * @param {string} contentType
   * @param {string | ArrayBufferView} content
   * @returns {PreviewReplyDownload}
   */
  download(filename, contentType, content) {
    return Object.freeze({
      __previewReply: 'download',
      filename,
      contentType,
      content,
    })
  },

  /**
   * @param {string} contentType
   * @param {string | ArrayBufferView} content
   * @param {string} [filename]
   * @returns {PreviewReplyDownload}
   */
  bytes(contentType, content, filename = 'download') {
    return Object.freeze({
      __previewReply: 'bytes',
      filename,
      contentType,
      content,
    })
  },

  /**
   * @param {number} status
   * @param {unknown} [body]
   * @param {Record<string, string>} [headers]
   * @returns {PreviewReplyStatus}
   */
  status(status, body, headers = {}) {
    return Object.freeze({
      __previewReply: 'status',
      status,
      body,
      headers: isPlainObject(headers) ? headers : {},
    })
  },
})
