// Subscribes to live order book updates for a given symbol
// Maintains local state, returns current OrderBook snapshot

import { useState, useEffect, useRef } from 'react'
import type { OrderBook, Trade, Symbol } from '../types'
import { createBinanceWebSocket } from '../services/binanceWebSocket'
import type { BinanceWebSocketService } from '../services/binanceWebSocket'

export interface VolumeLevel {
  buyVol: number
  sellVol: number
}

export interface UseOrderBookResult {
  orderBook: OrderBook | null
  latestTrade: Trade | null
  isConnected: boolean
  error: string | null
  volumeProfile: Map<number, VolumeLevel>
}

const MAX_VOLUME_LEVELS = 5000

export function useOrderBook(symbol: Symbol): UseOrderBookResult {
  const [orderBook, setOrderBook] = useState<OrderBook | null>(null)
  const [latestTrade, setLatestTrade] = useState<Trade | null>(null)
  const [isConnected, setIsConnected] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const serviceRef = useRef<BinanceWebSocketService | null>(null)
  const volumeProfileRef = useRef<Map<number, VolumeLevel>>(new Map())

  useEffect(() => {
    const service = createBinanceWebSocket()
    serviceRef.current = service

    service.onConnect(() => {
      setIsConnected(true)
      setError(null)
    })

    service.onDisconnect(() => {
      setIsConnected(false)
    })

    service.onOrderBook(book => {
      setOrderBook(book)
    })

    service.onTrade(trade => {
      setLatestTrade(trade)

      // Accumulate volume profile keyed by price rounded to 0.1
      const priceKey = Math.round(trade.price * 10) / 10
      const profile = volumeProfileRef.current
      const existing = profile.get(priceKey) ?? { buyVol: 0, sellVol: 0 }
      if (trade.isBuyerMaker) {
        profile.set(priceKey, { ...existing, sellVol: existing.sellVol + trade.quantity })
      } else {
        profile.set(priceKey, { ...existing, buyVol: existing.buyVol + trade.quantity })
      }

      // Cap map size by evicting oldest entries
      if (profile.size > MAX_VOLUME_LEVELS) {
        for (const key of profile.keys()) {
          profile.delete(key)
          if (profile.size <= MAX_VOLUME_LEVELS) break
        }
      }
      // TODO: Phase 2 render
    })

    service.onError(err => {
      setError(err)
    })

    service.connect(symbol)

    return () => {
      service.disconnect()
      serviceRef.current = null
      setIsConnected(false)
      setOrderBook(null)
      setLatestTrade(null)
    }
  }, [symbol])

  return { orderBook, latestTrade, isConnected, error, volumeProfile: volumeProfileRef.current }
}
