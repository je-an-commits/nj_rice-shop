import { useState, useEffect } from 'react'
import { Search, Plus, Eye, Pencil, Trash2, X, Loader2, AlertCircle, Tag, Check, CheckCircle2, Plus as PlusIcon, ClipboardList, Package, Building2 } from 'lucide-react'
import { getProducts, getCategories, createCategory, updateCategory, deleteCategory, deleteProduct, getBranches, getInventory, adjustInventory, getInventoryAdjustments } from '../lib/api'
import AddProduct from '../components/AddProduct'
import { useAuth } from '../context/AuthContext'
import usePageTitle from '../usePageTitle'

const tabs = [
  { key: 'products', label: 'Products', icon: Package },
  { key: 'inventory', label: 'Inventory', icon: ClipboardList },
]

export default function ProductPage() {
  usePageTitle('Products')
  const { user, profile } = useAuth()
  const isAdmin = profile?.role === 'Admin'
  const [activeTab, setActiveTab] = useState('products')
  const [products, setProducts] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [showAddModal, setShowAddModal] = useState(false)
  const [editProduct, setEditProduct] = useState(null)
  const [viewProduct, setViewProduct] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [showCategoryModal, setShowCategoryModal] = useState(false)
  const [categories, setCategories] = useState([])
  const [loadingCategories, setLoadingCategories] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [editingCatId, setEditingCatId] = useState(null)
  const [editingCatName, setEditingCatName] = useState('')
  const [catMessage, setCatMessage] = useState(null)
  const [toast, setToast] = useState(null)

  // Inventory state
  const [branches, setBranches] = useState([])
  const [selectedBranch, setSelectedBranch] = useState('')
  const [inventory, setInventory] = useState([])
  const [loadingInventory, setLoadingInventory] = useState(false)
  const [adjustProduct, setAdjustProduct] = useState(null)
  const [adjustQty, setAdjustQty] = useState('')
  const [adjustType, setAdjustType] = useState('add')
  const [adjustReason, setAdjustReason] = useState('')
  const [adjusting, setAdjusting] = useState(false)
  const [viewLogProduct, setViewLogProduct] = useState(null)
  const [logEntries, setLogEntries] = useState([])
  const [loadingLog, setLoadingLog] = useState(false)

  const fetchCategories = async () => {
    setLoadingCategories(true)
    try {
      const data = await getCategories()
      setCategories(data)
    } catch {} finally {
      setLoadingCategories(false)
    }
  }

  const fetchProducts = async () => {
    try {
      const data = await getProducts()
      setProducts(data)
    } catch {} finally {
      setLoading(false)
    }
  }

  const fetchBranches = async () => {
    try {
      const data = await getBranches()
      if (isAdmin) {
        setBranches(data)
        if (data.length > 0 && !selectedBranch) {
          setSelectedBranch(String(data[0].id))
        }
      } else if (profile?.branch_id) {
        const userBranch = data.filter((b) => b.id === profile.branch_id)
        setBranches(userBranch)
        setSelectedBranch(String(profile.branch_id))
      }
    } catch {}
  }

  const fetchInventory = async (branchId) => {
    if (!branchId) return
    setLoadingInventory(true)
    try {
      const data = await getInventory(parseInt(branchId))
      setInventory(data)
    } catch {} finally {
      setLoadingInventory(false)
    }
  }

  useEffect(() => {
    fetchProducts()
  }, [])

  useEffect(() => {
    if (activeTab === 'inventory') {
      fetchBranches()
    }
  }, [activeTab])

  useEffect(() => {
    if (selectedBranch) {
      fetchInventory(selectedBranch)
    }
  }, [selectedBranch])

  const filteredProducts = products.filter((p) =>
    p.product_name.toLowerCase().includes(search.toLowerCase())
  )

  const filteredInventory = inventory.filter((inv) =>
    inv.product_name?.toLowerCase().includes(search.toLowerCase())
  )

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteProduct(deleteTarget.id)
      setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id))
      setDeleteTarget(null)
      setToast({ type: 'success', text: 'Product deleted successfully!' })
    } catch (err) {
      const msg = err.details || err.message || 'Something went wrong, please try again!'
      if (msg.includes('foreign key') || msg.includes('1451')) {
        setToast({ type: 'error', text: 'Cannot delete product with existing transactions.' })
      } else {
        setToast({ type: 'error', text: msg })
      }
    } finally {
      setDeleting(false)
      setTimeout(() => setToast(null), 3000)
    }
  }

  const handleAdjust = async (e) => {
    e.preventDefault()
    if (!adjustProduct || !adjustQty || !selectedBranch) return
    setAdjusting(true)
    try {
      const qty = parseFloat(adjustQty)
      await adjustInventory({
        product_id: adjustProduct.product_id,
        branch_id: parseInt(selectedBranch),
        quantity: qty,
        type: adjustType,
        reason: adjustReason,
        adjusted_by: user?.id,
      })
      setToast({ type: 'success', text: 'Inventory adjusted successfully!' })
      setAdjustProduct(null)
      setAdjustQty('')
      setAdjustReason('')
      fetchInventory(selectedBranch)
    } catch (err) {
      setToast({ type: 'error', text: err.details || err.message || 'Failed to adjust inventory' })
    } finally {
      setAdjusting(false)
      setTimeout(() => setToast(null), 3000)
    }
  }

  const openLog = async (item) => {
    setViewLogProduct(item)
    setLoadingLog(true)
    try {
      const data = await getInventoryAdjustments(item.product_id, parseInt(selectedBranch))
      setLogEntries(data)
    } catch {} finally {
      setLoadingLog(false)
    }
  }

  const getStockForProduct = (productId) => {
    const inv = inventory.find((i) => i.product_id === productId)
    return inv ? parseFloat(inv.stock) : 0
  }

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

      {/* Tabs */}
      <div className="flex gap-1 mb-6 border-b border-gray-200">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition cursor-pointer ${
              activeTab === tab.key
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* ──────── PRODUCTS TAB ──────── */}
      {activeTab === 'products' && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">Products</h1>
              <p className="text-sm text-gray-500 mt-1">{products.length} product(s)</p>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                onClick={() => { setShowCategoryModal(true); setCatMessage(null); fetchCategories() }}
                className="flex items-center gap-2 bg-white border border-gray-300 text-gray-700 px-3 sm:px-4 py-2 rounded-lg font-semibold hover:bg-gray-50 cursor-pointer transition shadow-sm text-sm"
              >
                <Tag className="w-4 h-4" />
                <span className="hidden sm:inline">Categories</span>
                <span className="sm:hidden">Cats</span>
              </button>
              <button
                onClick={() => setShowAddModal(true)}
                className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-3 sm:px-5 py-2 rounded-lg font-semibold hover:from-blue-700 hover:to-blue-800 cursor-pointer transition-all shadow-md hover:shadow-lg text-sm"
              >
                <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="hidden sm:inline">Add Product</span>
                <span className="sm:hidden">Add</span>
              </button>
            </div>
          </div>

          <div className="relative mb-6">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search products..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full border border-gray-300 rounded-lg pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white"
            />
          </div>

          <div className="bg-white rounded-xl shadow-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-gray-600 uppercase text-xs tracking-wider">
                    <th className="text-left px-3 sm:px-6 py-2.5 sm:py-3.5 font-semibold">Name</th>
                    <th className="text-left px-3 sm:px-6 py-2.5 sm:py-3.5 font-semibold">Price</th>
                    <th className="text-left px-3 sm:px-6 py-2.5 sm:py-3.5 font-semibold">Unit</th>
                    <th className="text-left px-3 sm:px-6 py-2.5 sm:py-3.5 font-semibold">Category</th>
                    <th className="text-left px-3 sm:px-6 py-2.5 sm:py-3.5 font-semibold">Status</th>
                    <th className="text-right px-3 sm:px-6 py-2.5 sm:py-3.5 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-3 sm:px-6 py-8 sm:py-12 text-center text-gray-400">
                        <Loader2 className="animate-spin w-5 h-5 mx-auto" />
                      </td>
                    </tr>
                  ) : filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 sm:px-6 py-8 sm:py-12 text-center text-gray-400">
                        {search ? 'No products match your search.' : 'No products yet.'}
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((product) => (
                      <tr key={product.id} className="hover:bg-gray-50 transition">
                        <td className="px-3 sm:px-6 py-2 sm:py-3">
                          <div className="flex items-center gap-3">
                            {product.product_img ? (
                              <img src={product.product_img} alt="" className="w-8 h-8 rounded-lg object-cover border border-gray-200 shrink-0"
                                onError={(e) => { e.target.style.display = 'none' }} />
                            ) : (
                              <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
                                <Package className="w-4 h-4 text-blue-600" />
                              </div>
                            )}
                            <span className="font-medium text-gray-800 truncate">{product.product_name}</span>
                          </div>
                        </td>
                        <td className="px-3 sm:px-6 py-2 sm:py-3 text-gray-600 whitespace-nowrap">₱{parseFloat(product.price).toFixed(2)}</td>
                        <td className="px-3 sm:px-6 py-2 sm:py-3 text-gray-600 whitespace-nowrap uppercase">{product.unit}</td>
                        <td className="px-3 sm:px-6 py-2 sm:py-3 text-gray-600 whitespace-nowrap">{product.category_name}</td>
                        <td className="px-3 sm:px-6 py-2 sm:py-3 whitespace-nowrap">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            product.status === 'Active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                          }`}>{product.status}</span>
                        </td>
                        <td className="px-3 sm:px-6 py-2 sm:py-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => setViewProduct(product)} className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer transition" title="View"><Eye className="w-4 h-4" /></button>
                            <button onClick={() => { setEditProduct(product); setShowAddModal(true); }} className="p-1.5 rounded-lg text-gray-400 hover:text-amber-600 hover:bg-amber-50 cursor-pointer transition" title="Edit"><Pencil className="w-4 h-4" /></button>
                            <button onClick={() => setDeleteTarget(product)} className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 cursor-pointer transition" title="Delete"><Trash2 className="w-4 h-4" /></button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ──────── INVENTORY TAB ──────── */}
      {activeTab === 'inventory' && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">Inventory</h1>
              <p className="text-sm text-gray-500 mt-1">Stock levels by branch</p>
            </div>
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-gray-400" />
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {branches.length === 0 && <option value="">No branches</option>}
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.branch_name}</option>
                ))}
              </select>

            </div>
          </div>

          <div className="relative mb-6">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search products..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full border border-gray-300 rounded-lg pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white"
            />
          </div>

          <div className="bg-white rounded-xl shadow-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-gray-600 uppercase text-xs tracking-wider">
                    <th className="text-left px-3 sm:px-6 py-2.5 sm:py-3.5 font-semibold">Product</th>
                    <th className="text-left px-3 sm:px-6 py-2.5 sm:py-3.5 font-semibold">Unit</th>
                    <th className="text-left px-3 sm:px-6 py-2.5 sm:py-3.5 font-semibold">Current Stock</th>
                    <th className="text-left px-3 sm:px-6 py-2.5 sm:py-3.5 font-semibold">Status</th>
                    <th className="text-right px-3 sm:px-6 py-2.5 sm:py-3.5 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loadingInventory ? (
                    <tr>
                      <td colSpan={5} className="px-3 sm:px-6 py-8 sm:py-12 text-center text-gray-400">
                        <Loader2 className="animate-spin w-5 h-5 mx-auto" />
                      </td>
                    </tr>
                  ) : !selectedBranch ? (
                    <tr>
                      <td colSpan={5} className="px-3 sm:px-6 py-8 sm:py-12 text-center text-gray-400">
                        Select a branch to view inventory.
                      </td>
                    </tr>
                  ) : filteredInventory.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 sm:px-6 py-8 sm:py-12 text-center text-gray-400">
                        {search ? 'No products match your search.' : 'No inventory records for this branch.'}
                      </td>
                    </tr>
                  ) : (
                    filteredInventory.map((inv) => {
                      const stock = parseFloat(inv.stock)
                      const lowStock = stock > 0 && stock <= 10
                      return (
                        <tr key={`${inv.product_id}-${inv.branch_id}`} className="hover:bg-gray-50 transition">
                          <td className="px-3 sm:px-6 py-2 sm:py-3 font-medium text-gray-800">{inv.product_name}</td>
                          <td className="px-3 sm:px-6 py-2 sm:py-3 text-gray-600 uppercase">{inv.unit}</td>
                          <td className="px-3 sm:px-6 py-2 sm:py-3">
                            <span className={`font-semibold ${
                              stock <= 0 ? 'text-red-600' : lowStock ? 'text-amber-600' : 'text-green-600'
                            }`}>
                              {stock.toFixed(3)}
                            </span>
                          </td>
                          <td className="px-3 sm:px-6 py-2 sm:py-3">
                            {stock <= 0 ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">Out of Stock</span>
                            ) : lowStock ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700">Low Stock</span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">In Stock</span>
                            )}
                          </td>
                          <td className="px-3 sm:px-6 py-2 sm:py-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              <button onClick={() => setAdjustProduct(inv)} className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer transition" title="Adjust Stock"><PlusIcon className="w-4 h-4" /></button>
                              <button onClick={() => openLog(inv)} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 cursor-pointer transition" title="View History"><ClipboardList className="w-4 h-4" /></button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ──────── MODALS ──────── */}

      <AddProduct
        open={showAddModal}
        editProduct={editProduct}
        onClose={() => { setShowAddModal(false); setEditProduct(null) }}
        onSuccess={fetchProducts}
      />

      {viewProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-gradient-to-r from-gray-700 to-gray-800 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
              <h2 className="text-sm sm:text-lg font-bold text-white">Product Details</h2>
              <button onClick={() => setViewProduct(null)} className="text-white/80 hover:text-white cursor-pointer transition"><X className="w-4 h-4 sm:w-5 sm:h-5" /></button>
            </div>
            <div className="p-4 sm:p-6 space-y-4">
              {viewProduct.product_img && (
                <div className="flex justify-center">
                  <img src={viewProduct.product_img} alt={viewProduct.product_name} className="w-32 h-32 object-cover rounded-xl border border-gray-200"
                    onError={(e) => { e.target.style.display = 'none' }} />
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div><span className="text-gray-500">Name</span><p className="font-semibold text-gray-800">{viewProduct.product_name}</p></div>
                <div><span className="text-gray-500">Price</span><p className="font-semibold text-gray-800">₱{parseFloat(viewProduct.price).toFixed(2)} / {viewProduct.unit}</p></div>
                <div><span className="text-gray-500">Category</span><p className="font-semibold text-gray-800">{viewProduct.category_name}</p></div>
                <div><span className="text-gray-500">Status</span><p className="font-semibold text-gray-800">{viewProduct.status}</p></div>
              </div>
              <button onClick={() => setViewProduct(null)} className="w-full border border-gray-300 text-gray-700 py-2 rounded-lg font-semibold hover:bg-gray-50 cursor-pointer transition text-sm">Close</button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 text-center">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-gray-800">Delete Product</h2>
            <p className="text-sm text-gray-500 mt-1">Are you sure you want to delete <strong>{deleteTarget.product_name}</strong>? This action cannot be undone.</p>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setDeleteTarget(null)} className="flex-1 border border-gray-300 text-gray-700 py-2 rounded-lg font-semibold hover:bg-gray-50 cursor-pointer transition text-sm">Cancel</button>
              <button onClick={handleDelete} disabled={deleting} className="flex-1 bg-red-600 text-white py-2 rounded-lg font-semibold hover:bg-red-700 disabled:opacity-50 cursor-pointer transition text-sm">
                {deleting ? <span className="flex items-center justify-center gap-2"><Loader2 className="animate-spin w-4 h-4" />Deleting...</span> : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showCategoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="bg-gradient-to-r from-gray-700 to-gray-800 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
              <h2 className="text-sm sm:text-lg font-bold text-white flex items-center gap-2"><Tag className="w-4 h-4 sm:w-5 sm:h-5" />Manage Categories</h2>
              <button onClick={() => setShowCategoryModal(false)} className="text-white/80 hover:text-white cursor-pointer transition"><X className="w-4 h-4 sm:w-5 sm:h-5" /></button>
            </div>
            <div className="p-3 sm:p-6">
              {catMessage && (
                <div className={`mb-4 flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium ${
                  catMessage.type === 'success' ? 'bg-green-50 border border-green-200 text-green-800' : 'bg-red-50 border border-red-200 text-red-800'
                }`}>
                  {catMessage.type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                  {catMessage.text}
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (!newCategoryName.trim()) return
                  try {
                    await createCategory(newCategoryName.trim())
                    setNewCategoryName('')
                    setCatMessage({ type: 'success', text: 'Category added successfully' })
                    fetchCategories()
                  } catch (err) {
                    setCatMessage({ type: 'error', text: err.details || err.message || 'Failed to add category' })
                  }
                }}
                className="flex gap-2 mb-5"
              >
                <input type="text" value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} placeholder="New category name..." className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                <button type="submit" className="bg-gradient-to-r from-blue-600 to-blue-700 text-white px-4 py-2 rounded-lg font-semibold hover:from-blue-700 hover:to-blue-800 cursor-pointer transition text-sm">Add</button>
              </form>

              {loadingCategories ? (
                <Loader2 className="animate-spin w-5 h-5 mx-auto text-gray-400" />
              ) : categories.length === 0 ? (
                <p className="text-center text-gray-400 py-6 text-sm">No categories yet.</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {categories.map((cat) => (
                    <div key={cat.id} className="flex items-center justify-between bg-gray-50 rounded-lg px-4 py-2.5 group">
                      {editingCatId === cat.id ? (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault()
                            if (!editingCatName.trim()) return
                            try {
                              await updateCategory(cat.id, editingCatName.trim())
                              setEditingCatId(null)
                              setCatMessage({ type: 'success', text: 'Category updated successfully' })
                              fetchCategories()
                            } catch (err) {
                              setCatMessage({ type: 'error', text: err.details || err.message || 'Failed to update category' })
                            }
                          }}
                          className="flex-1 flex gap-2"
                        >
                          <input type="text" value={editingCatName} onChange={(e) => setEditingCatName(e.target.value)} className="flex-1 border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" autoFocus />
                          <button type="submit" className="text-green-600 hover:text-green-700 cursor-pointer"><Check className="w-4 h-4" /></button>
                          <button type="button" onClick={() => setEditingCatId(null)} className="text-gray-400 hover:text-gray-600 cursor-pointer"><X className="w-4 h-4" /></button>
                        </form>
                      ) : (
                        <>
                          <span className="text-sm font-medium text-gray-700">{cat.category_name}</span>
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                            <button onClick={() => { setEditingCatId(cat.id); setEditingCatName(cat.category_name) }} className="p-1 rounded text-gray-400 hover:text-amber-600 hover:bg-amber-50 cursor-pointer" title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
                            <button
                              onClick={async () => {
                                if (!confirm(`Delete "${cat.category_name}"?`)) return
                                try {
                                  await deleteCategory(cat.id)
                                  setCatMessage({ type: 'success', text: 'Category deleted successfully' })
                                  fetchCategories()
                                } catch (err) {
                                  setCatMessage({ type: 'error', text: err.details || err.message || 'Failed to delete category' })
                                }
                              }}
                              className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 cursor-pointer" title="Delete"
                            ><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Inventory Adjust Modal */}
      {adjustProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
              <h2 className="text-sm sm:text-lg font-bold text-white">Adjust Stock</h2>
              <button onClick={() => setAdjustProduct(null)} className="text-white/80 hover:text-white cursor-pointer transition"><X className="w-4 h-4 sm:w-5 sm:h-5" /></button>
            </div>
            <form onSubmit={handleAdjust} className="p-4 sm:p-6 space-y-4">
              <p className="text-sm text-gray-600">
                <strong>{adjustProduct.product_name}</strong> — Current stock: <strong>{parseFloat(adjustProduct.stock).toFixed(3)}</strong> {adjustProduct.unit}
              </p>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Type</label>
                <select value={adjustType} onChange={(e) => setAdjustType(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="add">Add Stock</option>
                  <option value="remove">Remove Stock</option>
                  <option value="set">Set Exact Quantity</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Quantity</label>
                <input type="number" step="0.001" value={adjustQty} onChange={(e) => setAdjustQty(e.target.value)} required placeholder="0"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Reason (optional)</label>
                <input type="text" value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} placeholder="e.g. New delivery, spoilage, etc."
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>

              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setAdjustProduct(null)}
                  className="flex-1 border border-gray-300 text-gray-700 py-2.5 rounded-lg font-semibold hover:bg-gray-50 cursor-pointer transition text-sm">Cancel</button>
                <button type="submit" disabled={adjusting}
                  className="flex-1 bg-gradient-to-r from-blue-600 to-blue-700 text-white py-2.5 rounded-lg font-semibold hover:from-blue-700 hover:to-blue-800 disabled:opacity-50 cursor-pointer transition text-sm">
                  {adjusting ? <span className="flex items-center justify-center gap-2"><Loader2 className="animate-spin w-4 h-4" />Adjusting...</span> : 'Save Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inventory History Log */}
      {viewLogProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[80vh] overflow-hidden">
            <div className="bg-gradient-to-r from-gray-700 to-gray-800 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
              <h2 className="text-sm sm:text-lg font-bold text-white">Stock History — {viewLogProduct.product_name}</h2>
              <button onClick={() => setViewLogProduct(null)} className="text-white/80 hover:text-white cursor-pointer transition"><X className="w-4 h-4 sm:w-5 sm:h-5" /></button>
            </div>
            <div className="p-4 sm:p-6 overflow-y-auto max-h-[calc(80vh-80px)]">
              {loadingLog ? (
                <Loader2 className="animate-spin w-5 h-5 mx-auto text-gray-400" />
              ) : logEntries.length === 0 ? (
                <p className="text-center text-gray-400 py-6 text-sm">No adjustments recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {logEntries.map((entry) => (
                    <div key={entry.id} className="flex items-center justify-between bg-gray-50 rounded-lg px-4 py-3 text-sm">
                      <div>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium mr-2 ${
                          entry.type === 'add' ? 'bg-green-100 text-green-700' :
                          entry.type === 'remove' ? 'bg-red-100 text-red-700' :
                          'bg-blue-100 text-blue-700'
                        }`}>
                          {entry.type === 'add' ? '+' : entry.type === 'remove' ? '-' : '='}{entry.quantity}
                        </span>
                        <span className="text-gray-600">{entry.previous_stock} → {entry.new_stock}</span>
                        {entry.reason && <span className="text-gray-400 ml-2">— {entry.reason}</span>}
                      </div>
                      <div className="text-right text-xs text-gray-400">
                        <div>{new Date(entry.created_at).toLocaleDateString()}</div>
                        <div>{entry.adjusted_by_name || 'System'}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
