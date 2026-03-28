// Subscribes to live aggTrade stream for a given symbol
// Accumulates trades within the visible time window

import type { Trade, Symbol } from '../types'

export interface UseTradesResult {
  trades: Trade[]
  isConnected: boolean
  error: string | null
}

// TODO: implement in Phase 1
export function useTrades(symbol: Symbol): UseTradesResult {
  void symbol
  return {
    trades: [],
    isConnected: false,
    error: null,
  }
}
