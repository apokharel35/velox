import { useRef, useEffect, useState } from 'react'
import type { OrderBook, Timeframe, AggregatedSnapshot, OrderBookLevel } from '../types'

const BUCKET_MS: Record<Timeframe, number> = {
  '30s':  30_000,
  '1m':   60_000,
  '5m':   300_000,
  '15m':  900_000,
  '30m':  1_800_000,
  '1h':   3_600_000,
}

const MAX_BUCKETS = 1000
const MAX_RAW     = 5_000  // ~42 min at 500ms

interface RawEntry { orderBook: OrderBook; ts: number }

function mergeLevels(
  existing: OrderBookLevel[],
  incoming: OrderBookLevel[],
): OrderBookLevel[] {
  const map = new Map<number, number>()
  for (const l of existing) map.set(l.price, l.quantity)
  for (const l of incoming) {
    const prev = map.get(l.price) ?? 0
    map.set(l.price, Math.max(prev, l.quantity))
  }
  return Array.from(map.entries())
    .map(([price, quantity]) => ({ price, quantity }))
    .sort((a, b) => b.price - a.price)
}

function buildBuckets(raw: RawEntry[], bucketMs: number): AggregatedSnapshot[] {
  const buckets: AggregatedSnapshot[] = []
  for (const entry of raw) {
    const { orderBook, ts } = entry
    const bestBid = orderBook.bids[0]?.price
    const bestAsk = orderBook.asks[0]?.price
    if (bestBid === undefined || bestAsk === undefined) continue

    const mid = (bestBid + bestAsk) / 2
    const bucketStart = Math.floor(ts / bucketMs) * bucketMs
    const current = buckets[buckets.length - 1]

    if (!current || current.openTime !== bucketStart) {
      if (current) current.isPartial = false
      buckets.push({
        bids:      orderBook.bids.map(l => ({ ...l })),
        asks:      orderBook.asks.map(l => ({ ...l })),
        midOpen:   mid,
        midHigh:   mid,
        midLow:    mid,
        midClose:  mid,
        openTime:  bucketStart,
        isPartial: true,
      })
      if (buckets.length > MAX_BUCKETS) buckets.shift()
    } else {
      current.bids     = mergeLevels(current.bids, orderBook.bids)
      current.asks     = mergeLevels(current.asks, orderBook.asks)
      current.midHigh  = Math.max(current.midHigh, mid)
      current.midLow   = Math.min(current.midLow, mid)
      current.midClose = mid
    }
  }
  return buckets
}

export function useAggregatedHistory(
  orderBook: OrderBook | null,
  timeframe: Timeframe,
): AggregatedSnapshot[] {
  const bucketsRef   = useRef<AggregatedSnapshot[]>([])
  const rawRef       = useRef<RawEntry[]>([])
  const timeframeRef = useRef(timeframe)
  timeframeRef.current = timeframe

  const [, forceUpdate] = useState(0)

  // Accumulate raw snapshots and update current bucket — no timeframe dep
  useEffect(() => {
    if (!orderBook) return

    const bestBid = orderBook.bids[0]?.price
    const bestAsk = orderBook.asks[0]?.price
    if (bestBid === undefined || bestAsk === undefined) return

    const ts = Date.now()
    rawRef.current.push({ orderBook, ts })
    if (rawRef.current.length > MAX_RAW) rawRef.current.shift()

    const mid = (bestBid + bestAsk) / 2
    const bucketMs    = BUCKET_MS[timeframeRef.current]
    const bucketStart = Math.floor(ts / bucketMs) * bucketMs

    const buckets = bucketsRef.current
    const current = buckets[buckets.length - 1]

    if (!current || current.openTime !== bucketStart) {
      if (current) current.isPartial = false
      buckets.push({
        bids:      orderBook.bids.map(l => ({ ...l })),
        asks:      orderBook.asks.map(l => ({ ...l })),
        midOpen:   mid,
        midHigh:   mid,
        midLow:    mid,
        midClose:  mid,
        openTime:  bucketStart,
        isPartial: true,
      })
      if (buckets.length > MAX_BUCKETS) buckets.shift()
    } else {
      current.bids     = mergeLevels(current.bids, orderBook.bids)
      current.asks     = mergeLevels(current.asks, orderBook.asks)
      current.midHigh  = Math.max(current.midHigh, mid)
      current.midLow   = Math.min(current.midLow, mid)
      current.midClose = mid
    }

    forceUpdate(n => n + 1)
  }, [orderBook])

  // Re-aggregate in-place when timeframe changes — preserves array reference
  useEffect(() => {
    const rebuilt = buildBuckets(rawRef.current, BUCKET_MS[timeframe])
    bucketsRef.current.length = 0
    for (const b of rebuilt) bucketsRef.current.push(b)
    forceUpdate(n => n + 1)
  }, [timeframe])

  return bucketsRef.current
}
