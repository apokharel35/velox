// Canvas 2D renderer for the order flow visualizer
// Draws: depth lines, current price line, trade markers, price/time axes

import type { OrderBook, Trade, RendererConfig, ViewState } from '../types'

export interface CanvasRenderer {
  resize(width: number, height: number): void
  render(orderBook: OrderBook, trades: Trade[], viewState: ViewState): void
  destroy(): void
}

// TODO: implement in Phase 1
export function createCanvasRenderer(
  canvas: HTMLCanvasElement,
  config: RendererConfig,
): CanvasRenderer {
  void canvas
  void config
  throw new Error('Not implemented')
}
