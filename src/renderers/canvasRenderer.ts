import type { OrderBook, Trade } from '../types'

// ── Stable price anchor — module-level so it persists across render calls ─────
// Recentered when live mid enters 20% buffer zone from either edge.
let stablePriceMin: number | null = null
let stablePriceMax: number | null = null
let lastPriceRange: number | null = null   // detect zoom changes

export interface ViewState {
  offsetX: number
  priceRange: number    // total $ range visible — zoom control (min 4, max 100)
  priceOffset: number   // vertical pan offset in dollars
  columnWidth: number   // pixels per 500ms snapshot — time zoom (min 1, max 20)
}

// ── Color helpers ─────────────────────────────────────────────────────────────
// ratio = sqrt(level.volume / p95volume), clamped 0–1
// Bids: dark blue → cyan → yellow → white
// Asks: dark red → orange → yellow → white
function getColor(ratio: number, isBid: boolean): string {
  const alpha = 0.4 + ratio * 0.6
  const a = alpha.toFixed(2)

  if (isBid) {
    if (ratio < 0.33) {
      const t = ratio / 0.33
      return `rgba(${Math.floor(t * 20)},${Math.floor(80 + t * 175)},${Math.floor(200 + t * 55)},${a})`
    } else if (ratio < 0.66) {
      const t = (ratio - 0.33) / 0.33
      return `rgba(${Math.floor(20 + t * 235)},255,${Math.floor(255 - t * 255)},${a})`
    } else {
      return `rgba(255,255,${Math.floor((1 - (ratio - 0.66) / 0.34) * 255)},${a})`
    }
  } else {
    if (ratio < 0.33) {
      const t = ratio / 0.33
      return `rgba(${Math.floor(150 + t * 105)},${Math.floor(t * 100)},0,${a})`
    } else if (ratio < 0.66) {
      const t = (ratio - 0.33) / 0.33
      return `rgba(255,${Math.floor(100 + t * 155)},0,${a})`
    } else {
      return `rgba(255,255,${Math.floor((ratio - 0.66) / 0.34 * 255)},${a})`
    }
  }
}

// ── Main render ───────────────────────────────────────────────────────────────
export function renderCanvas(
  canvas: HTMLCanvasElement,
  history: OrderBook[],
  trades: Trade[],
  viewState: ViewState,
  shiftCount: number,
): void {
  const ctx = canvas.getContext('2d')
  if (!ctx || history.length === 0) return

  const currentSnapshot = history[history.length - 1]
  const bestBid = currentSnapshot.bids[0]?.price
  const bestAsk = currentSnapshot.asks[0]?.price
  if (bestBid === undefined || bestAsk === undefined) return

  const currentMid = (bestBid + bestAsk) / 2

  // ── Bug 1 fix: stable anchor ───────────────────────────────────────────────
  // Reset anchor when zoom level changes
  if (viewState.priceRange !== lastPriceRange) {
    stablePriceMin = null
    stablePriceMax = null
    lastPriceRange = viewState.priceRange
  }

  // Anchor tracks the raw market price only — pan offset applied separately below
  const baseMid = currentMid
  if (stablePriceMin === null) {
    stablePriceMin = baseMid - viewState.priceRange / 2
    stablePriceMax = baseMid + viewState.priceRange / 2
  } else {
    const rangeBuffer = (stablePriceMax! - stablePriceMin) * 0.1
    if (baseMid < stablePriceMin + rangeBuffer || baseMid > stablePriceMax! - rangeBuffer) {
      stablePriceMin = baseMid - viewState.priceRange / 2
      stablePriceMax = baseMid + viewState.priceRange / 2
    }
  }

  // Apply pan offset to the display window without disturbing the anchor
  const priceMin = stablePriceMin - viewState.priceOffset
  const priceMax = stablePriceMax! - viewState.priceOffset
  const priceRange = priceMax - priceMin

  // priceToY: higher price → smaller y (top of canvas)
  const priceToY = (price: number): number =>
    canvas.height - ((price - priceMin) / priceRange) * canvas.height

  // ── Clear ──────────────────────────────────────────────────────────────────
  ctx.fillStyle = '#0a0a0a'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  // ── Column window — absolute indices survive history shifts ───────────────
  const cw = Math.max(1, Math.round(viewState.columnWidth))
  const visibleColumns = Math.ceil((canvas.width - 60) / cw)
  const absEndIdx = shiftCount + history.length
  const endIdx    = Math.max(shiftCount, absEndIdx - Math.round(viewState.offsetX))
  const startIdx  = Math.max(shiftCount, endIdx - visibleColumns)

  // colToX: absolute column index → left x of that column
  const colToX = (absIdx: number): number =>
    (canvas.width - 60) - (endIdx - absIdx) * cw

  const tickSize  = 0.1
  const rowHeight = Math.max(1, canvas.height / (priceRange / tickSize))

  // ── Heatmap columns ────────────────────────────────────────────────────────
  for (let i = startIdx; i < endIdx; i++) {
    const snapshot = history[i - shiftCount]  // absolute i → array index
    const xPos = colToX(i)

    const allVolumes = [...snapshot.bids, ...snapshot.asks]
      .map(l => l.quantity)
      .sort((a, b) => a - b)
    const p95Vol = allVolumes[Math.floor(allVolumes.length * 0.95)] || 0.001

    for (const level of snapshot.bids) {
      if (level.price < priceMin || level.price > priceMax) continue
      const y     = priceToY(level.price)
      const ratio = Math.min(1, Math.sqrt(level.quantity / p95Vol))
      ctx.fillStyle = getColor(ratio, true)
      ctx.fillRect(xPos, y, cw, rowHeight)
    }

    for (const level of snapshot.asks) {
      if (level.price < priceMin || level.price > priceMax) continue
      const y     = priceToY(level.price)
      const ratio = Math.min(1, Math.sqrt(level.quantity / p95Vol))
      ctx.fillStyle = getColor(ratio, false)
      ctx.fillRect(xPos, y, cw, rowHeight)
    }
  }

  // ── Price path line ─────────────────────────────────────────────────────────
  ctx.beginPath()
  ctx.strokeStyle = '#FFD700'
  ctx.lineWidth = 2
  ctx.shadowColor = '#FFD700'
  ctx.shadowBlur = 4
  ctx.setLineDash([])

  let pathStarted = false
  for (let i = startIdx; i < endIdx; i++) {
    const snapshot = history[i - shiftCount]
    const xCenter = colToX(i) + cw / 2
    const mid = snapshot.mid
    if (mid === undefined) continue
    const y = priceToY(mid)

    if (!pathStarted) {
      ctx.moveTo(xCenter, y)
      pathStarted = true
    } else {
      ctx.lineTo(xCenter, y)
    }
  }
  ctx.stroke()
  ctx.shadowBlur = 0

  // Price label at rightmost visible point (end of price path)
  const latestSnap = history[endIdx - 1 - shiftCount]
  if (latestSnap?.mid !== undefined) {
    ctx.fillStyle = '#FFD700'
    ctx.font = 'bold 11px monospace'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(latestSnap.mid.toFixed(2), canvas.width - 58, priceToY(latestSnap.mid) + 4)
  }

  // ── Trade bubbles — column-index aligned with heatmap ────────────────────
  for (const trade of trades) {
    if (trade.columnIndex === undefined) continue
    const x = colToX(trade.columnIndex) + cw / 2
    if (x < 0 || x >= canvas.width - 60) continue
    const y = priceToY(trade.price)
    if (y < 0 || y > canvas.height) continue

    const radius = Math.min(20, Math.max(3, Math.log(trade.quantity) * 3))
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fillStyle = trade.isBuyerMaker
      ? 'rgba(255, 80, 80, 0.7)'
      : 'rgba(80, 255, 120, 0.7)'
    ctx.fill()
  }

  // ── Price axis background ──────────────────────────────────────────────────
  ctx.fillStyle = '#111111'
  ctx.fillRect(canvas.width - 60, 0, 60, canvas.height)

  ctx.fillStyle = '#888888'
  ctx.font = '10px monospace'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const pricePerPixel = priceRange / canvas.height
  for (let y = 0; y < canvas.height; y += 40) {
    const price = priceMax - y * pricePerPixel
    ctx.fillText(price.toFixed(1), canvas.width - 58, y + 10)
  }

  // ── Current price line + label ─────────────────────────────────────────────
  const currentMidY = priceToY(currentMid)
  ctx.strokeStyle = '#FFD700'
  ctx.lineWidth = 2
  ctx.setLineDash([4, 4])
  ctx.beginPath()
  ctx.moveTo(0, currentMidY)
  ctx.lineTo(canvas.width - 60, currentMidY)
  ctx.stroke()
  ctx.setLineDash([])

  ctx.fillStyle = '#FFD700'
  ctx.font = '11px monospace'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(currentMid.toFixed(2), canvas.width - 58, currentMidY)

  // ── Live / Paused indicator ────────────────────────────────────────────────
  ctx.font = 'bold 11px monospace'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  if (viewState.offsetX > 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.65)'
    ctx.fillRect(8, 8, 78, 20)
    ctx.fillStyle = '#FF8C00'
    ctx.fillText('⏸ PAUSED', 12, 12)
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.65)'
    ctx.fillRect(8, 8, 52, 20)
    ctx.fillStyle = '#00FF88'
    ctx.fillText('● LIVE', 12, 12)
  }
}
