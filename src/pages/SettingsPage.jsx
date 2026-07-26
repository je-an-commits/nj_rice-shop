import { useState, useEffect } from 'react'
import { Store, Percent, Receipt, Save, Loader2, CheckCircle2, AlertCircle, Lock, User } from 'lucide-react'
import { getStoreInfo, updateStoreInfo, getTaxSettings, updateTaxSettings, getReceiptSettings, updateReceiptSettings, updateUser } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import usePageTitle from '../usePageTitle'

export default function SettingsPage() {
  usePageTitle('Settings')
  const { user, profile, refreshProfile } = useAuth()
  const isAdmin = profile?.role === 'Admin'

  const [store, setStore] = useState({ store_name: '' })
  const [username, setUsername] = useState(profile?.username || '')
  const [loading, setLoading] = useState(true)
  const [savingStore, setSavingStore] = useState(false)
  const [savingUsername, setSavingUsername] = useState(false)
  const [savingTax, setSavingTax] = useState(false)
  const [savingReceipt, setSavingReceipt] = useState(false)
  const [toast, setToast] = useState(null)

  const [tax, setTax] = useState({ rate: '12', type: 'VAT', include_in_price: true })

  const [receipt, setReceipt] = useState({
    header: 'RICE SHOP',
    footer: 'Thank you for your patronage!',
    show_tax: true,
    show_address: true,
  })

  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  })
  const [changingPassword, setChangingPassword] = useState(false)

  useEffect(() => {
    const promises = []
    if (isAdmin) promises.push(getStoreInfo())
    promises.push(getTaxSettings(), getReceiptSettings())

    Promise.all(promises)
      .then(([storeData, taxData, receiptData]) => {
        if (isAdmin) {
          setStore({ store_name: storeData?.store_name || '' })
        }
        setTax({
          rate: String(taxData.rate || '12'),
          type: taxData.type || 'VAT',
          include_in_price: Boolean(taxData.include_in_price),
        })
        setReceipt({
          header: receiptData.header || 'RICE SHOP',
          footer: receiptData.footer || 'Thank you for your patronage!',
          show_tax: Boolean(receiptData.show_tax),
          show_address: Boolean(receiptData.show_address),
        })
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [isAdmin])

  const handleSaveStore = async () => {
    setSavingStore(true)
    try {
      await updateStoreInfo(store)
      setToast({ type: 'success', text: 'Store information saved!' })
    } catch {
      setToast({ type: 'error', text: 'Failed to save store information' })
    } finally {
      setSavingStore(false)
      setTimeout(() => setToast(null), 3000)
    }
  }

  const handleSaveUsername = async () => {
    setSavingUsername(true)
    try {
      await updateUser(user.id, { username: username.trim() })
      await refreshProfile()
      setToast({ type: 'success', text: 'Username updated successfully!' })
    } catch (err) {
      setToast({ type: 'error', text: err?.message || 'Failed to update username' })
    } finally {
      setSavingUsername(false)
      setTimeout(() => setToast(null), 3000)
    }
  }

  const handleSaveTax = async () => {
    setSavingTax(true)
    try {
      await updateTaxSettings({ rate: parseFloat(tax.rate), type: tax.type, include_in_price: tax.include_in_price })
      setToast({ type: 'success', text: 'Tax settings saved!' })
    } catch {
      setToast({ type: 'error', text: 'Failed to save tax settings' })
    } finally {
      setSavingTax(false)
      setTimeout(() => setToast(null), 3000)
    }
  }

  const handleChangePassword = async (e) => {
    e.preventDefault()
    setChangingPassword(true)
    try {
      if (passwordForm.new_password !== passwordForm.confirm_password) {
        throw new Error('Passwords do not match.')
      }
      if (!passwordForm.current_password) {
        throw new Error('Current password is required.')
      }
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: user?.email,
        password: passwordForm.current_password,
      })
      if (signInError) throw new Error('Current password is incorrect.')

      const { error } = await supabase.auth.updateUser({
        password: passwordForm.new_password,
      })
      if (error) throw new Error(error.message)
      setToast({ type: 'success', text: 'Password changed successfully!' })
      setPasswordForm({ current_password: '', new_password: '', confirm_password: '' })
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to change password' })
    } finally {
      setChangingPassword(false)
      setTimeout(() => setToast(null), 3000)
    }
  }

  const handleSaveReceipt = async () => {
    setSavingReceipt(true)
    try {
      await updateReceiptSettings(receipt)
      setToast({ type: 'success', text: 'Receipt settings saved!' })
    } catch {
      setToast({ type: 'error', text: 'Failed to save receipt settings' })
    } finally {
      setSavingReceipt(false)
      setTimeout(() => setToast(null), 3000)
    }
  }

  if (loading) {
    return <div className="p-6 flex justify-center py-20"><Loader2 className="animate-spin w-6 h-6 text-gray-400" /></div>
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

      <div className="space-y-6">
        {isAdmin ? (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200">
            <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2"><Store className="w-5 h-5 text-gray-500" /><h2 className="text-sm sm:text-base font-bold text-gray-800">Store Information</h2></div>
              <button onClick={handleSaveStore} disabled={savingStore}
                className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold hover:from-blue-700 hover:to-blue-800 disabled:opacity-50 cursor-pointer transition text-xs sm:text-sm">
                {savingStore ? <Loader2 className="animate-spin w-4 h-4" /> : <Save className="w-4 h-4" />}Save
              </button>
            </div>
            <div className="p-4 sm:p-6 grid grid-cols-1 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Store Name</label>
                <input type="text" value={store.store_name} onChange={(e) => setStore((p) => ({ ...p, store_name: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200">
            <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2"><User className="w-5 h-5 text-gray-500" /><h2 className="text-sm sm:text-base font-bold text-gray-800">Personal Information</h2></div>
              <button onClick={handleSaveUsername} disabled={savingUsername}
                className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold hover:from-blue-700 hover:to-blue-800 disabled:opacity-50 cursor-pointer transition text-xs sm:text-sm">
                {savingUsername ? <Loader2 className="animate-spin w-4 h-4" /> : <Save className="w-4 h-4" />}Save
              </button>
            </div>
            <div className="p-4 sm:p-6 grid grid-cols-1 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Username</label>
                <input type="text" value={username} onChange={(e) => setUsername(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>
          </div>
        )}

        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2"><Percent className="w-5 h-5 text-gray-500" /><h2 className="text-sm sm:text-base font-bold text-gray-800">Tax Settings</h2></div>
            <button onClick={handleSaveTax} disabled={savingTax}
              className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold hover:from-blue-700 hover:to-blue-800 disabled:opacity-50 cursor-pointer transition text-xs sm:text-sm">
              {savingTax ? <Loader2 className="animate-spin w-4 h-4" /> : <Save className="w-4 h-4" />}Save
            </button>
          </div>
          <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Tax Rate (%)</label>
              <input type="number" step="0.01" value={tax.rate} onChange={(e) => setTax((p) => ({ ...p, rate: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Tax Type</label>
              <select value={tax.type} onChange={(e) => setTax((p) => ({ ...p, type: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option>VAT</option><option>Non-VAT</option><option>Percentage Tax</option>
              </select>
            </div>
            <div className="sm:col-span-2 flex items-center gap-3">
              <input id="includeTax" type="checkbox" checked={tax.include_in_price} onChange={(e) => setTax((p) => ({ ...p, include_in_price: e.target.checked }))}
                className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
              <label htmlFor="includeTax" className="text-sm text-gray-700 cursor-pointer">Tax is included in product prices</label>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2"><Receipt className="w-5 h-5 text-gray-500" /><h2 className="text-sm sm:text-base font-bold text-gray-800">Receipt Settings</h2></div>
            <button onClick={handleSaveReceipt} disabled={savingReceipt}
              className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold hover:from-blue-700 hover:to-blue-800 disabled:opacity-50 cursor-pointer transition text-xs sm:text-sm">
              {savingReceipt ? <Loader2 className="animate-spin w-4 h-4" /> : <Save className="w-4 h-4" />}Save
            </button>
          </div>
          <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold text-gray-700 mb-1">Receipt Header</label>
              <input type="text" value={receipt.header} onChange={(e) => setReceipt((p) => ({ ...p, header: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold text-gray-700 mb-1">Receipt Footer</label>
              <input type="text" value={receipt.footer} onChange={(e) => setReceipt((p) => ({ ...p, footer: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div className="flex items-center gap-3">
              <input id="showTax" type="checkbox" checked={receipt.show_tax} onChange={(e) => setReceipt((p) => ({ ...p, show_tax: e.target.checked }))}
                className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
              <label htmlFor="showTax" className="text-sm text-gray-700 cursor-pointer">Show tax breakdown</label>
            </div>
            <div className="flex items-center gap-3">
              <input id="showAddress" type="checkbox" checked={receipt.show_address} onChange={(e) => setReceipt((p) => ({ ...p, show_address: e.target.checked }))}
                className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
              <label htmlFor="showAddress" className="text-sm text-gray-700 cursor-pointer">Show store address</label>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2"><Lock className="w-5 h-5 text-gray-500" /><h2 className="text-sm sm:text-base font-bold text-gray-800">Change Password</h2></div>
          </div>
          <form onSubmit={handleChangePassword} className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold text-gray-700 mb-1">Current Password</label>
              <input type="password" required value={passwordForm.current_password} onChange={(e) => setPasswordForm((p) => ({ ...p, current_password: e.target.value }))} placeholder="Enter current password"
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">New Password</label>
              <input type="password" required minLength={6} value={passwordForm.new_password} onChange={(e) => setPasswordForm((p) => ({ ...p, new_password: e.target.value }))} placeholder="At least 6 characters"
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Confirm New Password</label>
              <input type="password" required minLength={6} value={passwordForm.confirm_password} onChange={(e) => setPasswordForm((p) => ({ ...p, confirm_password: e.target.value }))} placeholder="Repeat new password"
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <button type="submit" disabled={changingPassword}
                className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-4 sm:px-6 py-2 rounded-lg font-semibold hover:from-blue-700 hover:to-blue-800 disabled:opacity-50 cursor-pointer transition text-sm">
                {changingPassword ? <Loader2 className="animate-spin w-4 h-4" /> : <Save className="w-4 h-4" />}
                Update Password
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
