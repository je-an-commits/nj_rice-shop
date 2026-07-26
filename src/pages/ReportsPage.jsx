import { useState, useEffect } from 'react'
import { FileBarChart, TrendingUp, ShoppingCart, DollarSign, Download, Calendar, Building2, Loader2, X, Ban, CheckCircle2, XCircle, AlertCircle, MessageSquare } from 'lucide-react'
import { getReports, getBranches, getVoidRequests, getPendingVoidRequest, requestVoid, reviewVoidRequest, voidTransaction } from '../lib/api'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import usePageTitle from '../usePageTitle'

const reportTypes = ['Sales Report', 'Summary']

export default function ReportsPage() {
  usePageTitle('Reports')
  const { user, profile } = useAuth()
  const isAdmin = profile?.role === 'Admin'
  const [activeTab, setActiveTab] = useState('Sales Report')
  const todayLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  const [dateFrom, setDateFrom] = useState(todayLocal)
  const [dateTo, setDateTo] = useState(todayLocal)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [selectedTrx, setSelectedTrx] = useState(null)
  const [branches, setBranches] = useState([])
  const [selectedBranch, setSelectedBranch] = useState('')
  const [voidRequests, setVoidRequests] = useState([])
  const [loadingVoids, setLoadingVoids] = useState(false)
  const [voidReason, setVoidReason] = useState('')
  const [showVoidModal, setShowVoidModal] = useState(false)
  const [voidingId, setVoidingId] = useState(null)
  const [pendingVoid, setPendingVoid] = useState(null)
  const [pendingCount, setPendingCount] = useState(0)
  const [toast, setToast] = useState(null)

  const fetchReports = async () => {
    setLoading(true)
    try {
      const result = await getReports(dateFrom, dateTo, isAdmin && selectedBranch ? selectedBranch : null)
      setData(result)
    } catch {} finally {
      setLoading(false)
    }
  }

  const fetchVoidRequests = async () => {
    if (!isAdmin) return
    setLoadingVoids(true)
    try {
      const data = await getVoidRequests()
      setVoidRequests(data)
      setPendingCount(data.filter((r) => r.status === 'Pending').length)
    } catch {} finally {
      setLoadingVoids(false)
    }
  }

  useEffect(() => {
    fetchReports()
    getBranches().then(setBranches).catch(() => {})

    if (isAdmin) fetchVoidRequests()

    const channels = [
      supabase
        .channel('reports_transactions')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, () => fetchReports())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'transaction_items' }, () => fetchReports())
        .subscribe(),
    ]

    if (isAdmin) {
      channels.push(
        supabase
          .channel('reports_void_requests')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'void_requests' }, () => fetchVoidRequests())
          .subscribe(),
      )
    }

    return () => { channels.forEach((c) => supabase.removeChannel(c)) }
  }, [isAdmin])

  const summary = data?.summary || { totalSales: 0, totalOrders: 0, avgOrder: 0 }
  const transactions = data?.transactions || []

  const handleExport = () => {
    let csv = ''
    if (activeTab === 'Sales Report') {
      csv = 'Transaction Code,Date,Cashier,Product,Qty,Unit Price,Line Total,Payment Method,Status\n'
      transactions.forEach((t) => {
        const items = t.items || []
        if (items.length === 0) {
          csv += `"${t.transaction_code}","${new Date(t.created_at).toLocaleDateString('en-US')}","${t.username || ''}","—",,,,"${t.payment_method}","${t.status || 'Completed'}"\n`
        } else {
          items.forEach((item) => {
            csv += `"${t.transaction_code}","${new Date(t.created_at).toLocaleDateString('en-US')}","${t.username || ''}","${item.product?.product_name || item.product_name || 'Unknown'}",${Number(item.quantity).toFixed(2)} ${item.unit || ''},${Number(item.unit_price).toFixed(2)},${Number(item.total_price).toFixed(2)},"${t.payment_method}","${t.status || 'Completed'}"\n`
          })
        }
      })
    } else {
      csv = 'Product,Qty Sold,Total Sales\n'
      ;(data?.productSummary || []).forEach((p) => {
        csv += `"${p.product_name}",${Number(p.total_qty).toFixed(2)} ${p.unit || ''},${Number(p.total_sales).toFixed(2)}\n`
      })
    }
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${activeTab.replace(/\s+/g, '_')}_${dateFrom}_to_${dateTo}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const handleRequestVoid = async () => {
    if (!voidReason.trim() || !voidingId) return
    const id = voidingId
    const reason = voidReason.trim()
    setShowVoidModal(false)
    setVoidReason('')
    setVoidingId(null)
    setPendingVoid({ id: 'temp' })
    try {
      await requestVoid(id, reason, user.id)
      setToast({ type: 'success', text: 'Void request submitted for admin review.' })
    } catch (err) {
      setPendingVoid(null)
      setToast({ type: 'error', text: err?.message || 'Failed to submit void request.' })
    } finally {
      setTimeout(() => setToast(null), 3000)
    }
  }

  const handleReviewVoid = async (requestId, status) => {
    try {
      await reviewVoidRequest(requestId, status, user.id)
      if (status === 'Approved') {
        const req = voidRequests.find((r) => r.id === requestId)
        if (req) await voidTransaction(req.transaction_id, user.id)
      }
      setToast({ type: 'success', text: status === 'Approved' ? 'Void request approved.' : 'Void request rejected.' })
      fetchVoidRequests()
      fetchReports()
    } catch (err) {
      setToast({ type: 'error', text: err?.message || 'Failed to review void request.' })
    } finally {
      setTimeout(() => setToast(null), 3000)
    }
  }

  const handleDirectVoid = async () => {
    if (!selectedTrx) return
    try {
      await voidTransaction(selectedTrx.id, user.id)
      setToast({ type: 'success', text: 'Transaction voided successfully.' })
      setSelectedTrx(null)
      setPendingVoid(null)
      fetchReports()
    } catch (err) {
      setToast({ type: 'error', text: err?.message || 'Failed to void transaction.' })
    } finally {
      setTimeout(() => setToast(null), 3000)
    }
  }

  const tabs = isAdmin ? [...reportTypes, 'Void Requests'] : reportTypes

  return (
    <div className="p-3 sm:p-6">
      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 px-5 py-3 rounded-lg shadow-lg text-sm font-semibold ${
          toast.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'
        }`}>
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {toast.text}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Reports</h1>
          <p className="text-sm text-gray-500 mt-0.5">View and export sales reports</p>
        </div>
        {activeTab !== 'Void Requests' && (
          <button onClick={handleExport} className="flex items-center gap-2 bg-white border border-gray-300 text-gray-700 px-3 sm:px-4 py-2 rounded-lg font-medium hover:bg-gray-50 cursor-pointer transition text-sm self-start sm:self-auto">
            <Download className="w-4 h-4" /><span className="hidden sm:inline">Export</span>
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3 sm:gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">From</label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)}
                className="border border-gray-300 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">To</label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)}
                className="border border-gray-300 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>
          {isAdmin && (
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Branch</label>
              <div className="relative">
                <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <select value={selectedBranch} onChange={(e) => setSelectedBranch(e.target.value)}
                  className="border border-gray-300 rounded-lg pl-9 pr-8 py-2 text-sm appearance-none bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">All Branches</option>
                  {branches.map((b) => (<option key={b.id} value={b.id}>{b.branch_name}</option>))}
                </select>
              </div>
            </div>
          )}
          <button onClick={fetchReports} className="bg-blue-600 text-white px-5 py-2 rounded-lg font-semibold hover:bg-blue-700 cursor-pointer transition text-sm">Generate</button>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          {tabs.map((tab) => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`relative px-4 py-2 rounded-lg text-sm font-medium cursor-pointer transition ${
                activeTab === tab ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}>
              {tab}
              {tab === 'Void Requests' && pendingCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[10px] font-bold min-w-[18px] h-[18px] flex items-center justify-center rounded-full px-1 leading-none shadow">
                  {pendingCount > 99 ? '99+' : pendingCount}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="animate-spin w-6 h-6 text-gray-400" /></div>
      ) : activeTab === 'Void Requests' ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-gray-100 flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-bold text-gray-800">Void Requests</h2>
            <button onClick={fetchVoidRequests} className="text-xs text-blue-600 hover:text-blue-700 cursor-pointer">Refresh</button>
          </div>
          {loadingVoids ? (
            <div className="flex justify-center py-12"><Loader2 className="animate-spin w-5 h-5 text-gray-400" /></div>
          ) : voidRequests.length === 0 ? (
            <p className="text-center text-gray-400 py-12 text-sm">No void requests.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-gray-600 uppercase text-xs tracking-wider">
                    <th className="text-left px-3 sm:px-5 py-2.5 sm:py-3 font-semibold">Transaction</th>
                    <th className="text-left px-3 sm:px-5 py-2.5 sm:py-3 font-semibold">Date</th>
                    <th className="text-left px-3 sm:px-5 py-2.5 sm:py-3 font-semibold">Requested By</th>
                    <th className="text-left px-3 sm:px-5 py-2.5 sm:py-3 font-semibold">Reason</th>
                    <th className="text-left px-3 sm:px-5 py-2.5 sm:py-3 font-semibold">Status</th>
                    <th className="text-right px-3 sm:px-5 py-2.5 sm:py-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {voidRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-gray-50 transition">
                      <td className="px-3 sm:px-5 py-2 sm:py-3 font-medium text-gray-800">{req.transaction_code}</td>
                      <td className="px-3 sm:px-5 py-2 sm:py-3 text-gray-600">{new Date(req.sales_date).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}</td>
                      <td className="px-3 sm:px-5 py-2 sm:py-3 text-gray-600">{req.requester_name || '—'}</td>
                      <td className="px-3 sm:px-5 py-2 sm:py-3 text-gray-600 max-w-[200px] truncate">{req.reason}</td>
                      <td className="px-3 sm:px-5 py-2 sm:py-3">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          req.status === 'Pending' ? 'bg-amber-100 text-amber-700' :
                          req.status === 'Approved' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                        }`}>{req.status}</span>
                      </td>
                      <td className="px-3 sm:px-5 py-2 sm:py-3 text-right">
                        {req.status === 'Pending' && isAdmin ? (
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => handleReviewVoid(req.id, 'Approved')}
                              className="p-1.5 rounded-lg text-green-600 hover:bg-green-50 cursor-pointer transition" title="Approve">
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleReviewVoid(req.id, 'Rejected')}
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer transition" title="Reject">
                              <XCircle className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : activeTab === 'Sales Report' ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 flex items-center gap-4">
              <div className="bg-green-500 rounded-lg p-3"><DollarSign className="w-6 h-6 text-white" /></div>
              <div><p className="text-2xl font-bold text-gray-800">₱{Number(summary.totalSales).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p><p className="text-sm text-gray-500">Total Sales</p></div>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 flex items-center gap-4">
              <div className="bg-blue-500 rounded-lg p-3"><ShoppingCart className="w-6 h-6 text-white" /></div>
              <div><p className="text-2xl font-bold text-gray-800">{summary.totalOrders}</p><p className="text-sm text-gray-500">Total Orders</p></div>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 flex items-center gap-4">
              <div className="bg-amber-500 rounded-lg p-3"><TrendingUp className="w-6 h-6 text-white" /></div>
              <div><p className="text-2xl font-bold text-gray-800">₱{Number(summary.avgOrder).toFixed(2)}</p><p className="text-sm text-gray-500">Avg. Order Value</p></div>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-gray-100"><h2 className="text-sm sm:text-base font-bold text-gray-800">Recent Transactions</h2></div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-gray-600 uppercase text-xs tracking-wider">
                    <th className="text-left px-3 sm:px-5 py-2 sm:py-3 font-semibold">Code</th>
                    <th className="text-left px-3 sm:px-5 py-2 sm:py-3 font-semibold">Date</th>
                    <th className="text-left px-3 sm:px-5 py-2 sm:py-3 font-semibold">Cashier</th>
                    <th className="text-center px-3 sm:px-5 py-2 sm:py-3 font-semibold">Items</th>
                    <th className="text-right px-3 sm:px-5 py-2 sm:py-3 font-semibold">Total</th>
                    <th className="text-left px-3 sm:px-5 py-2 sm:py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {transactions.length === 0 ? (
                    <tr><td colSpan={6} className="px-3 sm:px-5 py-8 sm:py-12 text-center text-gray-400">No transactions found</td></tr>
                  ) : (
                    transactions.map((trx) => (
                      <tr key={trx.id} onClick={() => { setSelectedTrx(trx); if (!isAdmin) getPendingVoidRequest(trx.id, user.id).then(setPendingVoid).catch(() => setPendingVoid(null)); }} className="hover:bg-gray-50 transition cursor-pointer">
                        <td className="px-3 sm:px-5 py-2 sm:py-3 font-medium text-gray-800">{trx.transaction_code}</td>
                        <td className="px-3 sm:px-5 py-2 sm:py-3 text-gray-600">{new Date(trx.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}</td>
                        <td className="px-3 sm:px-5 py-2 sm:py-3 text-gray-600">{trx.username || '—'}</td>
                        <td className="px-3 sm:px-5 py-2 sm:py-3 text-gray-600 text-center">
                          {trx.items?.length > 0 ? (
                            <div className="text-xs leading-tight space-y-0.5">
                              {trx.items.map((item, i) => (
                                <div key={i}>{Number(item.quantity).toFixed(2)} {item.unit}</div>
                              ))}
                            </div>
                          ) : (
                            Number(trx.itemCount).toFixed(2)
                          )}
                        </td>
                        <td className="px-3 sm:px-5 py-2 sm:py-3 text-right font-semibold text-gray-800">₱{Number(trx.total).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="px-3 sm:px-5 py-2 sm:py-3">
                          {trx.status === 'Voided' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">
                              <Ban className="w-3 h-3" />Voided
                            </span>
                          ) : (
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                              trx.payment_method === 'Cash' ? 'bg-green-100 text-green-700' :
                              trx.payment_method === 'Card' ? 'bg-gray-100 text-gray-700' :
                              trx.payment_method === 'GCash' ? 'bg-blue-100 text-blue-700' :
                              trx.payment_method === 'Bank Transfer' ? 'bg-purple-100 text-purple-700' : 'bg-gray-100 text-gray-600'
                            }`}>{trx.payment_method}</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-gray-100"><h2 className="text-sm sm:text-base font-bold text-gray-800">Product Sales Summary</h2></div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-gray-600 uppercase text-xs tracking-wider">
                  <th className="text-left px-3 sm:px-5 py-2 sm:py-3 font-semibold">Product</th>
                  <th className="text-right px-3 sm:px-5 py-2 sm:py-3 font-semibold">Qty Sold</th>
                  <th className="text-right px-3 sm:px-5 py-2 sm:py-3 font-semibold">Total Sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {!data?.productSummary?.length ? (
                  <tr><td colSpan={3} className="px-3 sm:px-5 py-8 sm:py-12 text-center text-gray-400">No sales data found</td></tr>
                ) : (
                  data.productSummary.map((p) => (
                    <tr key={p.product_id} className="hover:bg-gray-50 transition">
                      <td className="px-3 sm:px-5 py-2 sm:py-3 font-medium text-gray-800">{p.product_name}</td>
                      <td className="px-3 sm:px-5 py-2 sm:py-3 text-right text-gray-600">{Number(p.total_qty).toFixed(2)} {p.unit || ''}</td>
                      <td className="px-3 sm:px-5 py-2 sm:py-3 text-right font-semibold text-gray-800">₱{Number(p.total_sales).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedTrx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => { setSelectedTrx(null); setPendingVoid(null); }}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className={`px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between ${
              selectedTrx.status === 'Voided' ? 'bg-red-600' : 'bg-gradient-to-r from-blue-600 to-blue-700'
            }`}>
              <h2 className="text-sm sm:text-lg font-bold text-white flex items-center gap-2">
                {selectedTrx.status === 'Voided' && <Ban className="w-4 h-4" />}
                {selectedTrx.transaction_code}
              </h2>
              <button onClick={() => { setSelectedTrx(null); setPendingVoid(null); }} className="text-white/80 hover:text-white cursor-pointer transition"><X className="w-4 h-4 sm:w-5 sm:h-5" /></button>
            </div>
            <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
              {selectedTrx.status === 'Voided' && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm font-medium flex items-center gap-2">
                  <Ban className="w-4 h-4" />This transaction has been voided.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div><span className="text-gray-500">Date</span><p className="font-semibold text-gray-800">{new Date(selectedTrx.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p></div>
                <div><span className="text-gray-500">Cashier</span><p className="font-semibold text-gray-800">{selectedTrx.username || '—'}</p></div>
                <div><span className="text-gray-500">Payment</span><p className="font-semibold text-gray-800">{selectedTrx.payment_method}</p></div>
                <div><span className="text-gray-500">Branch</span><p className="font-semibold text-gray-800">{selectedTrx.branch_name || '—'}</p></div>
                {selectedTrx.customer_name && (
                  <div><span className="text-gray-500">Customer</span><p className="font-semibold text-gray-800">{selectedTrx.customer_name}</p></div>
                )}
              </div>

              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-2">Items</h3>
                <div className="border border-gray-200 rounded-lg divide-y divide-gray-100">
                  {selectedTrx.items?.length === 0 ? (
                    <p className="text-sm text-gray-400 p-3">No items</p>
                  ) : (
                    selectedTrx.items?.map((item, i) => (
                      <div key={i} className="flex items-center gap-3 px-3 py-2.5">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-800 truncate">{item.product?.product_name || item.product_name}</p>
                          <p className="text-xs text-gray-500">{Number(item.quantity).toFixed(2)} {item.unit} x ₱{Number(item.unit_price).toFixed(2)}</p>
                        </div>
                        <p className="text-sm font-semibold text-gray-800">₱{Number(item.total_price).toFixed(2)}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="border-t border-gray-200 pt-3 space-y-1.5 text-sm">
                <div className="flex justify-between text-gray-600"><span>Subtotal</span><span>₱{Number(selectedTrx.subtotal).toFixed(2)}</span></div>
                <div className="flex justify-between text-gray-600"><span>Tax</span><span>₱{Number(selectedTrx.tax).toFixed(2)}</span></div>
                <div className="flex justify-between font-bold text-gray-800 text-base border-t border-gray-200 pt-1.5"><span>Total</span><span>₱{Number(selectedTrx.total).toFixed(2)}</span></div>
                <div className="flex justify-between text-gray-600"><span>Tendered</span><span>₱{Number(selectedTrx.tendered).toFixed(2)}</span></div>
                <div className="flex justify-between text-gray-600"><span>Change</span><span>₱{Number(selectedTrx.change).toFixed(2)}</span></div>
              </div>

              {selectedTrx.status !== 'Voided' && (
                <div className="flex gap-3 pt-2">
                  {isAdmin ? (
                    <button onClick={() => { if (confirm('Void this transaction? This cannot be undone.')) handleDirectVoid(); }}
                      className="flex-1 flex items-center justify-center gap-2 bg-red-600 text-white py-2.5 rounded-lg font-semibold hover:bg-red-700 cursor-pointer transition text-sm">
                      <Ban className="w-4 h-4" />Void Transaction
                    </button>
                  ) : pendingVoid ? (
                    <div className="flex-1 flex items-center justify-center gap-2 bg-gray-100 text-gray-500 py-2.5 rounded-lg text-sm font-medium">
                      <AlertCircle className="w-4 h-4" />Void Request Pending
                    </div>
                  ) : (
                    <button onClick={() => { setVoidingId(selectedTrx.id); setShowVoidModal(true); }}
                      className="flex-1 flex items-center justify-center gap-2 bg-amber-600 text-white py-2.5 rounded-lg font-semibold hover:bg-amber-700 cursor-pointer transition text-sm">
                      <MessageSquare className="w-4 h-4" />Request Void
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showVoidModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => { setShowVoidModal(false); setVoidReason(''); setVoidingId(null); }}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="bg-gradient-to-r from-amber-600 to-amber-700 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
              <h2 className="text-sm sm:text-lg font-bold text-white flex items-center gap-2"><MessageSquare className="w-4 h-4" />Request Void</h2>
              <button onClick={() => { setShowVoidModal(false); setVoidReason(''); setVoidingId(null); }} className="text-white/80 hover:text-white cursor-pointer"><X className="w-4 h-4 sm:w-5 sm:h-5" /></button>
            </div>
            <div className="p-4 sm:p-6 space-y-4">
              <p className="text-sm text-gray-600">Please provide a reason for voiding this transaction. An admin will review your request.</p>
              <textarea value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder="e.g. Wrong items entered, customer changed order..."
                rows={4} className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none" />
              <div className="flex gap-3">
                <button onClick={() => { setShowVoidModal(false); setVoidReason(''); setVoidingId(null); }}
                  className="flex-1 border border-gray-300 text-gray-700 py-2.5 rounded-lg font-semibold hover:bg-gray-50 cursor-pointer transition text-sm">Cancel</button>
                <button onClick={handleRequestVoid} disabled={!voidReason.trim()}
                  className="flex-1 bg-amber-600 text-white py-2.5 rounded-lg font-semibold hover:bg-amber-700 disabled:opacity-50 cursor-pointer transition text-sm">Submit Request</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
