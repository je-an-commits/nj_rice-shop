import { useState, useEffect } from 'react'
import { Search, Plus, Pencil, Trash2, X, Loader2, ShieldCheck, Shield, CheckCircle2, AlertCircle } from 'lucide-react'
import { getUsers, getBranches, createUser, updateUser, deleteUser } from '../lib/api'
import usePageTitle from '../usePageTitle'

export default function UsersPage() {
  usePageTitle('Users')
  const [users, setUsers] = useState([])
  const [branches, setBranches] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingUser, setEditingUser] = useState(null)
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'Cashier', status: 'Active', branch_id: '' })
  const [toast, setToast] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const fetchUsers = async () => {
    try {
      const data = await getUsers()
      setUsers(data)
    } catch {} finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchUsers()
    getBranches().then(setBranches).catch(() => {})
  }, [])

  const filtered = users.filter((u) =>
    (u.username || '').toLowerCase().includes(search.toLowerCase())
  )

  const openAdd = () => {
    setEditingUser(null)
    setForm({ name: '', email: '', password: '', role: 'Cashier', status: 'Active', branch_id: '' })
    setShowModal(true)
  }

  const openEdit = (user) => {
    setEditingUser(user)
    setForm({
      name: user.username || '',
      email: user.email,
      password: '',
      role: user.role,
      status: user.status,
      branch_id: user.branch_id ? String(user.branch_id) : '',
    })
    setShowModal(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    try {
      if (editingUser) {
        await updateUser(editingUser.id, {
          username: form.name,
          email: form.email,
          role: form.role,
          status: form.status,
          branch_id: form.branch_id ? parseInt(form.branch_id) : null,
        })
        setToast({ type: 'success', text: 'Update Success!' })
      } else {
        await createUser({
          username: form.name,
          email: form.email,
          password: form.password,
          role: form.role,
          status: form.status,
          branch_id: form.branch_id ? parseInt(form.branch_id) : null,
        })
        setToast({ type: 'success', text: 'User created successfully!' })
      }
      setShowModal(false)
      fetchUsers()
    } catch (err) {
      setToast({ type: 'error', text: err?.message || 'Something went wrong, please try again!' })
    } finally {
      setTimeout(() => setToast(null), 3000)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteUser(deleteTarget.id)
      setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id))
      setDeleteTarget(null)
      setToast({ type: 'success', text: 'User deleted successfully!' })
    } catch (err) {
      setToast({ type: 'error', text: err.details || err.message || 'Something went wrong, please try again!' })
    } finally {
      setDeleting(false)
      setTimeout(() => setToast(null), 3000)
    }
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

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Users</h1>
          <p className="text-sm text-gray-500 mt-0.5">Manage staff accounts</p>
        </div>
        <button onClick={openAdd}
          className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-4 sm:px-5 py-2 rounded-lg font-semibold hover:from-blue-700 hover:to-blue-800 cursor-pointer transition shadow-md text-sm">
          <Plus className="w-4 h-4 sm:w-5 sm:h-5" /><span className="hidden sm:inline">Add User</span><span className="sm:hidden">Add</span>
        </button>
      </div>

      <div className="relative mb-6">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input type="text" placeholder="Search users..." value={search} onChange={(e) => setSearch(e.target.value)}
          className="w-full border border-gray-300 rounded-lg pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white" />
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-600 uppercase text-xs tracking-wider">
                <th className="text-left px-3 sm:px-5 py-2.5 sm:py-3.5 font-semibold">Name</th>
                <th className="text-left px-3 sm:px-5 py-2.5 sm:py-3.5 font-semibold">Email</th>
                <th className="text-left px-3 sm:px-5 py-2.5 sm:py-3.5 font-semibold">Branch</th>
                <th className="text-left px-3 sm:px-5 py-2.5 sm:py-3.5 font-semibold">Role</th>
                <th className="text-left px-3 sm:px-5 py-2.5 sm:py-3.5 font-semibold">Status</th>
                <th className="text-left px-3 sm:px-5 py-2.5 sm:py-3.5 font-semibold">Joined</th>
                <th className="text-right px-3 sm:px-5 py-2.5 sm:py-3.5 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan={7} className="px-3 sm:px-5 py-8 sm:py-12 text-center text-gray-400"><Loader2 className="animate-spin w-5 h-5 mx-auto" /></td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} className="px-3 sm:px-5 py-8 sm:py-12 text-center text-gray-400">No users found</td></tr>
              ) : (
                filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-gray-50 transition">
                    <td className="px-3 sm:px-5 py-2 sm:py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                          <span className="text-xs font-bold text-blue-600">
                            {(u.username || '').split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                          </span>
                        </div>
                        <span className="font-medium text-gray-800">{u.username}</span>
                      </div>
                    </td>
                    <td className="px-3 sm:px-5 py-2 sm:py-3 text-gray-600">{u.email}</td>
                    <td className="px-3 sm:px-5 py-2 sm:py-3 text-gray-600">{u.branch_name || '-'}</td>
                    <td className="px-3 sm:px-5 py-2 sm:py-3">
                      <span className="flex items-center gap-1.5 text-gray-700">
                        {u.role === 'Admin' ? <ShieldCheck className="w-4 h-4 text-blue-600" /> : <Shield className="w-4 h-4 text-gray-400" />}
                        {u.role}
                      </span>
                    </td>
                    <td className="px-3 sm:px-5 py-2 sm:py-3">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        u.status === 'Active' ? 'bg-green-100 text-green-700' : u.status === 'Deleted' ? 'bg-red-100 text-red-600' : 'bg-gray-100 text-gray-500'
                      }`}>{u.status}</span>
                    </td>
                    <td className="px-3 sm:px-5 py-2 sm:py-3 text-gray-500">{new Date(u.joined || u.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}</td>
                    <td className="px-3 sm:px-5 py-2 sm:py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openEdit(u)} className="p-1.5 rounded-lg text-gray-400 hover:text-amber-600 hover:bg-amber-50 cursor-pointer transition" title="Edit"><Pencil className="w-4 h-4" /></button>
                        <button onClick={() => setDeleteTarget(u)} className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 cursor-pointer transition" title="Delete"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-gradient-to-r from-gray-700 to-gray-800 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
              <h2 className="text-sm sm:text-lg font-bold text-white">{editingUser ? 'Edit User' : 'Add User'}</h2>
              <button onClick={() => setShowModal(false)} className="text-white/80 hover:text-white cursor-pointer"><X className="w-4 h-4 sm:w-5 sm:h-5" /></button>
            </div>
            <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Full Name</label>
                <input type="text" required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Email</label>
                <input type="email" required value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              {!editingUser && (
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Password</label>
                  <input type="password" required value={form.password} onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              )}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Branch</label>
                <select value={form.branch_id} onChange={(e) => setForm((p) => ({ ...p, branch_id: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">No branch</option>
                  {branches.map((b) => (<option key={b.id} value={String(b.id)}>{b.branch_name}</option>))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Role</label>
                  <select value={form.role} onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="Admin">Admin</option><option value="Cashier">Cashier</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Status</label>
                  <select value={form.status} onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="Active">Active</option><option value="Inactive">Inactive</option><option value="Deleted">Deleted</option>
                  </select>
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowModal(false)}
                  className="flex-1 border border-gray-300 text-gray-700 py-2.5 rounded-lg font-semibold hover:bg-gray-50 cursor-pointer transition text-sm">Cancel</button>
                <button type="submit"
                  className="flex-1 bg-gradient-to-r from-blue-600 to-blue-700 text-white py-2.5 rounded-lg font-semibold hover:from-blue-700 hover:to-blue-800 cursor-pointer transition text-sm">
                  {editingUser ? 'Update User' : 'Add User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 text-center">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-gray-800">Delete User</h2>
            <p className="text-sm text-gray-500 mt-1">Are you sure you want to delete <strong>{deleteTarget.username}</strong>? This action cannot be undone.</p>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setDeleteTarget(null)} className="flex-1 border border-gray-300 text-gray-700 py-2 rounded-lg font-semibold hover:bg-gray-50 cursor-pointer transition text-sm">Cancel</button>
              <button onClick={confirmDelete} disabled={deleting}
                className="flex-1 bg-red-600 text-white py-2 rounded-lg font-semibold hover:bg-red-700 disabled:opacity-50 cursor-pointer transition text-sm">
                {deleting ? <span className="flex items-center justify-center gap-2"><Loader2 className="animate-spin w-4 h-4" />Deleting...</span> : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
