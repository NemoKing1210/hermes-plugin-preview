function escapeText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function escapeAttr(value) {
  return escapeText(value).replace(/"/g, '&quot;')
}

export function renderIndexHtml({ title, iconHref, base = './', scriptSrc = './preview.js' }) {
  const safeTitle = escapeText(title)
  const safeIcon = escapeAttr(iconHref)
  const safeBase = escapeAttr(base)
  const safeScript = escapeAttr(scriptSrc)

  return `<!doctype html>
<html lang="en" data-theme="light">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeTitle}</title>
    <link rel="icon" type="image/png" href="${safeIcon}" />
    <link rel="stylesheet" href="${safeBase}codicon.css" />
    <link rel="stylesheet" href="${safeBase}preview.css" />
    <link rel="stylesheet" href="${safeBase}shell.css" />
    <script>
      ;(function () {
        try {
          if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
            document.documentElement.dataset.theme = 'dark'
          }
        } catch {
          // keep the default light theme when matchMedia is unavailable
        }
      })()
    </script>
  </head>
  <body>
    <div id="root"></div>
    <pre id="preview-errors" class="pv-fatal" hidden></pre>
    <script>
      ;(function () {
        function show(message) {
          var node = document.getElementById('preview-errors')
          if (!node) return
          node.hidden = false
          node.textContent += (node.textContent ? '\\n\\n' : '') + message
        }
        window.addEventListener('error', function (event) {
          show(
            'Preview error: ' +
              (event.message || 'failed to load') +
              (event.filename ? ' (' + event.filename + ':' + event.lineno + ')' : '')
          )
        })
        window.addEventListener('unhandledrejection', function (event) {
          var reason = event.reason
          show(
            'Preview rejection: ' +
              (reason && (reason.stack || reason.message) ? reason.stack || reason.message : String(reason))
          )
        })
      })()
    </script>
    <script type="module" src="${safeScript}"></script>
  </body>
</html>
`
}
