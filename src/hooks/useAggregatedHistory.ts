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

export function useAggregatedHistory(
  orderBook: OrderBook | null,
  timeframe: Timeframe,
): AggregatedSnapshot[] {
  const bucketsRef = useRef<AggregatedSnapshot[]>([])
  const [, forceUpdate] = useState(0)

  useEffect(() => {
    if (!orderBook) return

    const bestBid = orderBook.bids[0]?.price
    const bestAsk = orderBook.asks[0]?.price
    if (bestBid === undefined || bestAsk === undefined) return

    const mid = (bestBid + bestAsk) / 2
    const now = Date.now()
    const bucketMs = BUCKET_MS[timeframe]
    const bucketStart = Math.floor(now / bucketMs) * bucketMs

    const buckets = bucketsRef.current
    const current = buckets[buckets.length - 1]

    if (!current || current.openTime !== bucketStart) {
      // Close the previous partial bucket
      if (current) current.isPartial = false

      // Open a new bucket
      const newBucket: AggregatedSnapshot = {
        bids: orderBook.bids.map(l => ({ ...l })),
        asks: orderBook.asks.map(l => ({ ...l })),
        midOpen:  mid,
        midHigh:  mid,
        midLow:   mid,
        midClose: mid,
        openTime: bucketStart,
        isPartial: true,
      }
      buckets.push(newBucket)
      if (buckets.length > MAX_BUCKETS) buckets.shift()
    } else {
      // Merge into current partial bucket: keep max quantity per price level
      current.bids = mergeLevels(current.bids, orderBook.bids)
      current.asks = mergeLevels(current.asks, orderBook.asks)
      current.midHigh  = Math.max(current.midHigh, mid)
      current.midLow   = Math.min(current.midLow, mid)
      current.midClose = mid
    }

    forceUpdate(n => n + 1)
  }, [orderBook, timeframe])

  // Reset buckets when timeframe changes
  useEffect(() => {
    bucketsRef.current = []
    forceUpdate(n => n + 1)
  }, [timeframe])

  return bucketsRef.current
}
