// Subscribes to live order book updates for a given symbol
// Maintains local state, returns current OrderBook snapshot

import { useState, useEffect, useRef } from 'react'
import type { OrderBook, Symbol } from '../types'
import { createBinanceWebSocket } from '../services/binanceWebSocket'
import type { BinanceWebSocketService } from '../services/binanceWebSocket'

export interface UseOrderBookResult {
  orderBook: OrderBook | null
  isConnected: boolean
  error: string | null
}

export function useOrderBook(symbol: Symbol): UseOrderBookResult {
  const [orderBook, setOrderBook] = useState<OrderBook | null>(null)
  const [isConnected, setIsConnected] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const serviceRef = useRef<BinanceWebSocketService | null>(null)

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

    service.onError(err => {
      setError(err)
    })

    service.connect(symbol)

    return () => {
      service.disconnect()
      serviceRef.current = null
      setIsConnected(false)
      setOrderBook(null)
    }
  }, [symbol])

  return { orderBook, isConnected, error }
}
