// Binance USDM Futures WebSocket service
// depth20@500ms: full top-20 book snapshot every 500ms — no REST, no delta buffering

import type { OrderBook, Trade, Symbol } from '../types'
import { parseDepth20 } from './orderBookParser'
import type { RawDepth20Message, RawAggTradeMessage } from './orderBookParser'

export type OrderBookCallback = (orderBook: OrderBook) => void
export type TradeCallback = (trade: Trade) => void
export type ConnectionCallback = () => void
export type ErrorCallback = (err: string) => void

export interface BinanceWebSocketService {
  connect(symbol: Symbol): void
  disconnect(): void
  onOrderBook(cb: OrderBookCallback): void
  onTrade(cb: TradeCallback): void
  onConnect(cb: ConnectionCallback): void
  onDisconnect(cb: ConnectionCallback): void
  onError(cb: ErrorCallback): void
}

const FSTREAM_BASE = 'wss://fstream.binance.com'
const MAX_RECONNECT_DELAY_MS = 30_000

export function createBinanceWebSocket(): BinanceWebSocketService {
  let ws: WebSocket | null = null
  let orderBookCb: OrderBookCallback | null = null
  let tradeCb: TradeCallback | null = null
  let connectCb: ConnectionCallback | null = null
  let disconnectCb: ConnectionCallback | null = null
  let errorCb: ErrorCallback | null = null

  let currentSymbol: Symbol | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let reconnectDelay = 1_000
  let stopped = false
  let initialized = false

  function clearReconnectTimer() {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
  }

  function handleDepth20(data: RawDepth20Message) {
    const book = parseDepth20(data)
    if (!initialized) {
      initialized = true
      console.log('[velox] book initialized — bids:', book.bids.length, 'asks:', book.asks.length,
        'best bid:', book.bids[0]?.price, 'best ask:', book.asks[0]?.price)
      connectCb?.()
    }
    orderBookCb?.(book)
  }

  function handleAggTrade(data: RawAggTradeMessage) {
    const trade: Trade = {
      id: data.a ?? 0,
      price: parseFloat(data.p),
      quantity: parseFloat(data.q),
      isBuyerMaker: data.m,
      time: data.T ?? Date.now(),
    }
    tradeCb?.(trade)
  }

  function openConnection(symbol: Symbol) {
    const sym = symbol.toLowerCase()
    const url = `${FSTREAM_BASE}/stream?streams=${sym}@depth20@500ms/${sym}@aggTrade`
    console.log('[velox] opening WebSocket:', url)
    ws = new WebSocket(url)

    ws.onopen = () => {
      console.log('[velox] WebSocket open')
      reconnectDelay = 1_000
    }

    ws.onmessage = (event: MessageEvent<string>) => {
      let msg: { stream?: string; data?: unknown } = {}
      try {
        msg = JSON.parse(event.data) as { stream?: string; data?: unknown }
      } catch (err) {
        console.error('[velox] JSON parse error:', err, event.data?.slice(0, 200))
        return
      }

      if (!msg.stream || msg.data === undefined) {
        // subscription confirmation or ping — ignore
        return
      }

      try {
        if (msg.stream.includes('depth')) {
          handleDepth20(msg.data as RawDepth20Message)
        } else if (msg.stream.includes('aggTrade')) {
          handleAggTrade(msg.data as RawAggTradeMessage)
        }
      } catch (err) {
        console.error('[velox] handler error on stream', msg.stream, err)
      }
    }

    ws.onclose = (event) => {
      console.log('[velox] WebSocket closed, code:', event.code, 'wasClean:', event.wasClean)
      initialized = false
      disconnectCb?.()
      if (!stopped) scheduleReconnect()
    }

    ws.onerror = () => {
      console.error('[velox] WebSocket error')
      errorCb?.('WebSocket error — check console')
      ws?.close()
    }
  }

  function scheduleReconnect() {
    clearReconnectTimer()
    if (stopped || !currentSymbol) return
    console.log(`[velox] reconnecting in ${reconnectDelay}ms`)
    const sym = currentSymbol
    reconnectTimer = setTimeout(() => {
      if (!stopped) openConnection(sym)
    }, reconnectDelay)
    reconnectDelay = Math.min(reconnectDelay * 2, MAX_RECONNECT_DELAY_MS)
  }

  return {
    connect(symbol: Symbol) {
      stopped = false
      currentSymbol = symbol
      initialized = false
      openConnection(symbol)
    },

    disconnect() {
      stopped = true
      clearReconnectTimer()
      ws?.close()
      ws = null
      initialized = false
    },

    onOrderBook(cb) { orderBookCb = cb },
    onTrade(cb) { tradeCb = cb },
    onConnect(cb) { connectCb = cb },
    onDisconnect(cb) { disconnectCb = cb },
    onError(cb) { errorCb = cb },
  }
}
