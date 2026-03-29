import { useRef, useState, useEffect } from 'react'
import type { OrderBook, Trade, Timeframe } from '../types'
import { renderCanvas } from '../renderers/canvasRenderer'
import type { ViewState } from '../renderers/canvasRenderer'
import { useAggregatedHistory } from '../hooks/useAggregatedHistory'

const MIN_PRICE_RANGE  = 4
const MAX_PRICE_RANGE  = 100
const MIN_COLUMN_WIDTH = 1
const MAX_COLUMN_WIDTH = 20

interface ChartProps {
  orderBook: OrderBook | null
  latestTrade: Trade | null
  timeframe: Timeframe
}

export function Chart({ orderBook, latestTrade, timeframe }: ChartProps) {
  const canvasRef    = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const tradesRef    = useRef<Trade[]>([])
  const animFrameRef = useRef<number | undefined>(undefined)
  const [viewState, setViewState] = useState<ViewState>({ offsetX: 0, priceRange: 50, priceOffset: 0, columnWidth: 3 })

  const aggregatedHistory = useAggregatedHistory(orderBook, timeframe)

  // aggHistoryRef mirrors aggregatedHistory so effects with empty/other deps can
  // read current bucket count without stale closure warnings (same as viewStateRef pattern)
  const aggHistoryRef = useRef(aggregatedHistory)
  aggHistoryRef.current = aggregatedHistory

  // Accumulate trades; columnIndex pins bubble to the bucket column at capture time
  useEffect(() => {
    if (!latestTrade) return
    const columnIndex = aggHistoryRef.current.length - 1
    tradesRef.current.push({ ...latestTrade, columnIndex })
    if (tradesRef.current.length > 1000) tradesRef.current.shift()
  }, [latestTrade])

  // Sync canvas buffer size to container
  useEffect(() => {
    const container = containerRef.current
    const canvas    = canvasRef.current
    if (!container || !canvas) return

    const setSize = () => {
      canvas.width  = container.clientWidth
      canvas.height = container.clientHeight
    }
    setSize()

    const obs = new ResizeObserver(setSize)
    obs.observe(container)
    return () => obs.disconnect()
  }, [])

  // viewStateRef mirrors viewState so drag handlers read current offsetX without stale closure
  const viewStateRef = useRef(viewState)
  useEffect(() => { viewStateRef.current = viewState }, [viewState])

  // Drag to scroll horizontally through history and pan vertically
  const isDragging = useRef(false)
  const dragStartX = useRef(0)
  const dragStartY = useRef(0)
  const dragStartOffsetX = useRef(0)
  const dragStartPriceOffset = useRef(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const onMouseDown = (e: MouseEvent) => {
      isDragging.current = true
      dragStartX.current = e.clientX
      dragStartY.current = e.clientY
      dragStartOffsetX.current = viewStateRef.current.offsetX
      dragStartPriceOffset.current = viewStateRef.current.priceOffset
      canvas.style.cursor = 'grabbing'
    }

    const onMouseMove = (e: MouseEvent) => {
      if (!isDragging.current) return
      const dx = e.clientX - dragStartX.current
      const dy = e.clientY - dragStartY.current

      // Horizontal: convert pixel delta to column delta for column-width-aware panning
      const cw = Math.max(1, viewStateRef.current.columnWidth)
      const columnDelta = dx / cw
      const maxOffset = Math.max(0, aggHistoryRef.current.length - 1)
      const newOffsetX = Math.max(0, Math.min(maxOffset, dragStartOffsetX.current + columnDelta))

      // Vertical: drag up = see lower prices, drag down = see higher prices
      // Negate dy so upward mouse movement (negative dy) increases priceOffset,
      // which shifts priceMin/Max down in the renderer (lower prices visible)
      const pixelsPerDollar = canvas.height / viewStateRef.current.priceRange
      const newPriceOffset = dragStartPriceOffset.current - dy / pixelsPerDollar

      setViewState(v => ({ ...v, offsetX: newOffsetX, priceOffset: newPriceOffset }))
    }

    const onMouseUp = () => {
      isDragging.current = false
      canvas.style.cursor = 'crosshair'
    }

    canvas.style.cursor = 'crosshair'
    canvas.addEventListener('mousedown', onMouseDown)
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)

    return () => {
      canvas.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [])

  // Scroll = zoom price range, shift+scroll = pan through history
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = canvas.getBoundingClientRect()
      const onPriceAxis = e.clientX >= rect.right - 60

      if (e.shiftKey) {
        // Shift+scroll: horizontal history pan
        setViewState(v => ({
          ...v,
          offsetX: Math.max(0, v.offsetX + Math.sign(e.deltaY) * 3),
        }))
      } else if (onPriceAxis) {
        // Scroll on price axis: zoom price range (vertical zoom)
        setViewState(v => {
          const delta = e.deltaY > 0 ? 1.1 : 0.9
          const next  = Math.min(MAX_PRICE_RANGE, Math.max(MIN_PRICE_RANGE, v.priceRange * delta))
          return { ...v, priceRange: next }
        })
      } else {
        // Scroll on chart: time zoom — stretch/compress columns horizontally
        setViewState(v => {
          const delta = e.deltaY > 0 ? 0.85 : 1.18
          const next  = Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, v.columnWidth * delta))
          return { ...v, columnWidth: next }
        })
      }
    }

    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [])

  // Continuous render loop — re-created when viewState changes
  useEffect(() => {
    const loop = () => {
      const canvas = canvasRef.current
      const history = aggHistoryRef.current
      if (canvas && history.length > 0) {
        renderCanvas(canvas, history, tradesRef.current, viewState, 0)
      }
      animFrameRef.current = requestAnimationFrame(loop)
    }
    animFrameRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(animFrameRef.current!)
  }, [viewState])

  return (
    <div ref={containerRef} className="relative w-full h-full">
      <canvas ref={canvasRef} className="absolute inset-0 block" />
      {viewState.offsetX > 0 && (
        <button
          className="absolute top-2 right-[68px] px-2 py-0.5 text-xs font-mono bg-gray-900 text-green-400 border border-green-800 hover:bg-gray-800"
          onClick={() => setViewState(v => ({ ...v, offsetX: 0 }))}
        >
          ▶ LIVE
        </button>
      )}
    </div>
  )
}
