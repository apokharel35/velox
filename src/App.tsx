import { useState, useRef } from 'react'
import type { Timeframe } from './types'
import { useOrderBook } from './hooks/useOrderBook'
import { Chart } from './components/Chart'
import { DOMPanel } from './components/DOMPanel'
import { TimeframeSelector } from './components/TimeframeSelector'

export default function App() {
  const { orderBook, latestTrade, isConnected, error } = useOrderBook('BTCUSDT')
  const [timeframe, setTimeframe] = useState<Timeframe>('1m')
  const [domWidth, setDomWidth] = useState(300)
  const containerRef = useRef<HTMLDivElement>(null)

  const onDividerMouseDown = (e: { preventDefault(): void }) => {
    e.preventDefault()
    const container = containerRef.current
    if (!container) return

    document.body.style.cursor = 'ew-resize'

    const onMouseMove = (ev: MouseEvent) => {
      const rect = container.getBoundingClientRect()
      const newWidth = Math.min(600, Math.max(150, rect.right - ev.clientX))
      setDomWidth(newWidth)
    }

    const onMouseUp = () => {
      document.body.style.cursor = ''
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
  }

  return (
    <div className="w-screen h-screen bg-[#0a0a0a] overflow-hidden flex flex-col">
      {/* Status bar */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-[#1a1a1a] font-mono text-sm flex-shrink-0">
        <span className="text-white">BTCUSDT PERP</span>
        <span className="text-[#333]">—</span>
        <span className={isConnected ? 'text-[#52b788]' : 'text-[#e07a5f]'}>
          {isConnected ? 'LIVE' : 'CONNECTING...'}
        </span>
        {error && <span className="text-[#e07a5f] text-xs ml-2">{error}</span>}
        <span className="text-[#333] ml-2">—</span>
        <TimeframeSelector value={timeframe} onChange={setTimeframe} />
      </div>

      {/* Main layout: Chart | drag handle | DOM panel */}
      <div ref={containerRef} className="flex flex-1 min-h-0 overflow-hidden">
        <div className="flex-1 min-w-0 overflow-hidden">
          <Chart orderBook={orderBook} latestTrade={latestTrade} timeframe={timeframe} />
        </div>

        {/* Resizable divider */}
        <div
          className="w-1 cursor-col-resize bg-gray-700 hover:bg-blue-500 active:bg-blue-400 transition-colors select-none flex-shrink-0"
          onMouseDown={onDividerMouseDown}
        />

        {/* DOM panel — explicit pixel width, resized by drag */}
        <div
          className="min-w-0 overflow-hidden flex-shrink-0"
          style={{ width: domWidth }}
        >
          <DOMPanel orderBook={orderBook} isConnected={isConnected} />
        </div>
      </div>
    </div>
  )
}
