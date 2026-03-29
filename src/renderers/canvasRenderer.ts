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
  } else if (baseMid < stablePriceMin) {
    // Minimal snap: price exited below — land 3% from bottom edge, not at center
    stablePriceMin = baseMid - viewState.priceRange * 0.03
    stablePriceMax = stablePriceMin + viewState.priceRange
  } else if (baseMid > stablePriceMax!) {
    // Minimal snap: price exited above — land 3% from top edge, not at center
    stablePriceMax = baseMid + viewState.priceRange * 0.03
    stablePriceMin = stablePriceMax - viewState.priceRange
  } else {
    // Smooth follow: when price drifts into outer 30% of window, gently lerp anchor
    // toward keeping price centered — prevents hard snaps during normal BTC movement
    const center = (stablePriceMin + stablePriceMax!) / 2
    if (Math.abs(baseMid - center) > viewState.priceRange * 0.35) {
      stablePriceMin += (baseMid - center) * 0.03
      stablePriceMax = stablePriceMin + viewState.priceRange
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

  // ── Heatmap columns — neighbor-fill so every pixel is colored ───────────────
  // Each level's color extends to fill the gap to the next level, eliminating
  // black space between sparse depth20 ticks and filling the full canvas height.
  for (let i = startIdx; i < endIdx; i++) {
    const snapshot = history[i - shiftCount]
    const xPos = colToX(i)
    if (xPos + cw < 0) continue

    const allVolumes = [...snapshot.bids, ...snapshot.asks].map(l => l.quantity).sort((a, b) => a - b)
    const p95Vol = allVolumes[Math.floor(allVolumes.length * 0.95)] || 0.001

    // Asks sorted ascending (index 0 = lowest ask = nearest mid).
    // Level j fills upward from its Y to the next level's Y (or canvas top for last).
    for (let j = 0; j < snapshot.asks.length; j++) {
      const level = snapshot.asks[j]
      const yLow  = Math.min(canvas.height, Math.max(0, Math.round(priceToY(level.price))))
      const yHigh = j + 1 < snapshot.asks.length
        ? Math.min(canvas.height, Math.max(0, Math.round(priceToY(snapshot.asks[j + 1].price))))
        : 0
      if (yLow <= yHigh) continue
      const ratio = Math.min(1, Math.sqrt(level.quantity / p95Vol))
      ctx.fillStyle = getColor(ratio, false)
      ctx.fillRect(xPos, yHigh, cw, yLow - yHigh)
    }

    // Bids sorted descending (index 0 = highest bid = nearest mid).
    // Level j fills downward from its Y to the next level's Y (or canvas bottom for last).
    for (let j = 0; j < snapshot.bids.length; j++) {
      const level = snapshot.bids[j]
      const yHigh = Math.min(canvas.height, Math.max(0, Math.round(priceToY(level.price))))
      const yLow  = j + 1 < snapshot.bids.length
        ? Math.min(canvas.height, Math.max(0, Math.round(priceToY(snapshot.bids[j + 1].price))))
        : canvas.height
      if (yLow <= yHigh) continue
      const ratio = Math.min(1, Math.sqrt(level.quantity / p95Vol))
      ctx.fillStyle = getColor(ratio, true)
      ctx.fillRect(xPos, yHigh, cw, yLow - yHigh)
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

  // Filled dot at the rightmost price path point
  const latestSnap = history[endIdx - 1 - shiftCount]
  if (latestSnap?.mid !== undefined) {
    const lastX = colToX(endIdx - 1) + cw / 2
    const lastY = priceToY(latestSnap.mid)
    ctx.beginPath()
    ctx.arc(lastX, lastY, 3, 0, Math.PI * 2)
    ctx.fillStyle = '#FFD700'
    ctx.fill()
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

  // ── Current price tick + label in axis panel only ─────────────────────────
  const currentMidY = priceToY(currentMid)
  const chartWidth  = canvas.width - 60

  // Short tick mark at the boundary between chart and axis
  ctx.strokeStyle = '#FFD700'
  ctx.lineWidth = 2
  ctx.setLineDash([])
  ctx.beginPath()
  ctx.moveTo(chartWidth - 8, currentMidY)
  ctx.lineTo(chartWidth, currentMidY)
  ctx.stroke()

  // Filled price tag box in the axis panel
  const tagH = 16
  const tagY = currentMidY - tagH / 2
  ctx.fillStyle = '#FFD700'
  ctx.fillRect(chartWidth, tagY, 60, tagH)
  ctx.fillStyle = '#000000'
  ctx.font = 'bold 10px monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(currentMid.toFixed(2), chartWidth + 30, currentMidY)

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
