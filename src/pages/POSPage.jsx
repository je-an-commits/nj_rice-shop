import { useState, useEffect, useMemo } from 'react'
import { Search, Plus, Minus, Trash2, Loader2, CheckCircle2, AlertCircle, ShoppingCart, X, Printer, Usb } from 'lucide-react'
import { getProducts, getCategories, getBranches, getInventory, getTaxSettings, getReceiptSettings, createOrder, escapeHtml } from '../lib/api'
import { getThermalPrinter, requestPrinter, disconnectPrinter as disconnectThermalPrinter, printReceipt } from '../lib/printing'
import { useAuth } from '../context/AuthContext'
import usePageTitle from '../usePageTitle'
import '../styles/print.css'

const PAYMENT_METHODS = ['Cash', 'Card', 'GCash', 'Bank Transfer']

export default function POSPage() {
  usePageTitle('POS')
  const { user, profile } = useAuth()
  const isAdmin = profile?.role === 'Admin'

  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [branches, setBranches] = useState([])
  const [selectedBranch, setSelectedBranch] = useState('')
  const [inventory, setInventory] = useState([])
  const [taxSettings, setTaxSettings] = useState({ rate: 0, include_in_price: true })
  const [receiptSettings, setReceiptSettings] = useState({ header: '', footer: '', show_tax: true, show_address: false })
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState('all')
  const [cart, setCart] = useState([])
  const [payment, setPayment] = useState(null)
  const [checkingOut, setCheckingOut] = useState(false)
  const [tendered, setTendered] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('Cash')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)
  const [hasPrinter, setHasPrinter] = useState(false)

  useEffect(() => {
    getThermalPrinter().then((d) => setHasPrinter(!!d)).catch(() => {})
  }, [])

  useEffect(() => {
    const load = async () => {
      try {
        const [cats, prods] = await Promise.all([getCategories(), getProducts()])
        setCategories(cats)
        setProducts(prods.filter((p) => p.status === 'Active'))

        if (isAdmin) {
          const branchData = await getBranches()
          setBranches(branchData)
          if (branchData.length > 0 && !selectedBranch) {
            setSelectedBranch(String(branchData[0].id))
          }
        } else if (profile?.branch_id) {
          const branchData = await getBranches()
          const userBranch = branchData.filter((b) => b.id === profile.branch_id)
          setBranches(userBranch)
          setSelectedBranch(String(profile.branch_id))
        }

        const [tax, receipt] = await Promise.all([getTaxSettings(), getReceiptSettings()])
        setTaxSettings(tax)
        setReceiptSettings(receipt)
      } catch { } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  useEffect(() => {
    if (!selectedBranch) return
    getInventory(parseInt(selectedBranch)).then(setInventory).catch(() => {})
  }, [selectedBranch])

  const stockMap = useMemo(() => {
    const map = {}
    inventory.forEach((i) => { map[i.product_id] = parseFloat(i.stock) })
    return map
  }, [inventory])

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchSearch = p.product_name.toLowerCase().includes(search.toLowerCase())
      const matchCat = activeCategory === 'all' || p.category_id === parseInt(activeCategory)
      return matchSearch && matchCat
    })
  }, [products, search, activeCategory])

  const addToCart = (product) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.product_id === product.id)
      if (existing) return prev
      return [...prev, {
        product_id: product.id,
        product_name: product.product_name,
        unit: product.unit,
        unit_price: parseFloat(product.price),
        quantity: 1,
        total_price: parseFloat(product.price),
      }]
    })
  }

  const updateQty = (productId, delta) => {
    setCart((prev) =>
      prev.map((c) => {
        if (c.product_id !== productId) return c
        const step = c.unit === 'kg' ? 0.25 : 1
        const min = c.unit === 'kg' ? 0.25 : 1
        const qty = Math.max(min, +(c.quantity + delta).toFixed(2))
        return { ...c, quantity: qty, total_price: qty * c.unit_price }
      })
    )
  }

  const setQty = (productId, value) => {
    setCart((prev) =>
      prev.map((c) => {
        if (c.product_id !== productId) return c
        const qty = Math.max(0, parseFloat(value) || 0)
        return { ...c, quantity: qty, total_price: qty * c.unit_price }
      })
    )
  }

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((c) => c.product_id !== productId))
  }

  const gross = cart.reduce((sum, c) => sum + c.total_price, 0)
  const subtotal = taxSettings.include_in_price ? +(gross / (1 + taxSettings.rate / 100)).toFixed(2) : gross
  const tax = taxSettings.include_in_price ? gross - subtotal : 0
  const total = gross
  const hasInvalidQty = cart.some((c) => c.quantity <= 0)

  const handleCheckout = () => {
    if (cart.length === 0) return
    setCheckingOut(true)
    setTendered('')
    setPaymentMethod('Cash')
    setPayment({ subtotal, tax, total })
  }

  const handleCancelPayment = () => {
    setPayment(null)
    setCheckingOut(false)
  }

  const handleSaveAndPrint = async () => {
    if (!payment) return
    setSaving(true)
    try {
      const orderData = {
        items: cart.map((item) => ({
          product_id: item.product_id,
          product_name: item.product_name,
          quantity: item.quantity,
          unit: item.unit,
          unit_price: item.unit_price,
          total_price: item.total_price,
        })),
        subtotal,
        tax,
        total,
        tendered: tenderedNum,
        change,
        payment_method: paymentMethod,
        user_id: user.id,
        branch_id: parseInt(selectedBranch),
      }

      const result = await createOrder(orderData)

      // Receipt data for printer
      const rh = receiptSettings?.header || 'Rice Shop'
      const rf = receiptSettings?.footer || 'Thank you for your patronage!'
      const showAddr = receiptSettings?.show_address
      const showTaxLine = receiptSettings?.show_tax && taxSettings.include_in_price
      const receiptItems = cart.map(i => ({ qty: i.quantity, name: i.product_name, price: i.unit_price }))
      const receiptData = {
        header: rh,
        address: showAddr && branches.find((b) => b.id === parseInt(selectedBranch))?.address || '',
        cashier: profile?.username || '—',
        items: receiptItems,
        subtotal: subtotal.toFixed(2),
        tax: tax.toFixed(2),
        taxLine: showTaxLine ? `Tax (${taxSettings.rate}%)` : '',
        total: total.toFixed(2),
        paymentMethod: paymentMethod,
        tendered: tenderedNum.toFixed(2),
        change: change.toFixed(2),
        footer: rf,
      }

      // Try thermal printer (WebUSB) first
      try {
        const device = await getThermalPrinter()
        if (device) {
          await printReceipt(receiptData, device)
        } else {
          throw new Error('no-thermal')
        }
      } catch (printErr) {
        // Fallback: browser print dialog
        const receiptWindow = window.open('', '_blank', 'width=300,height=500')
        if (receiptWindow) {
          receiptWindow.document.write(`
            <html><head><title>Receipt</title>
            <link rel="stylesheet" href="/src/styles/print.css">
            <style>body{font-family:monospace;font-size:12px;padding:20px;text-align:center;}
            table{width:100%;border-collapse:collapse;margin:10px 0;}
            td{padding:4px 0;}
            .right{text-align:right;}
            .total{border-top:2px dashed #000;padding-top:6px;font-weight:bold;font-size:14px;}
            hr{border:none;border-top:1px dashed #000;}
            .no-print{display:none;}</style></head><body>
            <h2>${escapeHtml(rh)}</h2>
            ${showAddr && branches.find((b) => b.id === parseInt(selectedBranch))?.address ? `<p>${escapeHtml(branches.find((b) => b.id === parseInt(selectedBranch)).address)}</p>` : ''}
            <p>Cashier: ${escapeHtml(profile?.username) || '—'}</p>
            <hr>
            <p>${new Date().toLocaleString()}</p>
            <hr>
            <table>${cart.map(i => `<tr><td>${Number(i.quantity).toFixed(2)} ${escapeHtml(i.unit)} ${escapeHtml(i.product_name)}</td><td class="right">₱${i.total_price.toFixed(2)}</td></tr>`).join('')}</table>
            <hr>
            <table>
            <tr><td>Subtotal</td><td class="right">₱${subtotal.toFixed(2)}</td></tr>
            ${showTaxLine ? `<tr><td>Tax (${taxSettings.rate}%)</td><td class="right">₱${tax.toFixed(2)}</td></tr>` : ''}
            <tr class="total"><td>TOTAL</td><td class="right">₱${total.toFixed(2)}</td></tr>
            <tr><td>${escapeHtml(paymentMethod)}</td><td class="right">₱${tenderedNum.toFixed(2)}</td></tr>
            <tr><td>Change</td><td class="right">₱${change.toFixed(2)}</td></tr>
            </table>
            <hr>
            <p>${escapeHtml(rf)}</p>
            <button class="no-print" onclick="window.print()" style="margin-top:20px;padding:8px 20px;">Print Receipt</button>
            </body></html>
          `)
          receiptWindow.document.close()
        }
      }

      setToast({ type: 'success', text: 'Transaction saved successfully!' })
      setTimeout(() => setToast(null), 5000)
      setPayment(null)
      setCheckingOut(false)
      setCart([])
      setTendered('')
    } catch (err) {
      setToast({ type: 'error', text: err?.message || 'Failed to save transaction.' })
      setTimeout(() => setToast(null), 5000)
    } finally {
      setSaving(false)
    }
  }

  const tenderedNum = parseFloat(tendered) || 0
  const change = tenderedNum - (payment?.total || 0)

  if (loading) {
    return <div className="p-6 flex justify-center py-20"><Loader2 className="animate-spin w-6 h-6 text-gray-400" /></div>
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] lg:h-screen flex flex-col">
      {toast && (
        <div className={`fixed top-4 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-2 px-5 py-3 rounded-lg shadow-lg text-sm font-semibold transition-all ${
          toast.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'
        }`}>
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {toast.text}
        </div>
      )}

      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-4 sm:px-6 py-3 flex items-center justify-between shrink-0 pr-14 lg:pr-0">
        <div className="flex items-center gap-3">
          <ShoppingCart className="w-5 h-5 text-blue-600" />
          <h1 className="text-lg font-bold text-gray-800">Point of Sale</h1>
        </div>
        <div className="flex items-center gap-3">
          <select value={selectedBranch} onChange={(e) => { setSelectedBranch(e.target.value); setCart([]) }}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
            {branches.map((b) => (<option key={b.id} value={b.id}>{b.branch_name}</option>))}
          </select>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: Products */}
        <div className="flex-1 flex flex-col overflow-hidden border-r border-gray-200">
          {/* Search + Categories */}
          <div className="bg-white px-4 sm:px-6 py-3 border-b border-gray-100 space-y-3 shrink-0">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input type="text" placeholder="Search products..." value={search} onChange={(e) => setSearch(e.target.value)}
                className="w-full border border-gray-300 rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              <button onClick={() => setActiveCategory('all')}
                className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeCategory === 'all' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}>All</button>
              {categories.map((cat) => (
                <button key={cat.id} onClick={() => setActiveCategory(String(cat.id))}
                  className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    activeCategory === String(cat.id) ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}>{cat.category_name}</button>
              ))}
            </div>
          </div>

          {/* Product Grid */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
              {filteredProducts.map((p) => {
                const stock = stockMap[p.id] || 0
                const outOfStock = stock <= 0
                const inCart = cart.some((c) => c.product_id === p.id)
                return (
                  <button key={p.id} onClick={() => !outOfStock && !inCart && addToCart(p)} disabled={outOfStock}
                    className={`bg-white rounded-xl border p-3 sm:p-4 text-left transition cursor-pointer ${
                      inCart
                        ? 'border-blue-500 ring-2 ring-blue-200'
                        : outOfStock
                          ? 'border-gray-200 opacity-50 cursor-not-allowed'
                          : 'border-gray-200 hover:shadow-md hover:border-blue-300 active:scale-[0.98]'
                    }`}>
                    <div className="w-full aspect-square bg-gradient-to-br from-blue-50 to-gray-100 rounded-lg mb-2 flex items-center justify-center overflow-hidden">
                      {p.product_img ? (
                        <img src={p.product_img} alt={p.product_name} className="w-full h-full object-cover"
                          onError={(e) => { e.target.style.display = 'none'; e.target.parentElement.innerHTML = '<span class="text-2xl sm:text-3xl font-bold text-blue-600">₱</span>' }} />
                      ) : (
                        <span className="text-2xl sm:text-3xl font-bold text-blue-600">₱</span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-gray-800 leading-tight line-clamp-2">{p.product_name}</p>
                    <p className="text-xs text-gray-400 uppercase mt-0.5">{p.unit}</p>
                    <p className="text-sm sm:text-base font-bold text-blue-600 mt-1">₱{parseFloat(p.price).toFixed(2)}</p>
                    {outOfStock && <p className="text-[10px] text-red-500 font-semibold mt-0.5">Out of Stock</p>}
                  </button>
                )
              })}
              {filteredProducts.length === 0 && (
                <div className="col-span-full text-center py-12 text-gray-400 text-sm">No products found</div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Cart */}
        <div className="w-full lg:w-96 xl:w-[28rem] flex flex-col bg-white">
          <div className="px-4 sm:px-6 py-3 border-b border-gray-100 shrink-0 flex items-center justify-between">
            <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-blue-600" />
              Cart ({cart.length} {cart.length === 1 ? 'item' : 'items'})
            </h2>
            <button onClick={async () => {
              try {
                if (hasPrinter) {
                  disconnectThermalPrinter()
                  setHasPrinter(false)
                } else {
                  const device = await requestPrinter()
                  setHasPrinter(!!device)
                }
              } catch {}
            }} className={`text-xs flex items-center gap-1 px-2 py-1 rounded cursor-pointer transition ${
              hasPrinter ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
            }`} title={hasPrinter ? 'Disconnect printer' : 'Connect USB thermal printer'}>
              <Usb className="w-3 h-3" />{hasPrinter ? 'Printer OK' : 'Connect Printer'}
            </button>
          </div>

          {/* Cart Items */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-3 space-y-2">
            {cart.length === 0 ? (
              <div className="text-center py-12 text-gray-400 text-sm">Select products to start</div>
            ) : (
              cart.map((item) => (
                <div key={item.product_id} className={`rounded-lg p-3 ${item.quantity <= 0 ? 'bg-red-50 border border-red-200' : 'bg-gray-50'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-800 truncate">{item.product_name}</p>
                      <p className="text-xs text-gray-400">₱{item.unit_price.toFixed(2)} / {item.unit}</p>
                    </div>
                    <button onClick={() => removeFromCart(item.product_id)}
                      className="p-1 rounded text-gray-400 hover:text-red-500 cursor-pointer shrink-0">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center gap-1">
                      <button onClick={() => updateQty(item.product_id, item.unit === 'kg' ? -0.25 : -1)}
                        className="w-7 h-7 rounded-lg bg-white border border-gray-300 flex items-center justify-center text-gray-600 hover:bg-gray-100 cursor-pointer text-sm font-bold">
                        <Minus className="w-3 h-3" />
                      </button>
                      {item.unit === 'kg' ? (
                        <input type="number" value={item.quantity} step={0.25} min={0}
                          onChange={(e) => setQty(item.product_id, e.target.value)}
                          className="w-16 text-center text-sm font-bold text-gray-800 border border-gray-300 rounded-lg px-1 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                      ) : (
                        <span className="w-12 text-center text-sm font-bold text-gray-800">{item.quantity}</span>
                      )}
                      <button onClick={() => updateQty(item.product_id, item.unit === 'kg' ? 0.25 : 1)}
                        className="w-7 h-7 rounded-lg bg-white border border-gray-300 flex items-center justify-center text-gray-600 hover:bg-gray-100 cursor-pointer text-sm font-bold">
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <p className="text-sm font-bold text-gray-800">₱{item.total_price.toFixed(2)}</p>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Totals */}
          {cart.length > 0 && (
            <div className="border-t border-gray-200 px-4 sm:px-6 py-4 space-y-3 shrink-0">
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-gray-600">
                  <span>Subtotal</span>
                  <span>₱{subtotal.toFixed(2)}</span>
                </div>
                {taxSettings.include_in_price && (
                <div className="flex justify-between text-gray-600">
                  <span>Tax ({taxSettings.rate}% {taxSettings.type})</span>
                  <span>₱{tax.toFixed(2)}</span>
                </div>
                )}
                <div className="flex justify-between text-base font-bold text-gray-800 pt-1 border-t border-gray-200">
                  <span>Total</span>
                  <span>₱{total.toFixed(2)}</span>
                </div>
              </div>

              <button onClick={handleCheckout} disabled={cart.length === 0 || checkingOut || hasInvalidQty}
                className="w-full bg-gradient-to-r from-blue-600 to-blue-700 text-white py-3 rounded-lg font-bold text-sm hover:from-blue-700 hover:to-blue-800 disabled:opacity-50 cursor-pointer transition shadow-md">
                {checkingOut ? <span className="flex items-center justify-center gap-2"><Loader2 className="animate-spin w-4 h-4" />Processing...</span> : hasInvalidQty ? 'Invalid quantity' : 'Checkout'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Payment Summary Modal */}
      {payment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
              <h2 className="text-sm sm:text-lg font-bold text-white">Payment Summary</h2>
              <button onClick={handleCancelPayment} className="text-white/80 hover:text-white cursor-pointer"><X className="w-4 h-4 sm:w-5 sm:h-5" /></button>
            </div>
            <div className="p-4 sm:p-6 space-y-4">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between text-gray-600"><span>Items</span><span>{cart.reduce((s, i) => s + i.quantity, 0)}</span></div>
                <div className="flex justify-between text-gray-600"><span>Subtotal</span><span>₱{payment.subtotal.toFixed(2)}</span></div>
                {taxSettings.include_in_price && (
                  <div className="flex justify-between text-gray-600"><span>Tax ({taxSettings.rate}% {taxSettings.type})</span><span>₱{payment.tax.toFixed(2)}</span></div>
                )}
                <div className="flex justify-between text-lg font-bold text-gray-800 border-t border-gray-200 pt-2"><span>Total Due</span><span>₱{payment.total.toFixed(2)}</span></div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Payment Method</label>
                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  {PAYMENT_METHODS.map((m) => (<option key={m} value={m}>{m}</option>))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Amount Tendered</label>
                <input type="number" value={tendered} onChange={(e) => setTendered(e.target.value)} placeholder="0.00"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-lg font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <button type="button" onClick={() => setTendered(String(payment.total))}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-blue-300 text-blue-700 hover:bg-blue-50 cursor-pointer transition">
                    Exact
                  </button>
                  {[100, 200, 500, 1000].map((amt) => (
                    <button key={amt} type="button" onClick={() => setTendered(String(amt))}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition ${
                        amt === 100 ? 'border-gray-300 text-gray-600 hover:bg-gray-50' :
                        amt === 200 ? 'border-gray-300 text-gray-600 hover:bg-gray-50' :
                        amt === 500 ? 'border-purple-300 text-purple-700 hover:bg-purple-50' :
                        'border-amber-300 text-amber-700 hover:bg-amber-50'
                      }`}>
                      ₱{amt}
                    </button>
                  ))}
                </div>
              </div>

              {tenderedNum > 0 && (
                <div className={`rounded-lg p-3 text-sm font-semibold ${tenderedNum >= payment.total ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
                  {tenderedNum >= payment.total ? (
                    <div className="flex justify-between"><span>Change</span><span>₱{change.toFixed(2)}</span></div>
                  ) : (
                    <span>Insufficient amount — short by ₱{(payment.total - tenderedNum).toFixed(2)}</span>
                  )}
                </div>
              )}

              <button onClick={handleSaveAndPrint} disabled={tenderedNum < payment.total || saving}
                className="w-full bg-gradient-to-r from-blue-600 to-blue-700 text-white py-2.5 rounded-lg font-semibold hover:from-blue-700 hover:to-blue-800 disabled:opacity-50 cursor-pointer transition flex items-center justify-center gap-2">
                {saving ? (
                  <span className="flex items-center justify-center gap-2"><Loader2 className="animate-spin w-4 h-4" />Saving...</span>
                ) : (
                  <><Printer className="w-4 h-4" />Print Receipt</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
