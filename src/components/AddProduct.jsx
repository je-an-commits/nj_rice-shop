import { useState, useEffect } from 'react'
import { Plus, CheckCircle2, AlertCircle, Tag, ChevronDown, Image, Loader2, X, Scale } from 'lucide-react'
import { getCategories, createProduct, updateProduct, uploadProductImage, deleteProductImage } from '../lib/api'

export default function AddProduct({ open, onClose, onSuccess, editProduct }) {
  const [form, setForm] = useState({
    product_name: '',
    price: '',
    unit: 'kg',
    category_id: '',
    status: 'Active',
  })
  const [image, setImage] = useState(null)
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState(null)

  const isEdit = !!editProduct

  useEffect(() => {
    if (!open) return
    getCategories()
      .then(setCategories)
      .catch(() => setMessage({ type: 'error', text: 'Failed to load categories' }))
    if (editProduct) {
      setForm({
        product_name: editProduct.product_name,
        price: editProduct.price,
        unit: editProduct.unit,
        category_id: editProduct.category_id,
        status: editProduct.status,
      })
    } else {
      setForm({ product_name: '', price: '', unit: 'kg', category_id: '', status: 'Active' })
    }
    setImage(null)
    setMessage(null)
  }, [open, editProduct])

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setMessage(null)

    try {
      let product_img = editProduct?.product_img || null

      if (image) {
        if (editProduct?.product_img) {
          await deleteProductImage(editProduct.product_img)
        }
        product_img = await uploadProductImage(image)
      }

      const values = {
        product_name: form.product_name,
        price: parseFloat(form.price),
        unit: form.unit,
        category_id: parseInt(form.category_id),
        status: isEdit ? form.status : 'Active',
        ...(product_img && { product_img }),
      }

      if (isEdit) {
        await updateProduct(editProduct.id, values)
      } else {
        values.product_img = product_img
        await createProduct(values)
      }

      setMessage({ type: 'success', text: isEdit ? 'Product updated successfully!' : 'Product created successfully!' })
      setTimeout(() => {
        onSuccess?.()
        onClose?.()
      }, 1000)
    } catch (err) {
      const text = err.details || err.message || 'Network error'
      setMessage({ type: 'error', text })
    } finally {
      setLoading(false)
    }
  }

  const resetForm = () => {
    setForm({ product_name: '', price: '', unit: 'kg', category_id: '', status: 'Active' })
    setImage(null)
    setMessage(null)
  }

  const handleClose = () => {
    resetForm()
    onClose?.()
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-4 sm:px-8 py-4 sm:py-5 flex items-center justify-between">
          <div>
            <h1 className="text-lg sm:text-2xl font-bold text-white flex items-center gap-2">
              <Plus className="w-5 h-5 sm:w-6 sm:h-6" />
              {isEdit ? 'Edit Product' : 'Add New Product'}
            </h1>
            <p className="text-blue-200 text-xs sm:text-sm mt-1">{isEdit ? 'Update the product details' : 'Fill in the details below'}</p>
          </div>
          <button onClick={handleClose} className="text-white/80 hover:text-white cursor-pointer transition"><X className="w-5 h-5 sm:w-6 sm:h-6" /></button>
        </div>

        <form onSubmit={handleSubmit} className="px-4 sm:px-8 py-4 sm:py-6 space-y-4 sm:space-y-5">
          {message && (
            <div className={`flex items-center gap-2 p-3.5 rounded-lg text-sm font-medium border ${
              message.type === 'success' ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'
            }`}>
              {message.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              {message.text}
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Product Name</label>
            <div className="relative">
              <Tag className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input type="text" name="product_name" value={form.product_name} onChange={handleChange} required placeholder="e.g. Jasmine Rice"
                className="w-full border border-gray-300 rounded-lg pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition placeholder:text-gray-400" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Price</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-medium">₱</span>
                <input type="number" step="0.01" name="price" value={form.price} onChange={handleChange} required placeholder="0.00"
                  className="w-full border border-gray-300 rounded-lg pl-7 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition placeholder:text-gray-400" />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Unit</label>
              <div className="relative">
                <Scale className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <select name="unit" value={form.unit} onChange={handleChange}
                  className="w-full border border-gray-300 rounded-lg pl-9 pr-3 py-2.5 text-sm appearance-none bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition">
                  <option value="kg">Per Kilo (kg)</option>
                  <option value="sack">Per Sack</option>
                  <option value="g">Per Gram</option>
                  <option value="pc">Per Piece</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Category</label>
            <div className="relative">
              <ChevronDown className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <select name="category_id" value={form.category_id} onChange={handleChange} required
                className="w-full border border-gray-300 rounded-lg pl-9 pr-3 py-2.5 text-sm appearance-none bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition">
                <option value="">Select</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>{cat.category_name}</option>
                ))}
              </select>
            </div>
          </div>

          {isEdit && (
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Status</label>
              <select name="status" value={form.status} onChange={handleChange}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Product Image</label>
            <div className="relative border-2 border-dashed border-gray-300 rounded-lg p-4 hover:border-blue-400 transition">
              <input type="file" id="product_img" accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setImage(e.target.files[0])}
                className="absolute inset-0 opacity-0 cursor-pointer" />
              <div className="flex flex-col items-center gap-1.5 pointer-events-none">
                {image ? (
                  <>
                    <CheckCircle2 className="w-8 h-8 text-green-500" />
                    <span className="text-sm text-gray-600 font-medium">{image.name}</span>
                    <span className="text-xs text-gray-400">Click to change</span>
                  </>
                ) : (
                  <>
                    <Image className="w-8 h-8 text-gray-400" />
                    <span className="text-sm text-gray-500">{isEdit ? 'Click to upload new image (optional)' : 'Drop an image or click to browse'}</span>
                    <span className="text-xs text-gray-400">JPG, PNG or WebP (max 5MB)</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <button type="button" onClick={handleClose}
              className="flex-1 border border-gray-300 text-gray-700 py-2.5 rounded-lg font-semibold hover:bg-gray-50 cursor-pointer transition text-sm">Cancel</button>
            <button type="submit" disabled={loading}
              className="flex-1 bg-gradient-to-r from-blue-600 to-blue-700 text-white py-2.5 rounded-lg font-semibold hover:from-blue-700 hover:to-blue-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-all shadow-md hover:shadow-lg text-sm">
              {loading ? (
                <span className="flex items-center justify-center gap-2"><Loader2 className="animate-spin h-4 w-4" />{isEdit ? 'Updating...' : 'Adding...'}</span>
              ) : (isEdit ? 'Update Product' : 'Add Product')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
