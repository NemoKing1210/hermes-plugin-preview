function clamp(value, min, max) {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

function parsePlacement(placement) {
  const [sidePart, alignPart] = String(placement || 'top').split('-')
  const side = sidePart === 'bottom' ? 'bottom' : 'top'
  const align = alignPart === 'start' || alignPart === 'end' ? alignPart : 'center'
  return { side, align }
}

/**
 * Compute a fixed-position tooltip box from the trigger rect and tooltip size.
 * Flips vertically when the preferred side lacks room and clamps both axes
 * inside the viewport so tooltips never create overflow or leave the screen.
 */
export function computeTooltipPosition(
  triggerRect,
  tooltipSize,
  { placement = 'top', viewportWidth, viewportHeight, margin = 8, gap = 6 } = {}
) {
  const preferred = parsePlacement(placement)
  const width = Math.max(0, tooltipSize.width)
  const height = Math.max(0, tooltipSize.height)
  const spaceAbove = triggerRect.top - gap
  const spaceBelow = viewportHeight - triggerRect.bottom - gap
  const canFitAbove = spaceAbove >= height
  const canFitBelow = spaceBelow >= height

  let side = preferred.side
  if (side === 'top' && !canFitAbove && canFitBelow) side = 'bottom'
  else if (side === 'bottom' && !canFitBelow && canFitAbove) side = 'top'
  else if (!canFitAbove && !canFitBelow) side = spaceBelow >= spaceAbove ? 'bottom' : 'top'

  const rawTop = side === 'top' ? triggerRect.top - gap - height : triggerRect.bottom + gap
  const maxTop = Math.max(margin, viewportHeight - height - margin)
  const top = Math.round(clamp(rawTop, margin, maxTop))

  let rawLeft
  if (preferred.align === 'end') rawLeft = triggerRect.right - width
  else if (preferred.align === 'start') rawLeft = triggerRect.left
  else rawLeft = triggerRect.left + triggerRect.width / 2 - width / 2
  const maxLeft = Math.max(margin, viewportWidth - width - margin)
  const left = Math.round(clamp(rawLeft, margin, maxLeft))

  return { top, left, side, align: preferred.align }
}
