// DOMPanel — live DOM ladder showing top bids and asks
// No business logic; renders orderBook prop directly

import { useRef, useEffect, useState } from 'react'
import type { OrderBook } from '../types'

function getTickSize(visibleLevels: number): number {
  if (visibleLevels <= 20) return 0.10
  if (visibleLevels <= 35) return 0.50
  if (visibleLevels <= 50) return 1.00
  return 2.00
}

interface DOMPanelProps {
  orderBook: OrderBook | null
  isConnected: boolean
}

export function DOMPanel({ orderBook, isConnected }: DOMPanelProps) {
  const panelRef  = useRef<HTMLDivElement>(null)
  const midRowRef = useRef<HTMLDivElement>(null)
  const [meterY, setMeterY] = useState<number | null>(null)
  const [visibleLevels, setVisibleLevels] = useState(15)
  const [panelHeight, setPanelHeight] = useState(600)

  // Track panel height for fixed row sizing
  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const obs = new ResizeObserver(() => setPanelHeight(panel.clientHeight))
    obs.observe(panel)
    return () => obs.disconnect()
  }, [])

  // Scroll to expand/shrink visible levels — attached once on mount
  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setVisibleLevels(v => Math.min(50, Math.max(5, v + (e.deltaY > 0 ? 1 : -1))))
    }
    panel.addEventListener('wheel', onWheel, { passive: false })
    return () => panel.removeEventListener('wheel', onWheel)
  }, [])

  // Track the actual rendered position of the MID row within the panel
  useEffect(() => {
    const panel  = panelRef.current
    const midRow = midRowRef.current
    if (!panel || !midRow) return
    const panelRect = panel.getBoundingClientRect()
    const rowRect   = midRow.getBoundingClientRect()
    setMeterY(rowRect.top - panelRect.top + rowRect.height / 2)
  }, [orderBook, visibleLevels])

  if (!orderBook) {
    return (
      <div ref={panelRef} className="h-full bg-[#0a0a0a] flex items-center justify-center font-mono text-sm text-[#444]">
        {isConnected ? 'loading...' : 'connecting...'}
      </div>
    )
  }

  const bestBid = orderBook.bids[0]?.price
  const bestAsk = orderBook.asks[0]?.price

  if (bestBid === undefined || bestAsk === undefined) {
    return (
      <div ref={panelRef} className="h-full bg-[#0a0a0a] flex items-center justify-center font-mono text-sm text-[#444]">
        loading...
      </div>
    )
  }

  const spread = (bestAsk - bestBid).toFixed(2)
  const mid    = ((bestBid + bestAsk) / 2).toFixed(2)

  const headerHeight = 36
  const midRowHeight = 32
  const availableHeight = panelHeight - headerHeight - midRowHeight
  const rowHeight = Math.max(14, Math.floor(availableHeight / 2 / visibleLevels))
  const TICK = getTickSize(visibleLevels)

  // Integer tick keys to avoid float precision issues
  const bestBidTick = Math.round(bestBid / TICK)
  const bestAskTick = Math.round(bestAsk / TICK)

  const bidMap = new Map<number, number>()
  for (const l of orderBook.bids) bidMap.set(Math.round(l.price / TICK), l.quantity)
  const askMap = new Map<number, number>()
  for (const l of orderBook.asks) askMap.set(Math.round(l.price / TICK), l.quantity)

  // Ask ticks: highest first (top of panel), down to bestAsk at bottom of ask section
  const askTicks: number[] = []
  for (let t = bestAskTick + visibleLevels - 1; t >= bestAskTick; t--) askTicks.push(t)

  // Bid ticks: highest bid at top, descending
  const bidTicks: number[] = []
  for (let t = bestBidTick; t >= bestBidTick - (visibleLevels - 1); t--) bidTicks.push(t)

  return (
    <div ref={panelRef} className="h-full bg-[#0a0a0a] flex flex-col font-mono text-xs overflow-hidden select-none relative">
      {/* Vertical meter bar */}
      <div
        className="absolute right-0 top-0 w-2 h-full bg-[#111] z-10 pointer-events-none"
        aria-hidden="true"
      >
        {meterY !== null && (
          <div
            className="absolute right-0 w-2 bg-[#FFD700]"
            style={{ top: meterY - 6, height: '12px' }}
          />
        )}
      </div>

      {/* Column headers */}
      <div className="flex justify-between px-3 py-2 text-gray-300 font-semibold text-[10px] tracking-widest border-b border-[#1a1a1a] flex-shrink-0">
        <span>PRICE</span>
        <span>QTY</span>
      </div>

      {/* Asks — justify-end so rows stack from bottom up */}
      <div className="flex-1 min-h-0 flex flex-col justify-end overflow-hidden">
        {askTicks.map(t => {
          const qty = askMap.get(t)
          return (
            <div
              key={t}
              className="flex justify-between px-3 items-center flex-shrink-0"
              style={{ height: rowHeight }}
            >
              <span className="text-[#FF7043] font-medium">{(t * TICK).toFixed(2)}</span>
              <span className={qty !== undefined ? 'text-gray-200' : 'text-[#333]'}>
                {qty !== undefined ? qty.toFixed(3) : '—'}
              </span>
            </div>
          )
        })}
      </div>

      {/* MID row */}
      <div
        ref={midRowRef}
        className="flex justify-between px-3 py-[5px] border-y border-[#1a1a1a] flex-shrink-0"
        style={{ background: 'rgba(255,215,0,0.15)', borderLeft: '3px solid #FFD700' }}
      >
        <span className="text-[#FFD700] font-bold">MID&nbsp;{mid}</span>
        <span className="text-gray-400 text-[10px]">SPR&nbsp;{spread}</span>
      </div>

      {/* Bids */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {bidTicks.map(t => {
          const qty = bidMap.get(t)
          return (
            <div
              key={t}
              className="flex justify-between px-3 items-center flex-shrink-0"
              style={{ height: rowHeight }}
            >
              <span className="text-[#4FC3F7] font-medium">{(t * TICK).toFixed(2)}</span>
              <span className={qty !== undefined ? 'text-gray-200' : 'text-[#333]'}>
                {qty !== undefined ? qty.toFixed(3) : '—'}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
