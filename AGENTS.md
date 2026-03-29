# Velox — Implementation Decisions

## Scroll Behavior
- Wheel (no modifier): zoom price range. Up = zoom in (min $4), down = zoom out (max $100).
- Shift + wheel: horizontal pan. ScrollDown = older data (increase offsetX). ScrollUp = newer.
- Ctrl/Cmd + wheel: time zoom (columnWidth). Up = wider columns (1–20px, default 3).
- When priceRange changes, reset stablePriceMin/Max to null.

## Drag Behavior (TradingView-style)
- dx = e.clientX - dragStartX (positive = moved right)
- Convert to columns: columnDelta = dx / columnWidth
- CORRECT formula: newOffsetX = Math.max(0, dragStartOffsetX + columnDelta)
- Drag right = older data (offsetX increases). Drag left = back to present.
- Cap: Math.min(history.length - 1, newOffsetX)
- Cursor: crosshair default, grabbing on mousedown.
- mousemove and mouseup on WINDOW not canvas.

## Release / Paused Behavior
- On mouse release, offsetX stays fixed. Live data continues accumulating off-screen.
- Show ⏸ PAUSED indicator when offsetX > 0.
- Show ▶ LIVE button — clicking sets offsetX = 0.

## Column Rendering
- Each 500ms snapshot = columnWidth pixels (default 3).
- visibleColumns = Math.ceil(chartWidth / cw)
- colToX(absIdx) = chartWidth - (endIdx - absIdx) * cw
- Price path plots at column center: colToX(i) + cw / 2
- Trade bubbles also at column center.

## Price Anchor (Stable Y-axis)
- stablePriceMin/Max are module-level, persist across renders.
- Reset on zoom change (priceRange !== lastPriceRange).
- When price exits window: minimal snap — land 3% from the exited edge (NOT snap to center).
- When price is in outer 30% of window: smooth lerp anchor at 0.03/frame toward centering baseMid.
- These two together eliminate large jumps: lerp prevents most exits; snap is tiny when it fires.
- priceOffset (vertical pan) applied on top of stable anchor — does not disturb it.

## History Buffer
- MAX_HISTORY = 1000 snapshots.
- shiftCount tracks total shifts — absolute columnIndex survives array shifts.
- Trade columnIndex = shiftCount + history.length - 1 at capture time.

## No scrollbars.
## Timeframe / Aggregation
- Timeframes: 30s | 1m | 5m | 15m | 30m | 1h
- Each bucket = BUCKET_MS[timeframe] wall-clock aligned (Math.floor(now/ms)*ms)
- Aggregation: max quantity per price level across all snapshots in bucket
- Price path uses midClose (closing mid of bucket)
- MAX_BUCKETS = 1000 regardless of timeframe
- shiftCount passed to renderCanvas is always 0 for aggregated history
- Timeframe state lives in App.tsx, flows down as prop to Chart and TimeframeSelector
