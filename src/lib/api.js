import { supabase } from './supabase'

const BUCKET = 'products'

export function escapeHtml(str) {
  if (typeof str !== 'string') return str || ''
  const el = document.createElement('div')
  el.textContent = str
  return el.innerHTML
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

// ─── CATEGORIES ─────────────────────────────────
export async function getCategories() {
  const { data, error } = await supabase
    .from('category')
    .select('*')
    .order('category_name')
  if (error) throw error
  return data
}

export async function createCategory(category_name) {
  const { error } = await supabase.from('category').insert({ category_name })
  if (error) throw error
}

export async function updateCategory(id, category_name) {
  const { error } = await supabase
    .from('category')
    .update({ category_name })
    .eq('id', id)
  if (error) throw error
}

export async function deleteCategory(id) {
  const { error } = await supabase.from('category').delete().eq('id', id)
  if (error) throw error
}

// ─── BRANCHES ────────────────────────────────────
export async function getBranches() {
  const { data, error } = await supabase
    .from('branch')
    .select('*')
    .order('branch_name')
  if (error) throw error
  return data
}

export async function createBranch(values) {
  const slug = slugify(values.branch_name)
  const { data: existing } = await supabase
    .from('branch')
    .select('id')
    .eq('branch_slug', slug)
    .maybeSingle()
  if (existing) throw new Error(`Branch '${values.branch_name}' already exists.`)

  const { error } = await supabase.from('branch').insert({
    ...values,
    branch_slug: slug,
  })
  if (error) throw error
}

export async function updateBranch(id, values) {
  if (values.branch_name) {
    const slug = slugify(values.branch_name)
    const { data: dup } = await supabase
      .from('branch')
      .select('id')
      .eq('branch_slug', slug)
      .neq('id', id)
      .maybeSingle()
    if (dup) throw new Error(`Branch '${values.branch_name}' already exists.`)
    values.branch_slug = slug
  }
  const { error } = await supabase.from('branch').update(values).eq('id', id)
  if (error) throw error
}

export async function deleteBranch(id) {
  const { error } = await supabase.from('branch').delete().eq('id', id)
  if (error) throw error
}

// ─── PRODUCTS ───────────────────────────────────
export async function getProducts() {
  const { data, error } = await supabase
    .from('products')
    .select('*, category:category_id(category_name)')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data.map((p) => ({
    ...p,
    category_name: p.category?.category_name,
  }))
}

export async function createProduct(values) {
  const slug = slugify(values.product_name)
  const { data: existing } = await supabase
    .from('products')
    .select('id')
    .eq('product_slug', slug)
    .maybeSingle()
  if (existing) throw new Error(`A product named '${values.product_name}' already exists.`)

  const { error } = await supabase.from('products').insert({
    ...values,
    product_slug: slug,
  })
  if (error) throw error
}

export async function updateProduct(id, values) {
  if (values.product_name) {
    const slug = slugify(values.product_name)
    const { data: dup } = await supabase
      .from('products')
      .select('id')
      .eq('product_slug', slug)
      .neq('id', id)
      .maybeSingle()
    if (dup) throw new Error(`A product named '${values.product_name}' already exists.`)
    values.product_slug = slug
  }
  const { error } = await supabase.from('products').update(values).eq('id', id)
  if (error) throw error
}

export async function deleteProduct(id) {
  const { error } = await supabase.from('products').delete().eq('id', id)
  if (error) throw error
}

export async function uploadProductImage(file) {
  const ext = file.name.split('.').pop()
  const fileName = `${Date.now()}.${ext}`
  const { error } = await supabase.storage.from(BUCKET).upload(fileName, file, {
    cacheControl: '3600',
    upsert: false,
  })
  if (error) throw error
  const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(fileName)
  return urlData.publicUrl
}

export async function deleteProductImage(imageUrl) {
  if (!imageUrl) return
  const fileName = imageUrl.split('/').pop()
  const { error } = await supabase.storage.from(BUCKET).remove([fileName])
  if (error) console.error('Failed to delete image:', error)
}

// ─── INVENTORY ──────────────────────────────────
export async function getInventory(branchId) {
  const { data: products, error: prodError } = await supabase
    .from('products')
    .select('id, product_name, price, unit, category:category_id(category_name), status')
    .eq('status', 'Active')
    .order('product_name')
  if (prodError) throw prodError

  const { data: inventoryRows, error: invError } = await supabase
    .from('inventory')
    .select('*')
    .eq('branch_id', branchId)
  if (invError) throw invError

  const invMap = {}
  for (const row of inventoryRows || []) {
    invMap[row.product_id] = row
  }

  return (products || []).map((p) => {
    const inv = invMap[p.id]
    return {
      product_id: p.id,
      branch_id: parseInt(branchId),
      stock: inv ? parseFloat(inv.stock) : 0,
      product_name: p.product_name,
      price: p.price,
      unit: p.unit,
      category_name: p.category?.category_name,
      status: p.status,
    }
  })
}

export async function adjustInventory({ product_id, branch_id, quantity, type, reason, adjusted_by }) {
  const { data: existing } = await supabase
    .from('inventory')
    .select('stock')
    .eq('product_id', product_id)
    .eq('branch_id', branch_id)
    .maybeSingle()

  const previous_stock = existing ? parseFloat(existing.stock) : 0
  let new_stock = previous_stock

  if (type === 'add') new_stock = previous_stock + quantity
  else if (type === 'remove') new_stock = Math.max(0, previous_stock - quantity)
  else if (type === 'set') new_stock = quantity

  const { error: upsertError } = await supabase
    .from('inventory')
    .upsert({ product_id, branch_id, stock: new_stock }, { onConflict: 'product_id, branch_id' })
  if (upsertError) throw upsertError

  const { error: logError } = await supabase.from('inventory_adjustments').insert({
    product_id,
    branch_id,
    previous_stock,
    new_stock,
    quantity,
    type,
    reason,
    adjusted_by,
  })
  if (logError) throw logError

  return { previous_stock, new_stock }
}

export async function getInventoryAdjustments(productId, branchId) {
  let query = supabase
    .from('inventory_adjustments')
    .select('*, profile:adjusted_by(username)')
    .order('created_at', { ascending: false })
  if (productId) query = query.eq('product_id', productId)
  if (branchId) query = query.eq('branch_id', branchId)
  const { data, error } = await query
  if (error) throw error
  return data.map((a) => ({
    ...a,
    adjusted_by_name: a.profile?.username,
  }))
}

// ─── USERS / PROFILES ───────────────────────────────────
export async function getUsers(branchId) {
  let query = supabase
    .from('profiles')
    .select('*, branch:branch_id(branch_name)')
    .neq('status', 'Deleted')
  if (branchId) query = query.eq('branch_id', branchId)
  const { data, error } = await query.order('created_at', { ascending: false })
  if (error) throw error
  return data.map((u) => ({
    ...u,
    branch_name: u.branch?.branch_name,
    joined: u.created_at,
  }))
}

export async function getUserById(id) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*, branch:branch_id(branch_name)')
    .eq('id', id)
    .single()
  if (error) throw error
  return { ...data, branch_name: data.branch?.branch_name }
}

export async function createUser(values) {
  if (!values.password) throw new Error('Password is required to create a user.')

  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/signup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({
      email: values.email,
      password: values.password,
      data: {
        username: values.username,
        branch_id: values.branch_id,
      },
    }),
  })
  const authData = await res.json()

  if (!res.ok && (authData.msg || '').toLowerCase().includes('already registered')) {
    const { data: existing } = await supabase
      .from('profiles')
      .select('id, status')
      .eq('email', values.email)
      .maybeSingle()
    if (!existing) throw new Error('Auth user exists but profile not found.')
    if (existing.status === 'Active') throw new Error(`User '${values.email}' already exists.`)
    const { error: ue } = await supabase
      .from('profiles')
      .update({
        username: values.username,
        role: values.role,
        status: 'Active',
        branch_id: values.branch_id || null,
      })
      .eq('id', existing.id)
    if (ue) throw ue
    return
  }

  if (!res.ok) throw new Error(authData.error_description || authData.msg || authData.error || 'Failed to create auth user')

  const userId = authData.user?.id || authData.id
  if (!userId) throw new Error('No user ID returned from auth signup')

  for (let i = 0; i < 10; i++) {
    const { data } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', userId)
      .maybeSingle()
    if (data) {
      if (values.role && values.role !== 'Cashier') {
        const { error: rpcErr } = await supabase.rpc('admin_set_user_role', {
          target_id: userId,
          new_role: values.role,
        })
        if (rpcErr) throw rpcErr
      }
      return
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('Profile not created by trigger.')
}

export async function updateUser(id, values) {
  const { error } = await supabase.from('profiles').update(values).eq('id', id)
  if (error) throw error
}

export async function deleteUser(id) {
  const { error } = await supabase.from('profiles').update({ status: 'Deleted' }).eq('id', id)
  if (error) throw error
}

// ─── STORE SETTINGS ─────────────────────────────────────
export async function getStoreInfo() {
  const { data, error } = await supabase.from('store_info').select('*').eq('id', 1).single()
  if (error) throw error
  return data
}

export async function updateStoreInfo(values) {
  const { error } = await supabase.from('store_info').update(values).eq('id', 1)
  if (error) throw error
}

export async function getTaxSettings() {
  const { data, error } = await supabase.from('tax_settings').select('*').eq('id', 1).single()
  if (error) throw error
  return data
}

export async function updateTaxSettings(values) {
  const { error } = await supabase.from('tax_settings').update(values).eq('id', 1)
  if (error) throw error
}

export async function getReceiptSettings() {
  const { data, error } = await supabase.from('receipt_settings').select('*').eq('id', 1).single()
  if (error) throw error
  return data
}

export async function updateReceiptSettings(values) {
  const { error } = await supabase.from('receipt_settings').update(values).eq('id', 1)
  if (error) throw error
}

// ─── TRANSACTIONS / ORDERS ──────────────────────────────
export async function createOrder({ items, subtotal, tax, total, tendered, change, payment_method, user_id, branch_id, customer_name }) {
  const date = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
  const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '')
  const rand = Math.floor(Math.random() * 99999).toString().padStart(5, '0')
  const transaction_code = `TRX-${dateStr}-${rand}`

  const { data: tx, error: txError } = await supabase
    .from('transactions')
    .insert({
      transaction_code,
      user_id,
      branch_id,
      subtotal,
      tax,
      total,
      tendered,
      change,
      payment_method,
      customer_name,
    })
    .select()
    .single()
  if (txError) throw txError

  const orderItems = items.map((item) => ({
    transaction_id: tx.id,
    product_id: item.product_id,
    product_name: item.product_name,
    quantity: item.quantity,
    unit: item.unit,
    unit_price: item.unit_price,
    total_price: item.total_price,
  }))

  const { error: itemsError } = await supabase.from('transaction_items').insert(orderItems)
  if (itemsError) throw itemsError

  // Deduct inventory for each item
  for (const item of items) {
    const { data: inv } = await supabase
      .from('inventory')
      .select('stock')
      .eq('product_id', item.product_id)
      .eq('branch_id', branch_id)
      .maybeSingle()

    const previous_stock = inv ? parseFloat(inv.stock) : 0
    const new_stock = Math.max(0, previous_stock - item.quantity)

    await supabase
      .from('inventory')
      .upsert({ product_id: item.product_id, branch_id, stock: new_stock }, { onConflict: 'product_id, branch_id' })

    await supabase.from('inventory_adjustments').insert({
      product_id: item.product_id,
      branch_id,
      previous_stock,
      new_stock,
      quantity: item.quantity,
      type: 'remove',
      reason: `Sale: ${transaction_code}`,
      adjusted_by: user_id,
    })
  }

  return { transaction_code, id: tx.id }
}

export async function getTransactions(branchId, limit = 50) {
  let query = supabase
    .from('transactions')
    .select('*, transaction_items(*)')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (branchId) query = query.eq('branch_id', branchId)
  const { data, error } = await query
  if (error) throw error
  return data
}

// ─── REPORTS ────────────────────────────────────────────
export async function getReports(from, to, branchId) {
  let query = supabase
    .from('transactions')
    .select('*, user_id, branch:branch_id(branch_name), items:transaction_items(*, product:product_id(product_name))')
    .gte('created_at', `${from} 00:00:00`)
    .lte('created_at', `${to} 23:59:59`)
    .order('created_at', { ascending: false })

  if (branchId) {
    query = query.eq('branch_id', branchId)
  }

  const { data: transactions, error } = await query
  if (error) throw error

  // Batch-fetch usernames for all unique user_ids
  const userIds = [...new Set((transactions || []).map((t) => t.user_id).filter(Boolean))]
  const usernameMap = {}
  if (userIds.length > 0) {
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, username')
      .in('id', userIds)
    if (profiles) {
      profiles.forEach((p) => { usernameMap[p.id] = p.username })
    }
  }

  const enriched = (transactions || []).map((t) => ({
    ...t,
    username: usernameMap[t.user_id],
    branch_name: t.branch?.branch_name,
    items: t.items || [],
    itemCount: (t.items || []).reduce((s, i) => s + Number(i.quantity), 0),
  }))

  const completed = enriched.filter((t) => t.status !== 'Voided')

  const totalSales = completed.reduce((s, t) => s + Number(t.total), 0)
  const totalOrders = completed.length

  // Build product summary
  const summaryMap = {}
  for (const t of completed) {
    for (const item of t.items) {
      const key = item.product_id
      if (!summaryMap[key]) {
        summaryMap[key] = {
          product_id: item.product_id,
          product_name: item.product?.product_name || item.product_name || 'Unknown',
          unit: item.unit || '',
          total_qty: 0,
          total_sales: 0,
        }
      }
      summaryMap[key].total_qty += Number(item.quantity)
      summaryMap[key].total_sales += Number(item.total_price)
    }
  }

  return {
    summary: { totalSales, totalOrders, avgOrder: totalOrders ? totalSales / totalOrders : 0 },
    transactions: enriched,
    productSummary: Object.values(summaryMap).sort((a, b) => b.total_sales - a.total_sales),
  }
}

// ─── VOID REQUESTS ─────────────────────────────────────
export async function getVoidRequests() {
  const { data, error } = await supabase
    .from('void_requests')
    .select('*, transaction:transaction_id(transaction_code, total, created_at, status), requester:requested_by(username), reviewer:reviewed_by(username)')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data.map((r) => ({
    ...r,
    transaction_code: r.transaction?.transaction_code,
    transaction_total: r.transaction?.total,
    transaction_status: r.transaction?.status,
    sales_date: r.transaction?.created_at,
    requester_name: r.requester?.username,
    reviewer_name: r.reviewer?.username,
  }))
}

export async function getPendingVoidRequest(transactionId, userId) {
  const { data, error } = await supabase
    .from('void_requests')
    .select('id, status')
    .eq('transaction_id', transactionId)
    .eq('requested_by', userId)
    .eq('status', 'Pending')
    .maybeSingle()
  if (error) throw error
  return data
}

export async function requestVoid(transactionId, reason, userId) {
  const { error } = await supabase.from('void_requests').insert({
    transaction_id: transactionId,
    reason,
    requested_by: userId,
  })
  if (error) throw error
}

export async function reviewVoidRequest(requestId, status, reviewerId) {
  const { error } = await supabase
    .from('void_requests')
    .update({ status, reviewed_by: reviewerId, reviewed_at: new Date().toISOString() })
    .eq('id', requestId)
  if (error) throw error
}

export async function voidTransaction(transactionId, voidedBy) {
  const { error } = await supabase
    .from('transactions')
    .update({
      status: 'Voided',
      voided_at: new Date().toISOString(),
      voided_by: voidedBy || null,
    })
    .eq('id', transactionId)
  if (error) throw error
}

// ─── CHAT ─────────────────────────────────

export async function getMessages() {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .order('created_at', { ascending: true })
  if (error) throw error
  return data || []
}

export async function sendMessage({ user_id, username, role, branch_name, message }) {
  const { error } = await supabase.from('messages').insert({
    user_id, username, role, branch_name, message,
  })
  if (error) throw error
}

// ─── SESSIONS ──────────────────────────────

export async function upsertSession({ user_id, username, role, branch_name }) {
  const { error } = await supabase.from('user_sessions').upsert({
    user_id,
    username,
    role,
    branch_name,
    last_seen_at: new Date().toISOString(),
  }, { onConflict: 'user_id' })
  if (error) console.error('Session upsert error:', error)
}

export async function removeSession(userId) {
  const { error } = await supabase.from('user_sessions').delete().eq('user_id', userId)
  if (error) console.error('Session remove error:', error)
}
