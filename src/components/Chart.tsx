import { useRef, useState, useEffect } from 'react'
import type { OrderBook, Trade } from '../types'
import { renderCanvas } from '../renderers/canvasRenderer'
import type { ViewState } from '../renderers/canvasRenderer'

const MAX_HISTORY = 500
const MIN_PRICE_RANGE = 4
const MAX_PRICE_RANGE = 100

interface ChartProps {
  orderBook: OrderBook | null
  latestTrade: Trade | null
}

export function Chart({ orderBook, latestTrade }: ChartProps) {
  const canvasRef    = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const historyRef   = useRef<OrderBook[]>([])
  const tradesRef    = useRef<Trade[]>([])
  const animFrameRef = useRef<number | undefined>(undefined)
  const [viewState, setViewState] = useState<ViewState>({ offsetX: 0, priceRange: 6, priceOffset: 0 })

  // Accumulate order book snapshots; store pre-computed mid for price path stability
  useEffect(() => {
    if (!orderBook) return
    const bestBid = orderBook.bids[0]?.price
    const bestAsk = orderBook.asks[0]?.price
    const mid = bestBid !== undefined && bestAsk !== undefined
      ? (bestBid + bestAsk) / 2
      : undefined
    historyRef.current.push({ ...orderBook, mid })
    if (historyRef.current.length > MAX_HISTORY) historyRef.current.shift()
  }, [orderBook])

  // Accumulate trades; columnIndex pins bubble to the history column at capture time
  useEffect(() => {
    if (!latestTrade) return
    const columnIndex = Math.max(0, historyRef.current.length - 1)
    tradesRef.current.push({ ...latestTrade, columnIndex })
    if (tradesRef.current.length > MAX_HISTORY) tradesRef.current.shift()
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

  // Drag to scroll through history
  const isDragging = useRef(false)
  const dragStartX = useRef(0)
  const dragStartOffsetX = useRef(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const onMouseDown = (e: MouseEvent) => {
      isDragging.current = true
      dragStartX.current = e.clientX
      dragStartOffsetX.current = viewStateRef.current.offsetX
      canvas.style.cursor = 'grabbing'
    }

    const onMouseMove = (e: MouseEvent) => {
      if (!isDragging.current) return
      const dx = e.clientX - dragStartX.current
      const maxOffset = Math.max(0, historyRef.current.length - 1)
      const newOffsetX = Math.max(0, Math.min(maxOffset, dragStartOffsetX.current + Math.floor(dx)))
      setViewState(v => ({ ...v, offsetX: newOffsetX }))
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
      if (e.shiftKey) {
        // Horizontal history pan
        setViewState(v => ({
          ...v,
          offsetX: Math.max(0, v.offsetX + Math.sign(e.deltaY) * 3),
        }))
      } else {
        // Zoom: scroll down = zoom out (larger range), scroll up = zoom in (smaller range)
        setViewState(v => {
          const delta = e.deltaY > 0 ? 1.1 : 0.9
          const next  = Math.min(MAX_PRICE_RANGE, Math.max(MIN_PRICE_RANGE, v.priceRange * delta))
          return { ...v, priceRange: next }
        })
      }
    }

    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [])

  // Continuous render loop — re-created when viewState changes
  useEffect(() => {
    const loop = () => {
      const canvas  = canvasRef.current
      const history = historyRef.current
      if (canvas && history.length > 0) {
        renderCanvas(canvas, history, tradesRef.current, viewState)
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
