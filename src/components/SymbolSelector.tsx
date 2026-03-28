// SymbolSelector — lets the user pick a trading symbol
// Passes selection up; no data fetching here

import type { Symbol } from '../types'

interface SymbolSelectorProps {
  value: Symbol
  onChange: (symbol: Symbol) => void
}

const SYMBOLS: Symbol[] = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT']

// TODO: implement in Phase 1
export default function SymbolSelector({ value, onChange }: SymbolSelectorProps) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="bg-transparent text-[#888888] font-mono text-sm border border-[#1a1a1a] px-2 py-1"
    >
      {SYMBOLS.map((s) => (
        <option key={s} value={s}>{s}</option>
      ))}
    </select>
  )
}
