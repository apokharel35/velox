// Shared TypeScript interfaces for Velox

export interface OrderBookLevel {
  price: number
  quantity: number
}

export interface OrderBook {
  lastUpdateId: number
  bids: OrderBookLevel[]
  asks: OrderBookLevel[]
  mid?: number
}

export interface Trade {
  id: number
  price: number
  quantity: number
  isBuyerMaker: boolean // false = buy (aggressive), true = sell (aggressive)
  time: number
  columnIndex?: number
}

export type Symbol = string // e.g. "BTCUSDT"

export type Timeframe = '30s' | '1m' | '5m' | '15m' | '30m' | '1h'

export interface AggregatedSnapshot {
  // Best bid/ask per price level across all raw snapshots in this bucket.
  // For each price level, store the maximum quantity seen (shows peak liquidity).
  bids: OrderBookLevel[]
  asks: OrderBookLevel[]
  // Mid price at open, high, low, close of this bucket
  midOpen: number
  midHigh: number
  midLow: number
  midClose: number
  // Timestamp of bucket open
  openTime: number
  // Whether this bucket is still accumulating (current live bucket)
  isPartial: boolean
}

export interface RendererConfig {
  width: number
  height: number
  backgroundColor: string
  gridColor: string
  bidColor: string
  askColor: string
  priceLineColor: string
  tradeBuyColor: string
  tradeSellColor: string
}

export interface ViewState {
  symbol: Symbol
  priceMin: number
  priceMax: number
  timeWindowMs: number
}
