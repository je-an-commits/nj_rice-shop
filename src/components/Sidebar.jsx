import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  FileBarChart,
  Users,
  Settings,
  Building2,
  Wheat,
  LogOut,
} from 'lucide-react'

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/pos', label: 'POS', icon: ShoppingCart },
  { to: '/reports', label: 'Reports', icon: FileBarChart },
  { to: '/users', label: 'Users', icon: Users },
  { to: '/branches', label: 'Branches', icon: Building2 },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export default function Sidebar({ mobileOpen, onClose }) {
  const [collapsed, setCollapsed] = useState(false)
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const isAdmin = profile?.role === 'Admin'
  const visibleItems = navItems.filter((item) => isAdmin || item.to !== '/users' && item.to !== '/branches')

  const handleLogout = async () => {
    await signOut()
    navigate('/sign-in')
  }

  return (
    <aside
      className={`bg-white border-r border-gray-200 flex flex-col transition-all duration-300 fixed left-0 top-0 h-screen z-40 ${
        collapsed ? 'w-16' : 'w-60'
      } ${
        mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
      }`}
    >
      <button
        onClick={() => setCollapsed((prev) => !prev)}
        className="flex items-center gap-3 px-3 h-16 border-b border-gray-200 shrink-0 w-full cursor-pointer text-left"
        title={collapsed ? 'Expand' : 'Collapse'}
      >
        <div className="bg-blue-600 rounded-lg p-1.5 shrink-0 pointer-events-none">
          <Wheat className="w-6 h-6 text-white" />
        </div>
        {!collapsed && (
          <div className="flex-1 overflow-hidden">
            <p className="text-sm font-bold text-gray-800 leading-tight">Rice Shop</p>
            <p className="text-[10px] text-gray-500 leading-tight">POS System</p>
          </div>
        )}
      </button>

      <nav className="flex-1 py-4 px-2 space-y-1 overflow-y-auto">
        {visibleItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={() => onClose?.()}
            title={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-gray-600 hover:bg-gray-100'
              }`
            }
          >
            <item.icon className="w-5 h-5 shrink-0" />
            {!collapsed && <span className="truncate">{item.label}</span>}
          </NavLink>
        ))}
        <div className="border-t border-gray-200 pt-2 mt-2">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            title="Logout"
          >
            <LogOut className="w-5 h-5 shrink-0" />
            {!collapsed && <span className="truncate">Logout</span>}
          </button>
        </div>
      </nav>
    </aside>
  )
}
