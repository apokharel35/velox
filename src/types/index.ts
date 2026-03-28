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
