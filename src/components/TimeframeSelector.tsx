import type { Timeframe } from '../types'

const TIMEFRAMES: Timeframe[] = ['30s', '1m', '5m', '15m', '30m', '1h']

interface TimeframeSelectorProps {
  value: Timeframe
  onChange: (tf: Timeframe) => void
}

export function TimeframeSelector({ value, onChange }: TimeframeSelectorProps) {
  return (
    <div className="flex gap-1">
      {TIMEFRAMES.map(tf => (
        <button
          key={tf}
          onClick={() => onChange(tf)}
          className={`px-2 py-1 text-xs font-mono border transition-colors ${
            value === tf
              ? 'bg-[#FFD700] text-black border-[#FFD700]'
              : 'bg-transparent text-[#888] border-[#1a1a1a] hover:text-white hover:border-[#444]'
          }`}
        >
          {tf}
        </button>
      ))}
    </div>
  )
}
