// DOMPanel — live DOM ladder showing top bids and asks
// No business logic; renders orderBook prop directly

import { useRef, useEffect, useState } from 'react'
import type { OrderBook } from '../types'

const TOP_LEVELS = 15

interface DOMPanelProps {
  orderBook: OrderBook | null
  isConnected: boolean
}

export function DOMPanel({ orderBook, isConnected }: DOMPanelProps) {
  const panelRef  = useRef<HTMLDivElement>(null)
  const midRowRef = useRef<HTMLDivElement>(null)
  const [meterY, setMeterY] = useState<number | null>(null)

  // Track the actual rendered position of the MID row within the panel
  useEffect(() => {
    const panel  = panelRef.current
    const midRow = midRowRef.current
    if (!panel || !midRow) return
    const panelRect = panel.getBoundingClientRect()
    const rowRect   = midRow.getBoundingClientRect()
    setMeterY(rowRect.top - panelRect.top + rowRect.height / 2)
  }, [orderBook])

  if (!orderBook) {
    return (
      <div className="h-full bg-[#0a0a0a] flex items-center justify-center font-mono text-sm text-[#444]">
        {isConnected ? 'loading...' : 'connecting...'}
      </div>
    )
  }

  // Asks: take top 15 (lowest ask prices), display high→low so spread is at bottom
  const asks = orderBook.asks.slice(0, TOP_LEVELS).reverse()
  // Bids: already sorted high→low; take top 15 so spread is at top
  const bids = orderBook.bids.slice(0, TOP_LEVELS)

  const bestBid = orderBook.bids[0]?.price
  const bestAsk = orderBook.asks[0]?.price
  const spread = bestBid !== undefined && bestAsk !== undefined
    ? (bestAsk - bestBid).toFixed(2)
    : '—'
  const midNum = bestBid !== undefined && bestAsk !== undefined
    ? (bestBid + bestAsk) / 2
    : null
  const mid = midNum !== null ? midNum.toFixed(2) : '—'

  return (
    <div ref={panelRef} className="h-full bg-[#0a0a0a] flex flex-col font-mono text-xs overflow-hidden select-none relative">
      {/* Vertical meter bar — right edge, full height, tracks MID row position */}
      <div
        className="absolute right-0 top-0 w-2 h-full bg-[#111] z-10 pointer-events-none"
        aria-hidden="true"
      >
        {meterY !== null && (
          <div
            className="absolute right-0 w-2 bg-[#FFD700]"
            style={{
              top: meterY - 6,
              height: '12px',
            }}
          />
        )}
      </div>

      {/* Column headers */}
      <div className="flex justify-between px-3 py-2 text-gray-300 font-semibold text-[10px] tracking-widest border-b border-[#1a1a1a] flex-shrink-0">
        <span>PRICE</span>
        <span>QTY</span>
      </div>

      {/* Asks — high price at top, lowest ask nearest spread
           flex-grow spacer pushes rows to the bottom */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="flex-grow" />
        {asks.map(l => (
          <div
            key={l.price}
            className="flex justify-between px-3 py-[2px] flex-shrink-0"
          >
            <span className="text-[#FF7043] font-medium">{l.price.toFixed(2)}</span>
            <span className="text-gray-200">{l.quantity.toFixed(3)}</span>
          </div>
        ))}
      </div>

      {/* MID row — gold highlight; ref used for meter position tracking */}
      <div
        ref={midRowRef}
        className="flex justify-between px-3 py-[5px] border-y border-[#1a1a1a] flex-shrink-0"
        style={{ background: 'rgba(255,215,0,0.15)', borderLeft: '3px solid #FFD700' }}
      >
        <span className="text-[#FFD700] font-bold">MID&nbsp;{mid}</span>
        <span className="text-gray-400 text-[10px]">SPR&nbsp;{spread}</span>
      </div>

      {/* Bids — highest bid at top, lowest at bottom */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {bids.map(l => (
          <div
            key={l.price}
            className="flex justify-between px-3 py-[2px]"
          >
            <span className="text-[#4FC3F7] font-medium">{l.price.toFixed(2)}</span>
            <span className="text-gray-200">{l.quantity.toFixed(3)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
