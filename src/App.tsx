import { useOrderBook } from './hooks/useOrderBook'

export default function App() {
  const { orderBook, isConnected, error } = useOrderBook('BTCUSDT')

  return (
    <div className="w-screen h-screen bg-[#0a0a0a] text-[#888888] font-mono text-sm p-6">
      <div className="mb-6">
        <span className="text-white text-base">BTCUSDT PERP</span>
        <span className="mx-2">—</span>
        <span className={isConnected ? 'text-[#52b788]' : 'text-[#e07a5f]'}>
          {isConnected ? 'CONNECTED' : 'CONNECTING...'}
        </span>
        {error && <div className="mt-2 text-[#e07a5f] text-xs break-all">{error}</div>}
      </div>

      {orderBook ? (
        <div className="flex gap-16">
          <div>
            <div className="text-[#444] mb-2 text-xs tracking-widest">ASKS</div>
            {orderBook.asks.slice(0, 5).reverse().map(l => (
              <div key={l.price} className="text-[#e07a5f]">
                {l.price.toFixed(2).padStart(10)}{' '}
                <span className="text-[#555]">{l.quantity.toFixed(4)}</span>
              </div>
            ))}
            <div className="my-1 border-t border-[#1a1a1a]" />
            {orderBook.bids.slice(0, 5).map(l => (
              <div key={l.price} className="text-[#52b788]">
                {l.price.toFixed(2).padStart(10)}{' '}
                <span className="text-[#555]">{l.quantity.toFixed(4)}</span>
              </div>
            ))}
            <div className="text-[#444] mt-2 text-xs tracking-widest">BIDS</div>
          </div>

          <div className="text-[#444] text-xs">
            <div>lastUpdateId: {orderBook.lastUpdateId}</div>
            <div>bid levels: {orderBook.bids.length}</div>
            <div>ask levels: {orderBook.asks.length}</div>
          </div>
        </div>
      ) : (
        <div className="text-[#444]">waiting for order book snapshot...</div>
      )}
    </div>
  )
}
