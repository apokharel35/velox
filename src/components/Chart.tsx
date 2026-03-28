// Chart — wires order book + trade data into the canvas renderer
// No business logic here; delegates all rendering to canvasRenderer

import type { Symbol } from '../types'

interface ChartProps {
  symbol: Symbol
}

// TODO: implement in Phase 1
export default function Chart({ symbol }: ChartProps) {
  void symbol
  return (
    <canvas
      style={{ display: 'block', width: '100%', height: '100%' }}
    />
  )
}
