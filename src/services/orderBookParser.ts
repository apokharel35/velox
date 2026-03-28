// Parses raw Binance depth20 snapshot messages into OrderBook state.
// depth20@500ms sends the complete current top-20 book on every message — no deltas.
//
// USDM futures combined-stream wrapper:
//   { stream: "btcusdt@depth20@500ms", data: { bids: [...], asks: [...] } }

import type { OrderBook, OrderBookLevel } from '../types'

export interface RawDepth20Message {
  b: [string, string][]  // bids
  a: [string, string][]  // asks
  lastUpdateId?: number
}

export interface RawAggTradeMessage {
  p: string   // price
  q: string   // quantity
  m: boolean  // true = sell (buyer is maker), false = buy
  a?: number  // aggregate trade id
  T?: number  // trade time
}

export function parseLevels(raw: [string, string][]): OrderBookLevel[] {
  return raw.map(([price, qty]) => ({
    price: parseFloat(price),
    quantity: parseFloat(qty),
  }))
}

export function parseDepth20(raw: RawDepth20Message): OrderBook {
  if (!raw.b || !raw.a) {
    console.error('[velox] parseDepth20: unexpected message shape', raw)
    throw new Error(`depth20 message missing b/a — got keys: ${Object.keys(raw).join(', ')}`)
  }
  return {
    lastUpdateId: raw.lastUpdateId ?? 0,
    bids: parseLevels(raw.b),
    asks: parseLevels(raw.a),
  }
}
