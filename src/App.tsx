import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from 'react'
import { languages, translate, type LanguageCode } from './i18n'
import {
  Activity, AlertTriangle, ArrowDownToLine, ArrowLeftRight,
  ArrowUpFromLine, BarChart3, Bell, Boxes,
  Check, CircleDollarSign, Download, Layers, LayoutDashboard,
  LogIn, LogOut, Moon, Package, Pencil, Plus, Search, Settings,
  Sparkles, Sun, Tags, Trash2, Truck, Users, Warehouse, X
} from 'lucide-react'
import { api, API_USE_MOCK, type ApiInventory, type ApiUser, type ApiWarehouse } from './services/api'
import { enableDemoMode, disableDemoMode, isDemoMode } from './services/demoApi'
const AIAssistant = lazy(() => import('./components/AIAssistant'))
const BarcodeScanner = lazy(() =>
  import('./components/BarcodeScanner').then(module => ({ default: module.BarcodeScanner }))
)
const BarcodePreview = lazy(() =>
  import('./components/BarcodePreview').then(module => ({ default: module.BarcodePreview }))
)


type Page =
  | 'Dashboard' | 'Items' | 'Categories' | 'Subcategories' | 'Transaction Type'
  | 'Inventory' | 'Transaction History' | 'Warehouses' | 'Suppliers' | 'Reports'
  | 'AI Assistant' | 'User Management' | 'Settings' | 'Upgrade'

type Role = 'Admin' | 'Staff' | 'Warehouse Manager'

type Item = {
  id: string | number
  name: string
  sku: string
  category: string
  subCategory?: string
  subCategoryId?: string
  supplierId?: string | null
  supplierName?: string
  quantity: number
  minimum: number
  price: number
  cost: number
}

type Category = {
  id: string
  name: string
  description: string // optional in the UI, empty string when not provided
}

type SubCategory = {
  id: string
  categoryId: string
  name: string
  description: string // optional
}

type StockOutReason = 'SALE' | 'DAMAGED' | 'LOST' | 'INTERNAL_USE'

type Transaction = {
  id: string | number
  itemId: string | number
  itemName: string
  type: string
  quantity: number
  date: string
  detail: string
  stockOutReason?: StockOutReason | null
  unitSellingPrice?: number | null
  unitPurchasePrice?: number | null
}

const stockOutReasonLabel = (
  transaction: Pick<Transaction, 'type' | 'stockOutReason'>
): string => {
  if (transaction.stockOutReason === 'SALE') return 'Sale'
  if (transaction.stockOutReason === 'DAMAGED') return 'Damaged'
  if (transaction.stockOutReason === 'LOST') return 'Lost'
  if (transaction.stockOutReason === 'INTERNAL_USE') return 'Internal Use'
  return transaction.type === 'Stock Out' ? 'Legacy / unspecified' : 'ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â'
}

type Supplier = {
  id: string
  name: string
  contact: string
  email: string
  address: string
}

type Account = {
  name: string
  firstName: string
  lastName: string
  email: string
  role: Role
}

// The backend decides each user's role; map its value to our four roles.
const normalizeRole = (value?: string): Role => {
  const key = (value ?? '').toLowerCase().replace(/[\s_-]/g, '')
  if (key === 'admin') return 'Admin'
  if (key === 'warehousemanager') return 'Warehouse Manager'
  return 'Staff'
}

const toAccount = (user: ApiUser): Account => ({
  name: (user.firstName + ' ' + user.lastName).trim(),
  firstName: user.firstName,
  lastName: user.lastName,
  email: user.email,
  role: normalizeRole(user.role)
})

// ---------------------------------------------------------------------------
const makeEmployeeEmail = (
  firstName: string,
  lastName: string,
  accounts: ApiUser[]
): string => {
  const clean = (value: string) =>
    value.normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '')

  const first = clean(firstName)
  const last = clean(lastName)

  if (!first || !last) return ''

  const base = `${first}.${last}`
  const existing = new Set(accounts.map(account => account.email.toLowerCase()))

  let candidate = `${base}@tinydepot.com`
  let suffix = 2

  while (existing.has(candidate)) {
    candidate = `${base}${suffix}@tinydepot.com`
    suffix += 1
  }

  return candidate
}
// Role permissions (frontend only; the backend must enforce the same rules)
// ---------------------------------------------------------------------------
const pageAccess: Record<Role, Page[]> = {
  Admin: [
    'Dashboard', 'Items', 'Categories', 'Subcategories', 'Transaction Type',
    'Inventory', 'Transaction History', 'Warehouses', 'Suppliers', 'Reports', 'AI Assistant', 'User Management', 'Settings', 'Upgrade'
  ],
  'Warehouse Manager': [
    'Dashboard', 'Items', 'Categories', 'Subcategories', 'Transaction Type',
    'Inventory', 'Transaction History', 'Warehouses', 'Settings'
  ],
  Staff: ['Dashboard', 'Items', 'Transaction Type', 'Transaction History', 'Settings']
}

const permissions: Record<Role, {
  manageCategories: boolean
  manageItems: boolean
  deleteItems: boolean
  manageSuppliers: boolean
}> = {
  Admin: { manageCategories: true, manageItems: true, deleteItems: true, manageSuppliers: true },
  'Warehouse Manager': { manageCategories: false, manageItems: true, deleteItems: false, manageSuppliers: false },
  Staff: { manageCategories: false, manageItems: false, deleteItems: false, manageSuppliers: false }
}

const readStore = <T,>(key: string, fallback: T): T => {
  try {
    const value = localStorage.getItem(`tinydepot-${key}`)
    return value ? JSON.parse(value) as T : fallback
  } catch {
    return fallback
  }
}

const currencies = [
  { code: 'TRY', name: 'Turkish Lira' },
  { code: 'USD', name: 'US Dollar' },
  { code: 'EUR', name: 'Euro' },
  { code: 'GBP', name: 'British Pound' },
  { code: 'SAR', name: 'Saudi Riyal' },
  { code: 'AED', name: 'UAE Dirham' },
  { code: 'EGP', name: 'Egyptian Pound' },
  { code: 'CAD', name: 'Canadian Dollar' },
  { code: 'AUD', name: 'Australian Dollar' },
  { code: 'CHF', name: 'Swiss Franc' },
  { code: 'JPY', name: 'Japanese Yen' },
  { code: 'INR', name: 'Indian Rupee' }
]

const BASE_CURRENCY = 'TRY'

// Approximate fallback rates, replaced when live rates are downloaded.
const defaultRates: Record<string, number> = {
  USD: 1, TRY: 42, EUR: 0.92, GBP: 0.78,
  SAR: 3.75, AED: 3.6725, EGP: 50,
  CAD: 1.39, AUD: 1.53, CHF: 0.88,
  JPY: 150, INR: 86
}

const roundCurrency = (value: number) =>
  Math.round(value * 100) / 100



const initialItems: Item[] = [
  { id: 1, name: 'Mechanical Keyboard', sku: 'TD-001', category: 'Electronics', quantity: 50, minimum: 10, price: 1200, cost: 800 },
  { id: 2, name: 'Wireless Mouse', sku: 'TD-002', category: 'Electronics', quantity: 2, minimum: 10, price: 650, cost: 400 },
  { id: 3, name: 'USB Cable', sku: 'TD-003', category: 'Accessories', quantity: 5, minimum: 15, price: 180, cost: 90 },
  { id: 4, name: 'Notebook A5', sku: 'TD-004', category: 'Stationery', quantity: 3, minimum: 10, price: 90, cost: 45 },
  { id: 5, name: 'Monitor 24 inch', sku: 'TD-005', category: 'Electronics', quantity: 12, minimum: 5, price: 4200, cost: 3200 },
  { id: 6, name: 'Printer Ink Black', sku: 'TD-006', category: 'Office Supplies', quantity: 1, minimum: 5, price: 750, cost: 500 },
  { id: 7, name: 'Laptop Stand', sku: 'TD-007', category: 'Accessories', quantity: 18, minimum: 5, price: 950, cost: 600 },
  { id: 8, name: 'HDMI Cable 2m', sku: 'TD-008', category: 'Accessories', quantity: 34, minimum: 10, price: 250, cost: 130 }
]

const navigation: { name: Page; icon: typeof LayoutDashboard }[] = [
  { name: 'Dashboard', icon: LayoutDashboard },
  { name: 'Items', icon: Package },
  { name: 'Inventory', icon: Boxes },
  { name: 'Transaction History', icon: Activity },
  { name: 'Categories', icon: Tags },
  { name: 'Subcategories', icon: Layers },
  { name: 'Transaction Type', icon: ArrowLeftRight },
  { name: 'Warehouses', icon: Warehouse },
  { name: 'Suppliers', icon: Truck },
  { name: 'User Management', icon: Users },
  { name: 'Reports', icon: BarChart3 },
  { name: 'AI Assistant', icon: Sparkles },
  { name: 'Settings', icon: Settings }
]

const buttonPrimary =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50'

const buttonSecondary =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'

const inputClass =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-blue-900'

const labelClass =
  'mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300'

function App() {
  // Authentication
  const [currentUser, setCurrentUser] = useState<Account | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [authSuccess, setAuthSuccess] = useState('')

  // Language preference is available before and after authentication.
  const [language, setLanguage] = useState<LanguageCode>(() => {
    const saved = readStore<string>('language', 'en')
    return languages.some(entry => entry.code === saved) ? saved as LanguageCode : 'en'
  })
  const t = (key: string) => translate(language, key)
  const localeForLanguage: Record<LanguageCode, string> = {
    en: 'en-US',
    tr: 'tr-TR',
    ar: 'ar',
    fr: 'fr-FR',
    es: 'es-ES',
    de: 'de-DE',
    pt: 'pt-PT',
    it: 'it-IT',
    ru: 'ru-RU',
    zh: 'zh-CN',
    ja: 'ja-JP',
    hi: 'hi-IN',
    el: 'el-GR',
    nl: 'nl-NL',
    sw: 'sw-KE',
    yo: 'yo-NG'
  }
  const money = (amount: number, currency: string) =>
    new Intl.NumberFormat(localeForLanguage[language], {
      style: 'currency',
      currency,
      maximumFractionDigits: 2
    }).format(amount)

  useEffect(() => {
    localStorage.setItem('tinydepot-language', JSON.stringify(language))
    document.documentElement.lang = language
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr'
  }, [language])

  // Admin employee management
  const [employees, setEmployees] = useState<ApiUser[]>([])
  const [employeeFirstName, setEmployeeFirstName] = useState('')
  const [employeeLastName, setEmployeeLastName] = useState('')
  const [employeePassword, setEmployeePassword] = useState('')
  const [employeeLoading, setEmployeeLoading] = useState(false)

  // Personal account settings (role is deliberately excluded).
  const [profileForm, setProfileForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: ''
  })
  const [profileSaving, setProfileSaving] = useState(false)

  useEffect(() => {
    if (!currentUser) return

    setProfileForm({
      firstName: currentUser.firstName,
      lastName: currentUser.lastName,
      email: currentUser.email,
      password: '',
      confirmPassword: ''
    })
  }, [currentUser])

  // Application state
  const [page, setPage] = useState<Page>('Dashboard')
  const [items, setItems] = useState<Item[]>(() =>
    readStore('items', initialItems)
  )
  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    readStore('transactions', [])
  )
  const [transactionSearch, setTransactionSearch] = useState('')
  const [transactionTypeFilter, setTransactionTypeFilter] = useState('All')
  const [transactionSort, setTransactionSort] = useState('newest')
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [warehouses, setWarehouses] = useState<ApiWarehouse[]>([])
  const [inventoryRecords, setInventoryRecords] = useState<ApiInventory[]>([])
  const [inventoryLoading, setInventoryLoading] = useState(false)
  const [selectedInventoryWarehouseId, setSelectedInventoryWarehouseId] = useState<string | null>(null)
  const [warehouseForm, setWarehouseForm] = useState({
    name: '', address: '', phone: ''
  })
  const [editingWarehouse, setEditingWarehouse] = useState<string | null>(null)
  const [showWarehouseForm, setShowWarehouseForm] = useState(false)
  const [categories, setCategories] = useState<Category[]>([])
  const [subCategories, setSubCategories] = useState<SubCategory[]>([])
  const [dark, setDark] = useState(() => readStore('dark', false))
  const [search, setSearch] = useState('')
  const [toast, setToast] = useState('')
  const [showNotifications, setShowNotifications] = useState(false)
  const [notificationStatus, setNotificationStatus] = useState<
    Record<string, { read: string[]; dismissed: string[] }>
  >(() => readStore('notification-status', {}))
  const [showItemForm, setShowItemForm] = useState(false)
  const [editing, setEditing] = useState<string | number | null>(null)
  const [selectedItem, setSelectedItem] = useState('')
  const [scannerOpen, setScannerOpen] = useState(false)
  const [selectedWarehouse, setSelectedWarehouse] = useState('')
  const [selectedDestinationWarehouse, setSelectedDestinationWarehouse] = useState('')
  const [selectedMovementType, setSelectedMovementType] = useState('Stock In')
  const [movementQuantity, setMovementQuantity] = useState('1')
  const [movementDetail, setMovementDetail] = useState('')
  const [selectedStockOutReason, setSelectedStockOutReason] = useState<StockOutReason | ''>('')
  const [categoryForm, setCategoryForm] = useState({ name: '', description: '' })
  const [showSubForm, setShowSubForm] = useState(false)
  const [subForm, setSubForm] = useState({
    categoryId: '', name: '', description: ''
  })
  const [supplierForm, setSupplierForm] = useState({
    name: '', contact: '', email: '', address: ''
  })
  const [currency, setCurrency] = useState(() =>
    readStore('currency', 'TRY')
  )
  const [rates, setRates] = useState<Record<string, number>>(() => ({
    ...defaultRates,
    ...readStore<Record<string, number>>('rates', {})
  }))
  const [ratesAt, setRatesAt] = useState<number>(() =>
    readStore('rates-at', 0)
  )
  const [storeName, setStoreName] = useState(() =>
    readStore('store-name', 'TinyDepot Store')
  )
  const [itemForm, setItemForm] = useState({
    name: '', sku: '', category: 'Electronics', subCategory: '',
    quantity: '0', minimum: '5', cost: '0', supplierId: ''
  })

  const role: Role = currentUser?.role ?? 'Staff'
  const can = permissions[role]
  const canManageWarehouses = role === 'Admin' || role === 'Warehouse Manager'
  const employeeEmailPreview = makeEmployeeEmail(
    employeeFirstName,
    employeeLastName,
    employees
  )

  // Rates are units of currency per USD.
  // Product prices are always stored in TRY.
  const factor = (rates[currency] ?? 1) / (rates[BASE_CURRENCY] ?? 42)

  const refreshRates = async (silent = false) => {
    try {
      const response = await fetch('https://open.er-api.com/v6/latest/USD')
      if (!response.ok) throw new Error('Exchange rate request failed')

      const data = await response.json()
      if (data?.result !== 'success' || !data.rates) {
        throw new Error('Invalid exchange rate response')
      }

      const updated: Record<string, number> = { ...defaultRates }

      for (const entry of currencies) {
        const rate = data.rates[entry.code]
        if (typeof rate === 'number' && rate > 0) {
          updated[entry.code] = rate
        }
      }

      setRates(updated)
      setRatesAt(Date.now())

      if (!silent) notify('Exchange rates updated successfully.')
    } catch {
      if (!silent) notify('Could not update exchange rates. Using saved rates.')
    }
  }

  // Role-based dashboard
  const showMoney = role === 'Admin'
  const dashboardText: Record<Role, { title: string; note: string }> = {
    Admin: { title: 'Dashboard Overview', note: 'Here is what is happening with your inventory today.' },
    'Warehouse Manager': { title: 'Warehouse Overview', note: 'Monitor stock levels and recent movements.' },
    Staff: { title: 'Daily Tasks', note: 'Check low stock and record stock movements.' }
  }
  const allowedPages = pageAccess[role]
  const visibleNavigation = navigation.filter(entry =>
    allowedPages.includes(entry.name)
  )
  const canUpgrade = allowedPages.includes('Upgrade')

  // Persist application data
  useEffect(() => {
    localStorage.setItem('tinydepot-items', JSON.stringify(items))
  }, [items])

  useEffect(() => {
    localStorage.setItem(
      'tinydepot-notification-status',
      JSON.stringify(notificationStatus)
    )
  }, [notificationStatus])

  useEffect(() => {
    localStorage.setItem('tinydepot-transactions', JSON.stringify(transactions))
  }, [transactions])



  useEffect(() => {
    localStorage.setItem('tinydepot-dark', JSON.stringify(dark))
    document.documentElement.classList.toggle('dark', Boolean(currentUser) && dark)
  }, [dark, currentUser])

  useEffect(() => {
    localStorage.setItem('tinydepot-currency', JSON.stringify(currency))
  }, [currency])

  useEffect(() => {
    localStorage.setItem('tinydepot-rates', JSON.stringify(rates))
    localStorage.setItem('tinydepot-rates-at', JSON.stringify(ratesAt))
  }, [rates, ratesAt])

  useEffect(() => {
    if (Date.now() - ratesAt > 24 * 60 * 60 * 1000) {
      void refreshRates(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    localStorage.setItem('tinydepot-store-name', JSON.stringify(storeName))
  }, [storeName])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3000)
    return () => window.clearTimeout(timer)
  }, [toast])

  // Restore the login session when the page opens
  useEffect(() => {
    api.me()
      .then(user => setCurrentUser(toAccount(user)))
      .catch(() => setCurrentUser(null))
      .finally(() => setAuthLoading(false))
  }, [])

  const apiMessage = (error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback

  // Load categories, subcategories and products from the backend.
  const loadCatalog = async () => {
    try {
      const [categoryList, subCategoryList] = await Promise.all([
        api.getCategories(),
        api.getSubCategories()
      ])

      const normalizedCategories = categoryList.map(entry => ({
        id: entry.id,
        name: entry.name,
        description: entry.description ?? ''
      }))

      setCategories(normalizedCategories)

      setSubCategories(subCategoryList.map(entry => {
        const matchingCategory = normalizedCategories.find(
          category =>
            category.name.trim().toLowerCase() ===
            String(entry.categoryName ?? '').trim().toLowerCase()
        )

        return {
          id: entry.id,
          categoryId: entry.categoryId || matchingCategory?.id || '',
          name: entry.name,
          description: entry.description ?? ''
        }
      }))
      // Load products from the connected backend.
      if (!API_USE_MOCK) {
        const existingItems = new Map(
          items.map(item => [String(item.id), item])
        )

        const productGroups = await Promise.all(
          subCategoryList.map(subcategory =>
            api.getProducts(subcategory.id)
          )
        )

        const products = productGroups.flat()
        const uniqueProducts = Array.from(
          new Map(products.map(product => [product.id, product])).values()
        )

        const backendItems: Item[] = uniqueProducts.map(product => {
          const subcategory = subCategoryList.find(
            entry => entry.id === product.subCategoryId
          )
          const category = categoryList.find(
            entry => entry.id === subcategory?.categoryId
          )
          const local = existingItems.get(product.id)

          return {
            id: product.id,
            name: product.name,
            sku: product.barcode,
            category: category?.name ?? subcategory?.categoryName ?? 'Uncategorised',
            subCategory: subcategory?.name ?? '',
            subCategoryId: product.subCategoryId,
            supplierId: product.supplierId ?? null,
            supplierName: product.supplier?.name ?? '',
            quantity: local?.quantity ?? 0,
            minimum: local?.minimum ?? 5,
            price: product.price ?? local?.price ?? 0,
            cost: product.purchasePrice ?? local?.cost ?? 0
          }
        })

        setItems(backendItems)
      }
    } catch (error) {
      notify(apiMessage(error, 'Could not load catalogue.'))
    }
  }

  const loadWarehouses = async () => {
    try {
      const warehouseList = await api.getWarehouses()
      setWarehouses(warehouseList)
    } catch (error) {
      notify(apiMessage(error, 'Could not load warehouses.'))
    }
  }

  const loadInventory = async (): Promise<boolean> => {
    setInventoryLoading(true)

    try {
      const records = await api.getInventories()
      setInventoryRecords(records)

      setItems(previous => previous.map(item => {
        const matching = records.filter(record => {
          if (record.product?.id) {
            return String(record.product.id) === String(item.id)
          }

          return record.product?.name?.trim().toLowerCase() ===
            item.name.trim().toLowerCase()
        })

        return {
          ...item,
          quantity: matching.reduce(
            (total, record) => total + record.quantity,
            0
          )
        }
      }))

      return true
    } catch (error) {
      notify(apiMessage(error, 'Could not load inventory records.'))
      return false
    } finally {
      setInventoryLoading(false)
    }
  }

  const loadSuppliers = async () => {
    try {
      const supplierList = await api.getSuppliers()

      setSuppliers(supplierList.map(supplier => ({
        id: supplier.id,
        name: supplier.name,
        contact: supplier.phone ?? '',
        email: supplier.email ?? '',
        address: supplier.address ?? ''
      })))
    } catch (error) {
      notify(apiMessage(error, 'Could not load suppliers.'))
    }
  }
  // Load transaction history according to the signed-in user's permissions.
  const loadTransactions = async (): Promise<boolean> => {
    if (API_USE_MOCK) return true

    try {
      let transactionList

      if (currentUser?.role === 'Admin') {
        transactionList = await api.getInventoryTransactions()
      } else {
        const inventories = await api.getInventories()
        const transactionGroups = await Promise.all(
          inventories.map(inventory =>
            api.getInventoryTransactions(inventory.id)
          )
        )

        // A transfer can appear in both its source and destination histories.
        // Deduplicate by transaction ID before displaying the history.
        transactionList = [
          ...new Map(
            transactionGroups.flat().map(transaction => [
              transaction.id,
              transaction
            ])
          ).values()
        ]
      }

      const backendTransactions: Transaction[] = transactionList.map(transaction => {
        const rawType = transaction.transactionType.toUpperCase()

        const type =
          rawType === 'IN' || rawType === 'STOCK_IN' ? 'Stock In' :
          rawType === 'OUT' || rawType === 'STOCK_OUT' ? 'Stock Out' :
          rawType === 'TRANSFER' ? 'Transfer' :
          transaction.transactionType || 'Unknown'

        return {
          id: transaction.id,
          itemId: transaction.inventory?.product?.id
            ?? transaction.inventory?.id
            ?? '',
          itemName: transaction.inventory?.product?.name ?? 'Unknown item',
          type,
          quantity: transaction.quantity,
          stockOutReason: transaction.stockOutReason ?? null,
          unitSellingPrice: transaction.unitSellingPrice ?? null,
          unitPurchasePrice: transaction.unitPurchasePrice ?? null,
          date: transaction.createdAt
            ? new Date(transaction.createdAt).toLocaleString()
            : 'Not available',
          detail: type === 'Transfer'
            ? `From: ${transaction.inventory?.warehouse?.name ?? 'Unknown'} ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ To: ${transaction.destinationInventory?.warehouse?.name ?? 'Unknown'}`
            : transaction.inventory?.warehouse?.name
              ? `Warehouse: ${transaction.inventory.warehouse.name}`
              : 'Backend transaction'
        }
      })

      setTransactions(backendTransactions)
      return true
    } catch (error) {
      notify(apiMessage(error, 'Could not load transaction history.'))
      return false
    }
  }
  useEffect(() => {
    if (currentUser) {
      const loadApplicationData = async () => {
        await loadCatalog()
        await loadWarehouses()
        await loadInventory()

        if (currentUser.role === 'Admin' || currentUser.role === 'Warehouse Manager') {
          await loadSuppliers()
        } else {
          setSuppliers([])
        }

        await loadTransactions()
      }

      void loadApplicationData()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.email])

  const handleDemoLogin = async () => {
    if (!import.meta.env.DEV) return
    setAuthError('')
    setAuthSuccess('')
    enableDemoMode()

    try {
      await api.login('demo@tinydepot.local', 'Demo123!')
      const user = await api.me()
      setCurrentUser(toAccount(user))
      setPage('Dashboard')
      setAuthEmail('')
      setAuthPassword('')
      setAuthSuccess('')
    } catch (error) {
      console.error('[TinyDepot] Presentation demo error:', error)
      disableDemoMode()
      setAuthError('Could not start the presentation demo. Please refresh and try again.')
    }
  }
  // Authentication handlers
  const handleSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    setAuthError('')
    setAuthSuccess('')

    const email = authEmail.trim()
    const password = authPassword

    if (!email || !password) {
      setAuthError('Please enter your email address and password.')
      return
    }

    console.info('[TinyDepot] Sign-in form submitted.')

    try {
      console.info('[TinyDepot] Sending login request...')

      // Ensure normal sign-in always uses the real backend.
      disableDemoMode()
      await api.login(email, password)

      console.info('[TinyDepot] Login request successful.')

      const user = await api.me()

      console.info('[TinyDepot] User information retrieved.')

      setCurrentUser(toAccount(user))
      setPage('Dashboard')
      setAuthEmail('')
      setAuthPassword('')
      setAuthError('')
    } catch (error) {
      console.error('[TinyDepot] Sign-in error:', error)



      setAuthError(apiMessage(error, 'Sign-in failed. Please try again.'))
    }
  }

  const handleUpdateMyAccount = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const firstName = profileForm.firstName.trim()
    const lastName = profileForm.lastName.trim()
    const email = profileForm.email.trim()

    if (!firstName || !lastName || !email) {
      setToast('First name, last name and email are required.')
      return
    }

    if (profileForm.password && profileForm.password.length < 8) {
      setToast('The new password must contain at least 8 characters.')
      return
    }

    if (profileForm.password !== profileForm.confirmPassword) {
      setToast('The new password and confirmation do not match.')
      return
    }

    setProfileSaving(true)

    try {
      const updatedUser = await api.updateMyAccount({
        firstName,
        lastName,
        email,
        ...(profileForm.password ? { password: profileForm.password } : {})
      })

      setCurrentUser(toAccount(updatedUser))
      setProfileForm(previous => ({
        ...previous,
        password: '',
        confirmPassword: ''
      }))
      setToast('Your account information was updated successfully.')
    } catch (error) {
      setToast(apiMessage(error, 'Could not update your account information.'))
    } finally {
      setProfileSaving(false)
    }
  }

  const handleSignOut = async () => {
    try {
      await api.logout()
    } catch {
      // Sign out locally even if the request fails.
    }

    disableDemoMode()

    setCurrentUser(null)
    setCategories([])
    setSubCategories([])
    setPage('Dashboard')
    setSearch('')
    setShowNotifications(false)
    setToast('You have signed out successfully.')
  }

  const handleCreateEmployee = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (currentUser?.role !== 'Admin') {
      setToast('Only an Admin can create employee accounts.')
      return
    }

    if (
      !isDemoMode() &&
      import.meta.env.VITE_ENABLE_EMPLOYEE_CREATION !== 'true'
    ) {
      setToast('Employee creation is disabled until the backend integration is approved for use.')
      return
    }

    const firstName = employeeFirstName.trim()
    const lastName = employeeLastName.trim()
    const password = employeePassword

    if (!firstName || !lastName) {
      setToast('Enter the employee first and last name.')
      return
    }

    if (password.length < 8) {
      setToast('The temporary password must contain at least 8 characters.')
      return
    }

    setEmployeeLoading(true)

    try {
      const existing = await api.getUsers()
      const email = makeEmployeeEmail(firstName, lastName, existing)

      if (!email) {
        throw new Error('Could not generate an email address. Check the employee name.')
      }

      const created = await api.createUser({
        firstName,
        lastName,
        email,
        password,
        role: 'Staff'
      })

      setEmployees([...existing, created])
      setEmployeeFirstName('')
      setEmployeeLastName('')
      setEmployeePassword('')
      setToast(`Employee created successfully: ${created.email}`)
    } catch (error) {
      console.error('[TinyDepot] Employee creation failed:', error)
      setToast(error instanceof Error ? error.message : 'Could not create employee account.')
    } finally {
      setEmployeeLoading(false)
    }
  }

  useEffect(() => {
    if (page !== 'User Management' || currentUser?.role !== 'Admin') return

    let active = true

    api.getUsers()
      .then(users => {
        if (active) setEmployees(users)
      })
      .catch(error => {
        console.error('[TinyDepot] Could not load employees:', error)
        if (active) {
          setToast(error instanceof Error ? error.message : 'Could not load employee accounts.')
        }
      })

    return () => {
      active = false
    }
  }, [page, currentUser?.role])
  // Inventory calculations
  const lowItems = items.filter(item => item.quantity <= item.minimum)

  // Keep notification history separate for each signed-in account.
  const notificationKey = currentUser?.email.toLowerCase() ?? ''
  const emptyNotificationStatus = { read: [], dismissed: [] }
  const currentNotificationStatus = notificationKey
    ? notificationStatus[notificationKey] ?? emptyNotificationStatus
    : emptyNotificationStatus

  const visibleNotifications = lowItems.filter(item =>
    !currentNotificationStatus.dismissed.includes(String(item.id))
  )

  const unreadNotificationCount = visibleNotifications.filter(item =>
    !currentNotificationStatus.read.includes(String(item.id))
  ).length

  // Remove old notification states when products are no longer low on stock.
  useEffect(() => {
    if (!notificationKey) return

    const activeIds = new Set(lowItems.map(item => String(item.id)))

    setNotificationStatus(previous => {
      const current = previous[notificationKey]
      if (!current) return previous

      const read = current.read.filter(id => activeIds.has(id))
      const dismissed = current.dismissed.filter(id => activeIds.has(id))

      if (
        read.length === current.read.length &&
        dismissed.length === current.dismissed.length
      ) {
        return previous
      }

      return {
        ...previous,
        [notificationKey]: { read, dismissed }
      }
    })
  }, [notificationKey, items])

  const markAllNotificationsRead = () => {
    if (!notificationKey) return

    setNotificationStatus(previous => {
      const current = previous[notificationKey] ?? emptyNotificationStatus

      return {
        ...previous,
        [notificationKey]: {
          ...current,
          read: [
            ...new Set([
              ...current.read,
              ...visibleNotifications.map(item => String(item.id))
            ])
          ]
        }
      }
    })
  }

  const clearAllNotifications = () => {
    if (!notificationKey) return

    setNotificationStatus(previous => {
      const current = previous[notificationKey] ?? emptyNotificationStatus

      return {
        ...previous,
        [notificationKey]: {
          ...current,
          dismissed: [
            ...new Set([
              ...current.dismissed,
              ...lowItems.map(item => String(item.id))
            ])
          ]
        }
      }
    })
  }
  const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0)
  const inventoryValue = items.reduce(
    (sum, item) => sum + item.quantity * item.cost, 0
  )
  const saleTransactions = transactions.filter(transaction =>
    transaction.type === 'Stock Out' &&
    transaction.stockOutReason === 'SALE' &&
    typeof transaction.unitSellingPrice === 'number' &&
    Number.isFinite(transaction.unitSellingPrice) &&
    typeof transaction.unitPurchasePrice === 'number' &&
    Number.isFinite(transaction.unitPurchasePrice)
  )
  const salesValue = saleTransactions.reduce(
    (sum, transaction) =>
      sum + transaction.quantity * transaction.unitSellingPrice!,
    0
  )
  const stockCost = saleTransactions.reduce(
    (sum, transaction) =>
      sum + transaction.quantity * transaction.unitPurchasePrice!,
    0
  )
  const profit = salesValue - stockCost

  const filteredItems = useMemo(() => {
    const query = search.toLowerCase()
    return items.filter(item =>
      item.name.toLowerCase().includes(query) ||
      item.sku.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query) ||
      (item.subCategory ?? '').toLowerCase().includes(query)
    )
  }, [items, search])

  const notify = (message: string) => setToast(message)

  const defaultItemForm = () => ({
    name: '', sku: '', category: categories[0]?.name || '', subCategory: '',
    quantity: '0', minimum: '5', cost: '0', supplierId: ''
  })

  const resetItemForm = () => {
    setItemForm(defaultItemForm())
    setEditing(null)
    setShowItemForm(false)
  }

  const nextAvailableBarcode = () => {
    const used = new Set(items.map(item => item.sku.trim().toUpperCase()))
    let number = 1

    while (used.has(`TD-${String(number).padStart(3, '0')}`)) {
      number += 1
    }

    return `TD-${String(number).padStart(3, '0')}`
  }

  const lookupBarcode = (value: string) => {
    const normalized = value.trim().toUpperCase()
    const match = items.find(
      item => item.sku.trim().toUpperCase() === normalized
    )

    if (!match) {
      notify(`No product found for barcode: ${value}`)
      return
    }

    setSelectedItem(String(match.id))
    setScannerOpen(false)
    notify(`Selected ${match.name}. Confirm the movement before saving.`)
  }

  const openAddItem = () => {
    if (!can.manageItems) {
      notify('Your role cannot add items.')
      return
    }
    setEditing(null)
    setItemForm({ ...defaultItemForm(), sku: nextAvailableBarcode() })
    setShowItemForm(true)
  }

  const openEditItem = (item: Item) => {
    setEditing(item.id)
    setItemForm({
      name: item.name,
      sku: item.sku,
      category: item.category,
      subCategory: item.subCategory ?? '',
      quantity: String(item.quantity),
      minimum: String(item.minimum),
      cost: String(roundCurrency(item.cost * factor)),
      supplierId: item.supplierId ?? ''
    })
    setShowItemForm(true)
  }

  const saveItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!itemForm.name.trim() || !itemForm.sku.trim()) {
      notify('Please enter an item name and SKU.')
      return
    }

    const duplicateBarcode = items.some(item =>
      item.sku.trim().toUpperCase() === itemForm.sku.trim().toUpperCase() &&
      String(item.id) !== String(editing)
    )

    if (duplicateBarcode) {
      notify('This barcode is already assigned to another product.')
      return
    }
    if (!can.manageItems) {
      notify('Your role cannot create or edit items.')
      return
    }

    const original = editing !== null
      ? items.find(item => String(item.id) === String(editing))
      : undefined

    const selectedCategory = categories.find(
      entry => entry.name === itemForm.category
    )

    const selectedSubcategory = subCategories.find(
      entry =>
        entry.name === itemForm.subCategory &&
        entry.categoryId === selectedCategory?.id
    )

    if (!API_USE_MOCK && !selectedSubcategory) {
      notify('Select a valid subcategory before saving this product.')
      return
    }

    if (
      !API_USE_MOCK &&
      original &&
      original.subCategoryId !== selectedSubcategory?.id
    ) {
      notify('The current API does not support moving a product to another subcategory.')
      return
    }

    const toBaseCurrency = (value: string, originalValue?: number) => {
      if (
        originalValue !== undefined &&
        Number(value) === roundCurrency(originalValue * factor)
      ) {
        return originalValue
      }
      return Number(value) / factor
    }

    const savedItem: Item = {
      id: editing ?? Date.now(),
      name: itemForm.name.trim(),
      sku: itemForm.sku.trim(),
      category: itemForm.category,
      subCategory: itemForm.subCategory,
      subCategoryId: selectedSubcategory?.id ?? original?.subCategoryId,
      supplierId: itemForm.supplierId || null,
      supplierName: suppliers.find(supplier => supplier.id === itemForm.supplierId)?.name ?? '',
      quantity: Math.max(0, Number(itemForm.quantity)),
      minimum: Math.max(0, Number(itemForm.minimum)),
      price: original?.price ?? 0,
      cost: Math.max(0, toBaseCurrency(itemForm.cost, original?.cost))
    }

    if (!API_USE_MOCK) {
      try {
        if (editing !== null) {
          const product = await api.updateProduct(String(editing), {
            name: savedItem.name,
            barcode: savedItem.sku,
            purchasePrice: savedItem.cost,
            supplierId: savedItem.supplierId
          })
          savedItem.id = product.id
        } else {
          const product = await api.addProduct(selectedSubcategory!.id, {
            name: savedItem.name,
            barcode: savedItem.sku,
            purchasePrice: savedItem.cost,
            supplierId: savedItem.supplierId
          })
          savedItem.id = product.id
          savedItem.subCategoryId = product.subCategoryId
        }
      } catch (error) {
        notify(apiMessage(error, 'Could not save product to the backend.'))
        return
      }
    }

    if (editing !== null) {
      setItems(previous =>
        previous.map(item =>
          String(item.id) === String(editing) ? savedItem : item
        )
      )
      notify('Item updated successfully.')
    } else {
      setItems(previous => [...previous, savedItem])
      notify('New item added successfully.')
    }

    resetItemForm()
  }

  const deleteItem = async (id: string | number) => {
    if (!can.deleteItems || (!API_USE_MOCK && role !== 'Admin')) {
      notify('Only an Admin can delete products.')
      return
    }

    if (!window.confirm('Are you sure you want to delete this item?')) return

    if (!API_USE_MOCK) {
      try {
        await api.deleteProduct(String(id))
      } catch (error) {
        notify(apiMessage(error, 'Could not delete product from the backend.'))
        return
      }
    }

    setItems(previous =>
      previous.filter(item => String(item.id) !== String(id))
    )
    notify('Item deleted.')
  }

  const recordMovement = async (
    event: FormEvent<HTMLFormElement>,
    type: string
  ) => {
    event.preventDefault()

    const item = items.find(entry => String(entry.id) === selectedItem)
    const warehouse = warehouses.find(
      entry => String(entry.id) === selectedWarehouse
    )
    const destinationWarehouse = warehouses.find(
      entry => String(entry.id) === selectedDestinationWarehouse
    )
    const quantity = Number(movementQuantity)

    if (!item) {
      notify('Please select an item.')
      return
    }

    if (!warehouse) {
      notify('Please select a source warehouse.')
      return
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
      notify('Enter a valid quantity.')
      return
    }

    if (type === 'Stock Out' && !selectedStockOutReason) {
      notify('Please select a reason for this stock out.')
      return
    }

    if (type === 'Transfer') {
      if (!destinationWarehouse) {
        notify('Please select a destination warehouse.')
        return
      }

      if (String(destinationWarehouse.id) === String(warehouse.id)) {
        notify('Source and destination warehouses must be different.')
        return
      }
    }

    try {
      let inventory = inventoryRecords.find(record => {
        const sameProduct = record.product?.id
          ? String(record.product.id) === String(item.id)
          : record.product?.name?.trim().toLowerCase() ===
            item.name.trim().toLowerCase()

        const sameWarehouse = record.warehouse?.id
          ? String(record.warehouse.id) === String(warehouse.id)
          : record.warehouse?.name?.trim().toLowerCase() ===
            warehouse.name.trim().toLowerCase()

        return sameProduct && sameWarehouse
      })

      if (
        (type === 'Stock Out' || type === 'Transfer') &&
        (!inventory || inventory.quantity < quantity)
      ) {
        notify('There is not enough stock in the source warehouse.')
        return
      }

      if (!inventory && type === 'Stock In') {
        inventory = await api.createInventory(
          String(item.id),
          String(warehouse.id),
          {
            quantity: 0,
            threshold: item.minimum || 5
          }
        )
      }

      if (!inventory) {
        notify('Inventory record could not be found in the source warehouse.')
        return
      }

      const transactionType =
        type === 'Stock In' ? 'STOCK_IN' :
        type === 'Stock Out' ? 'STOCK_OUT' :
        'TRANSFER'

      await api.createInventoryTransaction(inventory.id, {
        transactionType,
        quantity,
        ...(type === 'Stock Out'
          ? { stockOutReason: selectedStockOutReason as StockOutReason }
          : {}),
        ...(type === 'Transfer'
          ? { destinationWarehouseId: String(destinationWarehouse!.id) }
          : {})
      })

      const inventoryRefreshed = await loadInventory()
      const historyRefreshed = await loadTransactions()

      setSelectedItem('')
      setMovementQuantity('1')
      setMovementDetail('')
      setSelectedDestinationWarehouse('')
      setSelectedStockOutReason('')

      if (inventoryRefreshed && historyRefreshed) {
        notify(`${type} recorded successfully.`)
      } else {
        notify(`${type} was recorded, but some data could not be refreshed. Please reload the page.`)
      }
    } catch (error) {
      notify(apiMessage(error, `Could not record ${type.toLowerCase()}.`))
    }
  }

  // Categories (backend API)
  const addCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!can.manageCategories) {
      notify('Only an Admin can add categories.')
      return
    }

    const name = categoryForm.name.trim()
    const description = categoryForm.description.trim()

    if (!name) {
      notify('Category name is required.')
      return
    }
    if (categories.some(category => category.name.toLowerCase() === name.toLowerCase())) {
      notify('This category already exists.')
      return
    }

    try {
      await api.addCategory(name, description || undefined)
      setCategoryForm({ name: '', description: '' })
      await loadCatalog()
      notify('Category added.')
    } catch (error) {
      notify(apiMessage(error, 'Could not add the category.'))
    }
  }

  const deleteCategory = async (category: Category) => {
    if (!can.manageCategories) {
      notify('Only an Admin can delete categories.')
      return
    }
    if (items.some(item => item.category === category.name)) {
      notify('This category is being used by an item.')
      return
    }
    try {
      await api.deleteCategory(category.id)
      await loadCatalog()
      notify('Category deleted.')
    } catch (error) {
      notify(apiMessage(error, 'Could not delete the category.'))
    }
  }

  // SubCategories (backend API)
  const openSubForm = (categoryId?: string) => {
    if (!can.manageCategories) {
      notify('Only an Admin can add subcategories.')
      return
    }
    if (categories.length === 0) {
      notify('Create a category first.')
      return
    }
    setSubForm({
      categoryId: categoryId ?? categories[0].id,
      name: '',
      description: ''
    })
    setShowSubForm(true)
  }

  const addSubCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const categoryId = subForm.categoryId
    const name = subForm.name.trim()
    const description = subForm.description.trim()

    if (!categoryId) {
      notify('Please choose a category.')
      return
    }
    if (!name) {
      notify('Subcategory name is required.')
      return
    }
    if (subCategories.some(entry =>
      entry.categoryId === categoryId &&
      entry.name.toLowerCase() === name.toLowerCase()
    )) {
      notify('This subcategory already exists in this category.')
      return
    }

    try {
      await api.addSubCategory(categoryId, name, description || undefined)
      setShowSubForm(false)
      await loadCatalog()
      notify('Subcategory added.')
    } catch (error) {
      notify(apiMessage(error, 'Could not add the subcategory.'))
    }
  }

  const deleteSubCategory = async (sub: SubCategory) => {
    if (!can.manageCategories) {
      notify('Only an Admin can delete subcategories.')
      return
    }
    const parent = categories.find(category => category.id === sub.categoryId)
    if (items.some(item => item.category === parent?.name && item.subCategory === sub.name)) {
      notify('This subcategory is being used by an item.')
      return
    }
    try {
      await api.deleteSubCategory(sub.id)
      await loadCatalog()
      notify('Subcategory deleted.')
    } catch (error) {
      notify(apiMessage(error, 'Could not delete the subcategory.'))
    }
  }

  // Warehouses
  const resetWarehouseForm = () => {
    setWarehouseForm({ name: '', address: '', phone: '' })
    setEditingWarehouse(null)
    setShowWarehouseForm(false)
  }

  const openWarehouseEdit = (warehouse: ApiWarehouse) => {
    setWarehouseForm({
      name: warehouse.name,
      address: warehouse.address,
      phone: warehouse.phone ?? ''
    })
    setEditingWarehouse(warehouse.id)
    setShowWarehouseForm(true)
  }

  const saveWarehouse = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const body = {
      name: warehouseForm.name.trim(),
      address: warehouseForm.address.trim(),
      phone: warehouseForm.phone.trim()
    }

    if (!body.name || !body.address) {
      notify('Please enter the warehouse name and address.')
      return
    }

    try {
      if (editingWarehouse) {
        const updated = await api.updateWarehouse(editingWarehouse, body)

        setWarehouses(previous =>
          previous.map(warehouse =>
            warehouse.id === editingWarehouse ? updated : warehouse
          )
        )

        notify('Warehouse updated successfully.')
      } else {
        const created = await api.addWarehouse(body)
        setWarehouses(previous => [...previous, created])
        notify('Warehouse added successfully.')
      }

      resetWarehouseForm()
    } catch (error) {
      notify(apiMessage(error, 'Could not save the warehouse.'))
    }
  }

  const deleteWarehouse = async (warehouse: ApiWarehouse) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${warehouse.name}"?`
    )

    if (!confirmed) return

    try {
      await api.deleteWarehouse(warehouse.id)
      setWarehouses(previous =>
        previous.filter(entry => entry.id !== warehouse.id)
      )
      notify('Warehouse deleted successfully.')
    } catch (error) {
      notify(apiMessage(error, 'Could not delete the warehouse.'))
    }
  }

  // Suppliers
  const addSupplier = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!supplierForm.name.trim()) {
      notify('Please enter the supplier name.')
      return
    }

    if (role !== 'Admin') {
      notify('Only an Admin can manage suppliers.')
      return
    }

    try {
      const created = await api.createSupplier({
        name: supplierForm.name.trim(),
        phone: supplierForm.contact.trim() || null,
        email: supplierForm.email.trim().toLowerCase() || null,
        address: supplierForm.address.trim() || null
      })

      setSuppliers(previous => [...previous, {
        id: created.id,
        name: created.name,
        contact: created.phone ?? '',
        email: created.email ?? '',
        address: created.address ?? ''
      }])

      setSupplierForm({ name: '', contact: '', email: '', address: '' })
      notify('Supplier added successfully.')
    } catch (error) {
      notify(apiMessage(error, 'Could not create supplier.'))
    }
  }

  const deleteSupplier = async (id: string) => {
    if (role !== 'Admin') {
      notify('Only an Admin can manage suppliers.')
      return
    }

    try {
      await api.deleteSupplier(id)
      setSuppliers(previous => previous.filter(supplier => supplier.id !== id))
      notify('Supplier deleted.')
    } catch (error) {
      notify(apiMessage(error, 'Could not delete supplier.'))
    }
  }

  const downloadCSV = (rows: (string | number)[][], filename: string) => {
    const csv = rows.map(row =>
      row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')
    ).join('\n')

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    URL.revokeObjectURL(url)
  }

  const exportCSV = () => {
    downloadCSV([
      ['Name', 'SKU', 'Category', 'Subcategory', 'Quantity', 'Threshold', 'Purchase Price (' + currency + ')'],
      ...items.map(item => [
        item.name, item.sku, item.category, item.subCategory ?? '',
        item.quantity, item.minimum,
        roundCurrency(item.cost * factor)
      ])
    ], 'tinydepot-inventory.csv')
    notify('Inventory CSV exported.')
  }

  const exportTransactions = (rows: Transaction[] = transactions) => {
    downloadCSV([
      ['Date', 'Item', 'Type', 'Quantity', 'Details'],
      ...rows.map(transaction => [
        transaction.date, transaction.itemName,
        transaction.type, transaction.quantity, transaction.detail
      ])
    ], 'tinydepot-transactions.csv')
    notify('Transactions exported.')
  }

  const card =
    'rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.045)] transition-all duration-300 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-lg dark:border-slate-700/80 dark:bg-[#222630] dark:shadow-[0_8px_28px_rgba(0,0,0,0.22)] dark:hover:border-violet-400/40 dark:hover:shadow-[0_0_24px_rgba(139,92,246,0.12)]'

  const heading =
    'text-lg font-bold text-slate-900 dark:text-white'

  const muted = 'text-sm text-slate-500 dark:text-slate-400'

  // NOTE: the helpers below are called as plain functions (e.g. {ItemTable()})
  // instead of <ItemTable />. Components declared inside App are re-created on
  // every render, which would unmount inputs and make them lose focus while typing.

  function Stat({
    title, value, icon: Icon, color, note
  }: {
    title: string
    value: string
    icon: typeof Package
    color: string
    note: string
  }) {
    return (
      <div className={card}>
        <div className="flex items-center justify-between">
          <p className={muted}>{t(title)}</p>
          <div className={`rounded-xl p-2 shadow-sm transition-transform duration-300 hover:scale-105 dark:shadow-[0_0_18px_rgba(139,92,246,0.12)] ${color}`}>
            <Icon size={19} />
          </div>
        </div>
        <p className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">
          {value}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {t(note)}
        </p>
      </div>
    )
  }

  function ItemTable() {
    return (
      <div className={`${card} overflow-hidden p-0`}>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div>
            <h3 className={heading}>Inventory Items</h3>
            <p className={muted}>Manage your products and stock levels.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={exportCSV} className={buttonSecondary}>
              <Download size={16} /> Export
            </button>
            {can.manageItems && (
              <button onClick={openAddItem} className={buttonPrimary}>
                <Plus size={16} /> Add Item
              </button>
            )}
          </div>
        </div>

        <div className="border-b border-slate-100 p-4 dark:border-slate-800">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-3 text-slate-400" size={17} />
            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search name, SKU, category or subcategory..."
              className={`${inputClass} pl-10`}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Item</th>
                <th className="px-5 py-3">SKU</th>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">Subcategory</th>
                <th className="px-5 py-3">Quantity</th>
                <th className="px-5 py-3">Purchase Price</th>
                <th className="px-5 py-3">Status</th>
                {(can.manageItems || can.deleteItems) && <th className="px-5 py-3">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredItems.map(item => (
                <tr key={item.id} className="text-slate-700 dark:text-slate-300">
                  <td className="px-5 py-4 font-semibold text-slate-900 dark:text-white">
                    {item.name}
                  </td>
                  <td className="px-5 py-4">{item.sku}</td>
                  <td className="px-5 py-4">{item.category}</td>
                  <td className="px-5 py-4">{item.subCategory || '-'}</td>
                  <td className="px-5 py-4 font-semibold">{item.quantity}</td>
                  <td className="px-5 py-4">{money((item.cost) * factor, currency)}</td>
                  <td className="px-5 py-4">
                    {item.quantity === 0 ? (
                      <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">Out of stock</span>
                    ) : item.quantity <= item.minimum ? (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700">Low stock</span>
                    ) : (
                      <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-700">In stock</span>
                    )}
                  </td>
                  {(can.manageItems || can.deleteItems) && (
                    <td className="px-5 py-4">
                      <div className="flex gap-2">
                        {can.manageItems && (
                          <button onClick={() => openEditItem(item)} className="rounded-lg p-2 text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800" title="Edit item">
                            <Pencil size={16} />
                          </button>
                        )}
                        {can.deleteItems && (
                          <button onClick={() => deleteItem(item.id)} className="rounded-lg p-2 text-red-500 hover:bg-red-50 dark:hover:bg-slate-800" title="Delete item">
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-slate-500">
                    No items found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  function MovementForm({ type }: { type: string }) {
    return (
      <div className={`${card} max-w-2xl`}>
        <h3 className={heading}>Record {type}</h3>
        <p className={`${muted} mb-5`}>Enter the details of this inventory movement.</p>
        <form onSubmit={event => recordMovement(event, type)} className="space-y-4">
          {type !== 'Transfer' && (
            <div className="space-y-3">
              <button
                type="button"
                className={buttonSecondary}
                onClick={() => setScannerOpen(true)}
              >
                <Package size={16} /> Scan Barcode
              </button>

              {scannerOpen && (
                <Suspense fallback={<p className={muted}>Loading barcode scanner...</p>}>
                  <BarcodeScanner
                    onDetected={lookupBarcode}
                    onClose={() => setScannerOpen(false)}
                    language={language}
                  />
                </Suspense>
              )}
            </div>
          )}
          <div>
            <label className={labelClass}>Select Item</label>
            <select
              className={inputClass}
              value={selectedItem}
              onChange={event => setSelectedItem(event.target.value)}
              required
            >
              <option value="">Choose an item</option>
              {items.map(item => (
                <option key={item.id} value={item.id}>
                  {item.name} | Available: {item.quantity}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Select Warehouse</label>
            <select
              className={inputClass}
              value={selectedWarehouse}
              onChange={event => setSelectedWarehouse(event.target.value)}
              required
            >
              <option value="">Choose a warehouse</option>
              {warehouses.map(warehouse => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </select>
            {warehouses.length === 0 && (
              <p className="mt-1 text-sm text-amber-600">
                Add a warehouse before recording stock movements.
              </p>
            )}
          </div>
          {type === 'Stock Out' && (
            <div>
              <label className={labelClass}>Reason for Stock Out</label>
              <select
                className={inputClass}
                value={selectedStockOutReason}
                onChange={event =>
                  setSelectedStockOutReason(event.target.value as StockOutReason | '')
                }
                required
              >
                <option value="">Choose a reason</option>
                <option value="SALE">Sale</option>
                <option value="DAMAGED">Damaged</option>
                <option value="LOST">Lost</option>
                <option value="INTERNAL_USE">Internal Use</option>
              </select>
              <p className={`${muted} mt-1`}>
                Only Sale transactions are included in sales and profit calculations.
              </p>
            </div>
          )}
          {type === 'Transfer' && (
            <div>
              <label className={labelClass}>Destination Warehouse</label>
              <select
                className={inputClass}
                value={selectedDestinationWarehouse}
                onChange={event => setSelectedDestinationWarehouse(event.target.value)}
                required
              >
                <option value="">Choose destination warehouse</option>
                {warehouses
                  .filter(warehouse => String(warehouse.id) !== String(selectedWarehouse))
                  .map(warehouse => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.name}
                    </option>
                  ))}
              </select>
            </div>
          )}
          <div>
            <label className={labelClass}>Quantity</label>
            <input
              type="number"
              min="1"
              className={inputClass}
              value={movementQuantity}
              onChange={event => setMovementQuantity(event.target.value)}
              required
            />
          </div>
          <div>
            <label className={labelClass}>Notes / Reference</label>
            <input
              className={inputClass}
              value={movementDetail}
              onChange={event => setMovementDetail(event.target.value)}
              placeholder="Optional details"
            />
          </div>
          <button className={buttonPrimary} type="submit">
            <Check size={16} /> Save {type}
          </button>
        </form>
      </div>
    )
  }

  function TransactionsTable() {
    const filteredTransactions = transactions
      .filter(transaction => {
        const query = transactionSearch.trim().toLowerCase()
        const matchesSearch = !query ||
          transaction.itemName.toLowerCase().includes(query) ||
          transaction.type.toLowerCase().includes(query) ||
          transaction.detail.toLowerCase().includes(query) ||
          stockOutReasonLabel(transaction).toLowerCase().includes(query)

        const matchesType =
          transactionTypeFilter === 'All' ||
          transaction.type === transactionTypeFilter

        return matchesSearch && matchesType
      })
      .sort((a, b) => {
        const dateA = new Date(a.date).getTime()
        const dateB = new Date(b.date).getTime()

        const safeA = Number.isNaN(dateA) ? 0 : dateA
        const safeB = Number.isNaN(dateB) ? 0 : dateB

        return transactionSort === 'newest'
          ? safeB - safeA
          : safeA - safeB
      })

    return (
      <div className={`${card} overflow-hidden p-0`}>
        <div className="flex items-center justify-between border-b border-slate-100 p-5 dark:border-slate-800">
          <div>
            <h3 className={heading}>{t('Recent Transactions')}</h3>
            <p className={muted}>{t('Your latest inventory movements.')}</p>
          </div>
          <button onClick={() => exportTransactions(filteredTransactions)} className={buttonSecondary}>
            <Download size={16} /> {t('Export')}
          </button>
        </div>
        <div className="grid gap-3 border-b border-slate-100 p-5 dark:border-slate-800 sm:grid-cols-3">
          <input
            type="search"
            className={inputClass}
            placeholder={t('Search product, type or details...')}
            value={transactionSearch}
            onChange={event => setTransactionSearch(event.target.value)}
          />
          <select
            className={inputClass}
            value={transactionTypeFilter}
            onChange={event => setTransactionTypeFilter(event.target.value)}
          >
            <option value="All">{t('All transaction types')}</option>
            <option value="Stock In">{t('Stock In')}</option>
            <option value="Stock Out">{t('Stock Out')}</option>
            <option value="Transfer">{t('Transfer')}</option>
          </select>
          <select
            className={inputClass}
            value={transactionSort}
            onChange={event => setTransactionSort(event.target.value)}
          >
            <option value="newest">{t('Newest first')}</option>
            <option value="oldest">{t('Oldest first')}</option>
          </select>
        </div>
        <div className="px-5 py-3 text-xs text-slate-500 dark:text-slate-400">
          {t('Showing {filtered} of {total} transactions').replace('{filtered}', String(filteredTransactions.length)).replace('{total}', String(transactions.length))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">{t('Date')}</th>
                <th className="px-5 py-3">{t('Item')}</th>
                <th className="px-5 py-3">{t('Type')}</th>
                <th className="px-5 py-3">{t('Reason')}</th>
                <th className="px-5 py-3">{t('Quantity')}</th>
                <th className="px-5 py-3">{t('Details')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredTransactions.map(transaction => (
                <tr key={transaction.id} className="text-slate-700 dark:text-slate-300">
                  <td className="px-5 py-4">{transaction.date}</td>
                  <td className="px-5 py-4 font-medium">{transaction.itemName}</td>
                  <td className="px-5 py-4">{transaction.type}</td>
                  <td className="px-5 py-4">{stockOutReasonLabel(transaction)}</td>
                  <td className="px-5 py-4">{transaction.quantity}</td>
                  <td className="px-5 py-4">{transaction.detail}</td>
                </tr>
              ))}
              {filteredTransactions.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    {transactions.length === 0
                      ? t('No transactions recorded yet.')
                      : t('No transactions match your search or filters.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  function renderPage() {
    // Safety net: never render a page the current role cannot open.
    const activePage: Page = allowedPages.includes(page) ? page : 'Dashboard'

    switch (activePage) {
      case 'Dashboard':
        return (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{t(dashboardText[role].title)}</h2>
              <p className={muted}>{t(dashboardText[role].note)}</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {role !== 'Staff' && Stat({ title: 'Total Items', value: String(items.length), icon: Package, color: 'bg-blue-100 text-blue-700', note: 'Different products in inventory' })}
              {Stat({ title: 'Total Stock Units', value: String(totalUnits), icon: Boxes, color: 'bg-indigo-100 text-indigo-700', note: 'Units currently available' })}
              {Stat({ title: 'Low Stock Items', value: String(lowItems.length), icon: AlertTriangle, color: 'bg-amber-100 text-amber-700', note: 'Items requiring attention' })}
              {showMoney && Stat({ title: 'Inventory Value', value: money((inventoryValue) * factor, currency), icon: CircleDollarSign, color: 'bg-green-100 text-green-700', note: 'Based on item purchase costs' })}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              {showMoney && (
              <div className={card}>
                <h3 className={heading}>{t('Profit / Loss Overview')}</h3>
                <p className={`${muted} mt-1`}>{t('Includes Sale transactions with saved price snapshots. Older records and non-sale stock-outs are excluded.')}</p>
                <p className={`mt-5 text-3xl font-bold ${profit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {money((profit) * factor, currency)}
                </p>
                <p className={muted}>{t('Estimated profit or loss')}</p>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800">
                    <p className={muted}>{t('Sales value')}</p>
                    <p className="mt-1 font-bold text-slate-900 dark:text-white">{money((salesValue) * factor, currency)}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800">
                    <p className={muted}>{t('Cost of goods')}</p>
                    <p className="mt-1 font-bold text-slate-900 dark:text-white">{money((stockCost) * factor, currency)}</p>
                  </div>
                </div>
              </div>
              )}

              <div className={card}>
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h3 className={heading}>{t('Low Stock Alerts')}</h3>
                    <p className={muted}>{t('Items at or below their threshold.')}</p>
                  </div>
                  <AlertTriangle className="text-amber-500" />
                </div>
                {lowItems.length === 0 ? (
                  <p className={muted}>{t('No low stock items. Everything looks good!')}</p>
                ) : (
                  <div className="space-y-3">
                    {lowItems.slice(0, 5).map(item => (
                      <div key={item.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 dark:bg-slate-800">
                        <div>
                          <p className="text-sm font-semibold text-slate-800 dark:text-white">{item.name}</p>
                          <p className="text-xs text-slate-500">{t('Threshold')}: {item.minimum}</p>
                        </div>
                        <span className="font-bold text-amber-600">{item.quantity} {t('left')}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className={card}>
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h3 className={heading}>{t('Stock Health')}</h3>
                    <p className={muted}>{t('Overview of your product stock levels.')}</p>
                  </div>
                  <Boxes className="text-blue-600" />
                </div>

                <div className="mb-2 flex items-center justify-between">
                  <span className={muted}>{t('Adequately stocked')}</span>
                  <span className="font-bold text-blue-600">
                    {items.length === 0 ? 0 : Math.round(((items.length - lowItems.length) / items.length) * 100)}%
                  </span>
                </div>

                <div className="h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all"
                    style={{
                      width: `${items.length === 0 ? 0 : ((items.length - lowItems.length) / items.length) * 100}%`
                    }}
                  />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-blue-50 p-3 dark:bg-slate-800">
                    <p className={muted}>{t('Healthy Items')}</p>
                    <p className="mt-1 text-xl font-bold text-blue-600">
                      {items.length - lowItems.length}
                    </p>
                  </div>
                  <div className="rounded-lg bg-amber-50 p-3 dark:bg-slate-800">
                    <p className={muted}>{t('Need Restocking')}</p>
                    <p className="mt-1 text-xl font-bold text-amber-600">
                      {lowItems.length}
                    </p>
                  </div>
                </div>
              </div>
              <div className={card}>
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <h3 className={heading}>{t('Products by Category')}</h3>
                    <p className={muted}>{t('Distribution of products in your inventory.')}</p>
                  </div>
                  <BarChart3 className="text-violet-500" />
                </div>

                {items.length === 0 ? (
                  <p className={muted}>{t('No inventory products available yet.')}</p>
                ) : (
                  <div className="space-y-4">
                    {Object.entries(
                      items.reduce<Record<string, number>>((totals, item) => {
                        const categoryName = item.category?.trim() || t('Uncategorised')
                        totals[categoryName] = (totals[categoryName] || 0) + 1
                        return totals
                      }, {})
                    )
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 5)
                      .map(([categoryName, count]) => (
                        <div key={categoryName}>
                          <div className="mb-2 flex items-center justify-between gap-3">
                            <span className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">
                              {categoryName}
                            </span>
                            <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                              {count} {t(count === 1 ? 'product' : 'products')}
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-500"
                              style={{
                                width: `${(count / items.length) * 100}%`
                              }}
                            />
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              {allowedPages.includes('Transaction Type') && (
                <button onClick={() => setPage('Transaction Type')} className={buttonPrimary}>
                  <ArrowLeftRight size={16} /> {t('Transaction Type')}
                </button>
              )}
              {can.manageItems && (
                <button onClick={openAddItem} className={buttonSecondary}><Plus size={16} /> {t('Add New Item')}</button>
              )}
              {allowedPages.includes('Transaction History') && (
                <button onClick={() => setPage('Transaction History')} className={buttonSecondary}>
                  <Activity size={16} /> {t('View Transaction History')}
                </button>
              )}
            </div>

            {TransactionsTable()}
          </div>
        )

      case 'Transaction History':
        return (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className={heading}>Transaction History</h2>
                <p className={muted}>
                  Review and track all recorded inventory movements.
                </p>
              </div>

              <button
                onClick={() => { void loadTransactions() }}
                className={buttonSecondary}
              >
                <Activity size={16} />
                Refresh History
              </button>
            </div>

            {TransactionsTable()}
          </div>
        )
      case 'Items':
        return ItemTable()

      case 'Transaction Type':
        return (
          <div className="space-y-5">
            <div>
              <h2 className={heading}>Transaction Type</h2>
              <p className={muted}>
                Record incoming stock, outgoing stock, or transfers between warehouses.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedMovementType('Stock In')}
                className={selectedMovementType === 'Stock In' ? buttonPrimary : buttonSecondary}
              >
                <ArrowDownToLine size={16} /> Stock In
              </button>
              <button
                type="button"
                onClick={() => setSelectedMovementType('Stock Out')}
                className={selectedMovementType === 'Stock Out' ? buttonPrimary : buttonSecondary}
              >
                <ArrowUpFromLine size={16} /> Stock Out
              </button>
              {role !== 'Staff' && (
                <button
                  type="button"
                  onClick={() => setSelectedMovementType('Transfer')}
                  className={selectedMovementType === 'Transfer' ? buttonPrimary : buttonSecondary}
                >
                  <ArrowLeftRight size={16} /> Transfer
                </button>
              )}
            </div>

            {MovementForm({ type: selectedMovementType })}
            {TransactionsTable()}
          </div>
        )

      case 'Categories':
        return (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className={heading}>Categories</h2>
                <p className={muted}>Create and organise the main categories for your inventory.</p>
              </div>
            </div>

            {can.manageCategories ? (
              <div className={`${card} max-w-xl`}>
                <form onSubmit={addCategory} className="space-y-3">
                  <div>
                    <label className={labelClass}>
                      Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      className={inputClass}
                      placeholder="Enter category name"
                      value={categoryForm.name}
                      onChange={event => setCategoryForm({ ...categoryForm, name: event.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className={labelClass}>
                      Description <span className="text-xs font-normal text-slate-400">(optional)</span>
                    </label>
                    <textarea
                      rows={2}
                      className={inputClass}
                      placeholder="Short description of this category"
                      value={categoryForm.description}
                      onChange={event => setCategoryForm({ ...categoryForm, description: event.target.value })}
                    />
                  </div>
                  <button type="submit" className={buttonPrimary}>
                    <Plus size={16} /> Add Category
                  </button>
                </form>
              </div>
            ) : (
              <p className={muted}>Your role ({t(role)}) can view categories but not change them.</p>
            )}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map(category => (
                <div key={category.id} className={card}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white">{category.name}</p>
                      <p className={muted}>
                        {items.filter(item => item.category === category.name).length} items
                      </p>
                      {category.description && (
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{category.description}</p>
                      )}
                    </div>
                    {can.manageCategories && (
                      <button
                        onClick={() => deleteCategory(category)}
                        className="rounded-lg p-2 text-red-500 hover:bg-red-50 dark:hover:bg-slate-800"
                        title="Delete category"
                      >
                        <Trash2 size={17} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {categories.length === 0 && <p className={muted}>No categories yet.</p>}
            </div>
          </div>
        )

      case 'Subcategories':
        return (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className={heading}>Subcategories</h2>
                <p className={muted}>Manage subcategories and the main categories they belong to.</p>
              </div>
              {can.manageCategories && (
                <button onClick={() => openSubForm()} className={buttonPrimary}>
                  <Plus size={16} /> Add Subcategory
                </button>
              )}
            </div>

            {!can.manageCategories && (
              <p className={muted}>Your role ({t(role)}) can view subcategories but not change them.</p>
            )}

            <div className={card}>
              {subCategories.length === 0 ? (
                <p className={muted}>No subcategories yet. Create a category first, then add a subcategory.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700">
                        <th className="px-3 py-3 font-semibold">Subcategory</th>
                        <th className="px-3 py-3 font-semibold">Parent Category</th>
                        <th className="px-3 py-3 font-semibold">Items</th>
                        {can.manageCategories && <th className="px-3 py-3 text-right font-semibold">Actions</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {subCategories.map(sub => {
                        const parent = categories.find(category => category.id === sub.categoryId)
                        const itemCount = items.filter(item =>
                          item.category === parent?.name && item.subCategory === sub.name
                        ).length

                        return (
                          <tr key={sub.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                            <td className="px-3 py-4">
                              <p className="font-medium text-slate-900 dark:text-white">{sub.name}</p>
                              {sub.description && (
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{sub.description}</p>
                              )}
                            </td>
                            <td className="px-3 py-4 text-slate-600 dark:text-slate-300">
                              {parent?.name || 'Unassigned'}
                            </td>
                            <td className="px-3 py-4 text-slate-600 dark:text-slate-300">
                              {itemCount}
                            </td>
                            {can.manageCategories && (
                              <td className="px-3 py-4 text-right">
                                <button
                                  onClick={() => deleteSubCategory(sub)}
                                  className="rounded-lg p-2 text-red-500 hover:bg-red-50 dark:hover:bg-slate-800"
                                  title="Delete subcategory"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </td>
                            )}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )
      case 'Inventory': {
        const totalInventoryUnits = inventoryRecords.reduce(
          (total, record) => total + record.quantity,
          0
        )

        const lowInventoryRecords = inventoryRecords.filter(
          record => record.quantity <= record.threshold
        )


        const selectedInventoryWarehouse = warehouses.find(
          warehouse => String(warehouse.id) === selectedInventoryWarehouseId
        )

        const displayedInventoryRecords = selectedInventoryWarehouseId
          ? inventoryRecords.filter(
              record => String(record.warehouse?.id ?? '') === selectedInventoryWarehouseId
            )
          : inventoryRecords

        return (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className={heading}>Inventory Overview</h2>
                <p className={muted}>
                  View stock quantities across your warehouses.
                </p>
              </div>

              <button
                onClick={() => { void loadInventory(); void loadWarehouses() }}
                disabled={inventoryLoading}
                className={buttonSecondary}
              >
                <Activity size={16} />
                {inventoryLoading ? 'Refreshing...' : 'Refresh'}
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <div className={card}>
                <div className="flex items-center justify-between">
                  <p className={muted}>Total Stock Units</p>
                  <Boxes className="text-blue-600" size={20} />
                </div>
                <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                  {totalInventoryUnits.toLocaleString()}
                </p>
                <p className={muted}>Units across all warehouses</p>
              </div>

              <div className={card}>
                <div className="flex items-center justify-between">
                  <p className={muted}>Inventory Records</p>
                  <Package className="text-indigo-600" size={20} />
                </div>
                <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                  {inventoryRecords.length}
                </p>
                <p className={muted}>Product and warehouse entries</p>
              </div>

              <div className={card}>
                <div className="flex items-center justify-between">
                  <p className={muted}>Low Stock Records</p>
                  <AlertTriangle className="text-amber-500" size={20} />
                </div>
                <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                  {lowInventoryRecords.length}
                </p>
                <p className={muted}>At or below their stock threshold</p>
              </div>
            </div>

            <div className={card}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className={heading}>Inventory Locations</h3>
                  <p className={muted}>Select a location to view its inventory records.</p>
                </div>
                {canManageWarehouses && (
                  <button
                    type="button"
                    onClick={() => {
                      resetWarehouseForm()
                      setShowWarehouseForm(true)
                    }}
                    className={buttonPrimary}
                  >
                    <Plus size={16} />
                    Create Inventory Location
                  </button>
                )}
              </div>

              {warehouses.length === 0 ? (
                <p className={muted}>No inventory locations have been created yet.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {warehouses.map(warehouse => {
                    const locationRecords = inventoryRecords.filter(
                      record => String(record.warehouse?.id ?? '') === String(warehouse.id)
                    )
                    const locationUnits = locationRecords.reduce(
                      (total, record) => total + record.quantity,
                      0
                    )
                    const isSelected =
                      selectedInventoryWarehouseId === String(warehouse.id)

                    return (
                      <button
                        key={warehouse.id}
                        type="button"
                        onClick={() =>
                          setSelectedInventoryWarehouseId(
                            isSelected ? null : String(warehouse.id)
                          )
                        }
                        className={`rounded-xl border p-4 text-left transition ${
                          isSelected
                            ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-200 dark:bg-blue-950/40 dark:ring-blue-900'
                            : 'border-slate-200 bg-white hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="rounded-lg bg-blue-100 p-2 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                              <Warehouse size={20} />
                            </div>
                            <div className="min-w-0">
                              <p className="break-words font-semibold text-slate-900 dark:text-white">
                                {warehouse.name}
                              </p>
                              <p className={muted}>
                                {locationRecords.length} inventory records
                              </p>
                            </div>
                          </div>
                          {isSelected && <Check size={18} className="shrink-0 text-blue-600" />}
                        </div>
                        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                          {locationUnits.toLocaleString()} stock units
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {warehouse.address || 'No address provided'}
                        </p>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div className={card}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className={heading}>
                    {selectedInventoryWarehouse
                      ? `Inventory Details — ${selectedInventoryWarehouse.name}`
                      : 'Stock by Warehouse'}
                  </h3>
                  <p className={muted}>
                    Inventory quantities and stock thresholds from the backend.
                  </p>
                </div>
                {selectedInventoryWarehouseId && (
                  <button
                    type="button"
                    onClick={() => setSelectedInventoryWarehouseId(null)}
                    className={buttonSecondary}
                  >
                    Show All Locations
                  </button>
                )}
              </div>

              {inventoryLoading && displayedInventoryRecords.length === 0 ? (
                <p className={muted}>Loading inventory records...</p>
              ) : displayedInventoryRecords.length === 0 ? (
                <div className="rounded-lg bg-slate-50 p-6 text-center dark:bg-slate-800">
                  <Package className="mx-auto mb-2 text-slate-400" size={28} />
                  <p className="font-medium text-slate-700 dark:text-slate-200">
                    {selectedInventoryWarehouse ? 'No products have been stocked at this location yet.' : 'No inventory records found'}
                  </p>
                  <p className={muted}>
                    Records will appear here when available from the backend.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[650px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-700">
                        <th className="px-3 py-3 font-semibold">Product</th>
                        <th className="px-3 py-3 font-semibold">Warehouse</th>
                        <th className="px-3 py-3 font-semibold">Quantity</th>
                        <th className="px-3 py-3 font-semibold">Threshold</th>
                        <th className="px-3 py-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedInventoryRecords.map(record => {
                        const isLow = record.quantity <= record.threshold

                        return (
                          <tr
                            key={record.id}
                            className="border-b border-slate-100 last:border-0 dark:border-slate-800"
                          >
                            <td className="px-3 py-4 font-medium text-slate-800 dark:text-white">
                              {record.product?.name ?? 'Unknown product'}
                            </td>
                            <td className="px-3 py-4 text-slate-600 dark:text-slate-300">
                              {record.warehouse?.name ?? 'Unassigned'}
                            </td>
                            <td className="px-3 py-4 font-semibold text-slate-800 dark:text-white">
                              {record.quantity}
                            </td>
                            <td className="px-3 py-4 text-slate-600 dark:text-slate-300">
                              {record.threshold}
                            </td>
                            <td className="px-3 py-4">
                              <span className={
                                isLow
                                  ? 'rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                                  : 'rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-700 dark:bg-green-950 dark:text-green-300'
                              }>
                                {isLow ? 'Low Stock' : 'In Stock'}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            {canManageWarehouses && showWarehouseForm && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                <div className={`${card} w-full max-w-2xl max-h-[90vh] overflow-y-auto`}>
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className={heading}>Create Inventory Location</h3>
                    <button
                      type="button"
                      onClick={resetWarehouseForm}
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <form onSubmit={saveWarehouse} className="space-y-4">
                    <div>
                      <label className={labelClass}>Location Name</label>
                      <input
                        className={inputClass}
                        placeholder="e.g. Main Warehouse"
                        value={warehouseForm.name}
                        onChange={event =>
                          setWarehouseForm({
                            ...warehouseForm,
                            name: event.target.value
                          })
                        }
                        required
                      />
                    </div>

                    <div>
                      <label className={labelClass}>Address</label>
                      <textarea
                        className={inputClass}
                        rows={3}
                        placeholder="Enter the location address"
                        value={warehouseForm.address}
                        onChange={event =>
                          setWarehouseForm({
                            ...warehouseForm,
                            address: event.target.value
                          })
                        }
                        required
                      />
                    </div>

                    <div>
                      <label className={labelClass}>
                        Phone Number <span className="font-normal text-slate-400">(optional)</span>
                      </label>
                      <input
                        className={inputClass}
                        type="tel"
                        placeholder="Enter contact number"
                        value={warehouseForm.phone}
                        onChange={event =>
                          setWarehouseForm({
                            ...warehouseForm,
                            phone: event.target.value
                          })
                        }
                      />
                    </div>

                    <div className="flex justify-end gap-3">
                      <button
                        type="button"
                        onClick={resetWarehouseForm}
                        className={buttonSecondary}
                      >
                        Cancel
                      </button>
                      <button type="submit" className={buttonPrimary}>
                        <Check size={16} />
                        Create Location
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )
      }
      case 'Warehouses':
        return (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className={heading}>Warehouse Management</h2>
                <p className={muted}>
                  Manage the locations where your inventory is stored.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={loadWarehouses}
                  className={buttonSecondary}
                >
                  <Activity size={16} /> Refresh
                </button>

                {canManageWarehouses && (
                  <button
                    onClick={() => {
                      resetWarehouseForm()
                      setShowWarehouseForm(true)
                    }}
                    className={buttonPrimary}
                  >
                    <Plus size={16} /> Add Warehouse
                  </button>
                )}
              </div>
            </div>

            {canManageWarehouses && showWarehouseForm && (
              <div className={`${card} max-w-2xl`}>
                <div className="mb-4 flex items-center justify-between">
                  <h3 className={heading}>
                    {editingWarehouse ? 'Edit Warehouse' : 'Add Warehouse'}
                  </h3>
                  <button
                    type="button"
                    onClick={resetWarehouseForm}
                    className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={saveWarehouse} className="space-y-4">
                  <div>
                    <label className={labelClass}>Warehouse Name</label>
                    <input
                      className={inputClass}
                      placeholder="e.g. Main Warehouse"
                      value={warehouseForm.name}
                      onChange={event =>
                        setWarehouseForm({
                          ...warehouseForm,
                          name: event.target.value
                        })
                      }
                      required
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Address</label>
                    <textarea
                      className={inputClass}
                      rows={3}
                      placeholder="Enter the warehouse address"
                      value={warehouseForm.address}
                      onChange={event =>
                        setWarehouseForm({
                          ...warehouseForm,
                          address: event.target.value
                        })
                      }
                      required
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Phone Number <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <input
                      className={inputClass}
                      type="tel"
                      placeholder="Enter contact number"
                      value={warehouseForm.phone}
                      onChange={event =>
                        setWarehouseForm({
                          ...warehouseForm,
                          phone: event.target.value
                        })
                      }
                    />
                  </div>

                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={resetWarehouseForm}
                      className={buttonSecondary}
                    >
                      Cancel
                    </button>
                    <button type="submit" className={buttonPrimary}>
                      <Check size={16} />
                      {editingWarehouse ? 'Save Changes' : 'Add Warehouse'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {warehouses.map(warehouse => (
                <div key={warehouse.id} className={card}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="rounded-xl bg-blue-100 p-3 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                        <Warehouse size={22} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="break-words font-semibold text-slate-900 dark:text-white">
                          {warehouse.name}
                        </h3>
                        <p className={`${muted} mt-1 break-words`}>
                          {warehouse.address || 'No address provided'}
                        </p>
                        <p className={`${muted} mt-2`}>
                          {warehouse.phone || 'No phone number added'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {canManageWarehouses && (
                    <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <button
                        onClick={() => openWarehouseEdit(warehouse)}
                        className={buttonSecondary}
                      >
                        <Pencil size={15} /> Edit
                      </button>
                      <button
                        onClick={() => deleteWarehouse(warehouse)}
                        className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950"
                      >
                        <Trash2 size={15} /> Delete
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {warehouses.length === 0 && (
                <div className={`${card} md:col-span-2 xl:col-span-3`}>
                  <div className="py-8 text-center">
                    <Warehouse size={30} className="mx-auto mb-3 text-slate-400" />
                    <p className="font-medium text-slate-700 dark:text-slate-200">
                      No warehouses found.
                    </p>
                    <p className={`${muted} mt-1`}>
                      {canManageWarehouses
                        ? 'Add your first warehouse to get started.'
                        : 'There are currently no warehouses to display.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )

      case 'Suppliers':
        return (
          <div className="space-y-5">
            <div>
              <h2 className={heading}>Suppliers</h2>
              <p className={muted}>Keep track of your supplier information.</p>
            </div>
            {can.manageSuppliers && (
              <div className={`${card} max-w-2xl`}>
                <h3 className={`${heading} mb-4`}>Add Supplier</h3>
                <form onSubmit={addSupplier} className="grid gap-3 sm:grid-cols-2">
                  <input className={inputClass} placeholder="Supplier name" value={supplierForm.name} onChange={event => setSupplierForm({ ...supplierForm, name: event.target.value })} required />
                  <input className={inputClass} placeholder="Phone / Contact (optional)" value={supplierForm.contact} onChange={event => setSupplierForm({ ...supplierForm, contact: event.target.value })} />
                  <input className={inputClass} type="email" placeholder="Email address (optional)" value={supplierForm.email} onChange={event => setSupplierForm({ ...supplierForm, email: event.target.value })} />
                  <input className={inputClass} placeholder="Physical address (optional)" value={supplierForm.address} onChange={event => setSupplierForm({ ...supplierForm, address: event.target.value })} />
                  <button type="submit" className={buttonPrimary}><Plus size={16} /> Add Supplier</button>
                </form>
              </div>
            )}
            <div className="grid gap-3 md:grid-cols-2">
              {suppliers.map(supplier => (
                <div key={supplier.id} className={`${card} flex items-start justify-between`}>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{supplier.name}</p>
                    <p className={muted}>{supplier.contact || 'No contact added'}</p>
                    <p className={muted}>{supplier.email || 'No email added'}</p>
                    <p className={muted}>{supplier.address || 'No address added'}</p>
                  </div>
                  {can.manageSuppliers && (
                    <button onClick={() => deleteSupplier(supplier.id)} className="rounded-lg p-2 text-red-500 hover:bg-red-50 dark:hover:bg-slate-800"><Trash2 size={17} /></button>
                  )}
                </div>
              ))}
              {suppliers.length === 0 && <p className={muted}>No suppliers added yet.</p>}
            </div>
          </div>
        )

      case 'Reports':
        return (
          <div className="space-y-5">
            <div>
              <h2 className={heading}>Inventory Reports</h2>
              <p className={muted}>Review your inventory performance and activity.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {Stat({ title: 'Total Items', value: String(items.length), icon: Package, color: 'bg-blue-100 text-blue-700', note: 'Registered products' })}
              {Stat({ title: 'Stock Units', value: String(totalUnits), icon: Boxes, color: 'bg-indigo-100 text-indigo-700', note: 'Available units' })}
              {Stat({ title: 'Transactions', value: String(transactions.length), icon: Activity, color: 'bg-purple-100 text-purple-700', note: 'Recorded movements' })}
              {Stat({ title: 'Low Stock', value: String(lowItems.length), icon: AlertTriangle, color: 'bg-amber-100 text-amber-700', note: 'Items needing restock' })}
            </div>
            <div className={card}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className={heading}>Inventory Valuation</h3>
                  <p className={muted}>Estimated value using purchase costs.</p>
                </div>
                <p className="text-2xl font-bold text-blue-600">{money((inventoryValue) * factor, currency)}</p>
              </div>
            </div>
            <div className={card}>
              <div className="mb-4">
                <h3 className={heading}>Stock Movement Summary</h3>
                <p className={muted}>Overview of recorded inventory movements.</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                {[
                  { label: 'Stock In', type: 'Stock In', color: 'text-green-600', bg: 'bg-green-50 dark:bg-green-950/30' },
                  { label: 'Stock Out', type: 'Stock Out', color: 'text-blue-600', bg: 'bg-blue-50 dark:bg-blue-950/30' },
                  { label: 'Transfers', type: 'Transfer', color: 'text-purple-600', bg: 'bg-purple-50 dark:bg-purple-950/30' }
                ].map(movement => {
                  const records = transactions.filter(transaction => transaction.type === movement.type)
                  const units = records.reduce((sum, transaction) => sum + transaction.quantity, 0)

                  return (
                    <div key={movement.type} className={`rounded-lg p-4 ${movement.bg}`}>
                      <p className={`text-sm font-medium ${movement.color}`}>{movement.label}</p>
                      <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                        {records.length}
                      </p>
                      <p className={muted}>{units} units moved</p>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className={card}>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className={heading}>Low Stock Report</h3>
                  <p className={muted}>Products that have reached or fallen below their threshold.</p>
                </div>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                  {lowItems.length} items
                </span>
              </div>

              {lowItems.length === 0 ? (
                <p className={muted}>No low-stock products to report.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[450px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-3">Product</th>
                        <th className="px-4 py-3">Current Stock</th>
                        <th className="px-4 py-3">Threshold</th>
                        <th className="px-4 py-3">Units Needed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {lowItems.map(item => (
                        <tr key={item.id} className="text-slate-700 dark:text-slate-300">
                          <td className="px-4 py-3 font-medium">{item.name}</td>
                          <td className="px-4 py-3">{item.quantity}</td>
                          <td className="px-4 py-3">{item.minimum}</td>
                          <td className="px-4 py-3 font-semibold text-amber-600">
                            {Math.max(0, item.minimum - item.quantity)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className={card}>
              <div className="mb-4 flex items-center justify-between">
                <h3 className={heading}>Item Stock Summary</h3>
                <button onClick={exportCSV} className={buttonSecondary}><Download size={16} /> Export CSV</button>
              </div>
              <div className="space-y-4">
                {items.map(item => (
                  <div key={item.id}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="font-medium text-slate-700 dark:text-slate-300">{item.name}</span>
                      <span className={muted}>{item.quantity} units</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div className={`h-full rounded-full ${item.quantity <= item.minimum ? 'bg-amber-500' : 'bg-blue-600'}`} style={{ width: `${Math.min(100, item.quantity / Math.max(1, ...items.map(entry => entry.quantity)) * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {TransactionsTable()}
          </div>
        )

      case 'User Management':
        return (
          <div className="max-w-5xl space-y-5">
            <div>
              <h2 className={heading}>User Management</h2>
              <p className={muted}>Create employee login accounts and manage your TinyDepot team.</p>
            </div>

            {!isDemoMode() &&
              import.meta.env.VITE_ENABLE_EMPLOYEE_CREATION !== 'true' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
                Production employee creation is currently disabled for safety. It can be enabled after the backend integration has been tested and approved.
              </div>
            )}

            <div className={card}>
              <h3 className={`${heading} mb-1`}>Create Employee Account</h3>
              <p className={`${muted} mb-5`}>Every new employee account is created with the Staff role. An Admin can review role permissions separately.</p>

              <form onSubmit={handleCreateEmployee} className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="employee-first-name">First Name</label>
                  <input
                    id="employee-first-name"
                    className={inputClass}
                    value={employeeFirstName}
                    onChange={event => setEmployeeFirstName(event.target.value)}
                    placeholder="e.g. James"
                    autoComplete="off"
                    required
                  />
                </div>

                <div>
                  <label className={labelClass} htmlFor="employee-last-name">Last Name</label>
                  <input
                    id="employee-last-name"
                    className={inputClass}
                    value={employeeLastName}
                    onChange={event => setEmployeeLastName(event.target.value)}
                    placeholder="e.g. Williams"
                    autoComplete="off"
                    required
                  />
                </div>

                <div>
                  <label className={labelClass} htmlFor="employee-email-preview">Generated Company Email</label>
                  <input
                    id="employee-email-preview"
                    className={inputClass}
                    value={employeeEmailPreview}
                    placeholder="firstname.lastname@tinydepot.com"
                    readOnly
                  />
                  <p className={`${muted} mt-1 text-xs`}>A number is added automatically if the address already exists.</p>
                </div>

                <div className="md:col-span-2">
                  <label className={labelClass} htmlFor="employee-password">Temporary Password</label>
                  <input
                    id="employee-password"
                    type="password"
                    className={inputClass}
                    value={employeePassword}
                    onChange={event => setEmployeePassword(event.target.value)}
                    placeholder="At least 8 characters"
                    minLength={8}
                    autoComplete="new-password"
                    required
                  />
                  <p className={`${muted} mt-1 text-xs`}>Share this password securely with the employee. Passwords are not displayed in the employee list.</p>
                </div>

                <div className="md:col-span-2">
                  <button
                    type="submit"
                    className={buttonPrimary}
                    disabled={
                      employeeLoading ||
                      (!isDemoMode() &&
                        import.meta.env.VITE_ENABLE_EMPLOYEE_CREATION !== 'true')
                    }
                  >
                    <Plus size={17} />
                    {employeeLoading ? 'Creating Account...' : 'Create Employee Account'}
                  </button>
                </div>
              </form>
            </div>

            <div className={card}>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className={heading}>Employee Accounts</h3>
                  <p className={muted}>Company login details for your team.</p>
                </div>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                  {employees.filter(employee =>
                    employee.email.toLowerCase() !== currentUser?.email.toLowerCase()
                  ).length} employees
                </span>
              </div>

              {employees.filter(employee =>
                employee.email.toLowerCase() !== currentUser?.email.toLowerCase()
              ).length === 0 ? (
                <p className={`${muted} py-6 text-center`}>No employee accounts have been created yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
                        <th className="px-3 py-3 font-semibold">Employee</th>
                        <th className="px-3 py-3 font-semibold">Company Email</th>
                        <th className="px-3 py-3 font-semibold">Role</th>
                      </tr>
                    </thead>
                    <tbody>
                      {employees
                        .filter(employee =>
                          employee.email.toLowerCase() !== currentUser?.email.toLowerCase()
                        )
                        .map(employee => (
                          <tr key={employee.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                            <td className="px-3 py-3 font-medium text-slate-800 dark:text-slate-200">
                              {(employee.firstName + ' ' + employee.lastName).trim()}
                            </td>
                            <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{employee.email}</td>
                            <td className="px-3 py-3">
                              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                {t(normalizeRole(employee.role))}
                              </span>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )
      case 'AI Assistant':
        return (
          <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading AI Assistant...</div>}>
            <AIAssistant items={items} dark={dark} language={language} />
          </Suspense>
        )

      case 'Upgrade':
        return (
          <div className="mx-auto max-w-3xl">
            <div className={`${card} text-center`}>
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                <Sparkles size={32} />
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Upgrade TinyDepot</h2>
              <p className={`${muted} mt-2`}>Unlock more tools for your growing business.</p>
              <div className="mx-auto mt-6 max-w-md rounded-xl border-2 border-blue-500 p-6 text-left">
                <p className="text-lg font-bold text-slate-900 dark:text-white">TinyDepot Pro</p>
                <p className="mt-1 text-sm text-slate-500">Advanced inventory management</p>
                <p className="my-5 text-3xl font-bold text-blue-600">Pro Plan</p>
                <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
                  <li className="flex gap-2"><Check size={17} className="text-green-600" /> AI inventory assistant</li>
                  <li className="flex gap-2"><Check size={17} className="text-green-600" /> Advanced reports</li>
                  <li className="flex gap-2"><Check size={17} className="text-green-600" /> Improved inventory insights</li>
                  <li className="flex gap-2"><Check size={17} className="text-green-600" /> Priority support</li>
                </ul>
                <button onClick={() => notify('Upgrade payment will be connected later.')} className={`${buttonPrimary} mt-6 w-full`}>Upgrade Now</button>
              </div>
              <p className={`${muted} mt-4 text-xs`}>Demonstration only. No payment will be taken.</p>
            </div>
          </div>
        )

      case 'Settings':
        return (
          <div className="max-w-2xl space-y-5">
            <div>
              <h2 className={heading}>Settings</h2>
              <p className={muted}>Customise your TinyDepot workspace.</p>
            </div>
            <div className={card}>
              <h3 className={`${heading} mb-4`}>Store Information</h3>
              <label className={labelClass}>Store Name</label>
              <input className={inputClass} value={storeName} onChange={event => setStoreName(event.target.value)} disabled={role !== 'Admin'} />
              <label className={`${labelClass} mt-4`}>Currency</label>
              <select className={inputClass} value={currency} onChange={event => setCurrency(event.target.value)}>
                {currencies.map(entry => (
                  <option key={entry.code} value={entry.code}>
                    {entry.name} ({entry.code})
                  </option>
                ))}
              </select>

              <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">
                <p className="font-medium text-slate-800 dark:text-white">
                  Currency conversion
                </p>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  Product prices are stored in {BASE_CURRENCY} and converted for display.
                </p>
                <p className="mt-2 text-slate-600 dark:text-slate-300">
                  {currency === BASE_CURRENCY
                    ? 'You are viewing prices in the base currency.'
                    : '1 TRY = ' + factor.toLocaleString('en-US', { maximumSignificantDigits: 6 }) + ' ' + currency}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {ratesAt
                    ? 'Last updated: ' + new Date(ratesAt).toLocaleString()
                    : 'Using approximate offline rates until refreshed.'}
                </p>
                <button
                  type="button"
                  onClick={() => void refreshRates()}
                  className={buttonSecondary + ' mt-3'}
                >
                  Update live rates
                </button>
              </div>
              {role !== 'Admin' && <p className={`${muted} mt-2 text-xs`}>Only an Admin can rename the store.</p>}
            </div>
            <div className={card}>
              <h3 className={`${heading} mb-4`}>Appearance</h3>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-slate-800 dark:text-white">Dark Mode</p>
                  <p className={muted}>Change the appearance of your workspace.</p>
                </div>
                <button onClick={() => setDark(!dark)} className={buttonSecondary}>
                  {dark ? <Sun size={17} /> : <Moon size={17} />}
                  {dark ? 'Light Mode' : 'Dark Mode'}
                </button>
              </div>
            </div>
            <div className={card}>
              <h3 className={`${heading} mb-2`}>Personal Account</h3>
              <p className={`${muted} mb-5`}>
                Update your personal information and password. Your account role is managed separately by an Admin.
              </p>

              <form onSubmit={handleUpdateMyAccount} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass} htmlFor="profile-first-name">First Name</label>
                    <input
                      id="profile-first-name"
                      className={inputClass}
                      value={profileForm.firstName}
                      onChange={event => setProfileForm(previous => ({ ...previous, firstName: event.target.value }))}
                      autoComplete="given-name"
                      required
                    />
                  </div>

                  <div>
                    <label className={labelClass} htmlFor="profile-last-name">Last Name</label>
                    <input
                      id="profile-last-name"
                      className={inputClass}
                      value={profileForm.lastName}
                      onChange={event => setProfileForm(previous => ({ ...previous, lastName: event.target.value }))}
                      autoComplete="family-name"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className={labelClass} htmlFor="profile-email">Email Address</label>
                  <input
                    id="profile-email"
                    type="email"
                    className={inputClass}
                    value={profileForm.email}
                    onChange={event => setProfileForm(previous => ({ ...previous, email: event.target.value }))}
                    autoComplete="email"
                    required
                  />
                </div>

                <div className="border-t border-slate-200 pt-4 dark:border-slate-700">
                  <h4 className="mb-1 text-sm font-semibold text-slate-800 dark:text-white">Change Password</h4>
                  <p className={`${muted} mb-3`}>Leave both password fields blank to keep your current password.</p>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className={labelClass} htmlFor="profile-password">New Password</label>
                      <input
                        id="profile-password"
                        type="password"
                        className={inputClass}
                        value={profileForm.password}
                        onChange={event => setProfileForm(previous => ({ ...previous, password: event.target.value }))}
                        autoComplete="new-password"
                        minLength={8}
                      />
                    </div>

                    <div>
                      <label className={labelClass} htmlFor="profile-confirm-password">Confirm New Password</label>
                      <input
                        id="profile-confirm-password"
                        type="password"
                        className={inputClass}
                        value={profileForm.confirmPassword}
                        onChange={event => setProfileForm(previous => ({ ...previous, confirmPassword: event.target.value }))}
                        autoComplete="new-password"
                        minLength={8}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-700">
                  <div>
                    <p className={labelClass}>Account Role</p>
                    <span className="inline-block rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                      {t(role)}
                    </span>
                    <p className={`${muted} mt-1`}>Only an Admin can manage account roles.</p>
                  </div>

                  <button type="submit" className={buttonPrimary} disabled={profileSaving}>
                    {profileSaving ? 'Saving Changes...' : 'Save Personal Information'}
                  </button>
                </div>
              </form>

              <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-700">
                <button onClick={handleSignOut} className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950">
                  <LogOut size={16} /> {t('Sign Out')}
                </button>
              </div>
            </div>
          </div>
        )

      default:
        return null
    }
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950">
        Loading...
      </div>
    )
  }


  // SIGN IN AND CREATE ACCOUNT SCREENS
  if (!currentUser) {
    return (
      <div className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-sky-50 via-white to-blue-100 px-4 py-10">

        {/* Existing TinyDepot logo used as a background watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-[600px] w-[600px] rotate-12 bg-contain bg-center bg-no-repeat opacity-[0.055]"
          style={{ backgroundImage: "url('/images/tinydepot-logo.webp')" }}
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-40 -left-40 h-[500px] w-[500px] rounded-full bg-blue-200/30 blur-3xl"
        />

        <div className="relative z-10 grid w-full max-w-5xl items-center gap-10 lg:grid-cols-2 lg:gap-16">

          {/* Brand section */}
          <div className="text-center lg:text-left">
            <img
              src="/images/tinydepot-logo.webp"
              alt="TinyDepot"
              className="mx-auto mb-6 h-28 max-w-[300px] object-contain lg:mx-0"
            />

            <div className="mx-auto max-w-md lg:mx-0">
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-blue-600">
                {t("Inventory Management System")}
              </p>

              <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-4xl">
                {t("Manage your inventory.")}
                <span className="block text-blue-600">{t("Grow your business.")}</span>
              </h1>

              <p className="mt-5 text-base leading-7 text-slate-600">
                {t("Keep track of your products, stock movements, suppliers and business activity in one simple workspace.")}
              </p>

              <div className="mt-7 hidden items-center justify-center gap-3 text-sm text-slate-500 lg:flex lg:justify-start">
                <span className="h-2 w-2 rounded-full bg-blue-500" />
                {t("Simple, secure inventory management")}
              </div>
            </div>
          </div>

          {/* Login card */}
          <div className="w-full max-w-md justify-self-center">
            <div className="mb-3 flex justify-end">
              <label className="sr-only" htmlFor="login-language">{t("Language")}</label>
              <select
                id="login-language"
                value={language}
                onChange={event => setLanguage(event.target.value as LanguageCode)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                {languages.map(entry => (
                  <option key={entry.code} value={entry.code}>{entry.nativeName}</option>
                ))}
              </select>
            </div>
            <div className="rounded-3xl border border-white/80 bg-white/95 p-7 shadow-2xl shadow-blue-900/10 backdrop-blur-sm sm:p-9">

              <div className="mb-7">
                <p className="mb-2 text-sm font-semibold text-blue-600">
                  {t("Welcome to TinyDepot")}
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                  {t("Welcome back")}
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  {t("Sign in with the account details provided by your TinyDepot Admin.")}
                </p>
              </div>

              <form onSubmit={handleSignIn} className="space-y-5" autoComplete="on">
                <div>
                  <label
                    className="mb-2 block text-sm font-semibold text-slate-700"
                    htmlFor="signin-email"
                  >
                    {t("Email Address")}
                  </label>
                  <input
                    id="signin-email"
                    type="email"
                    name="username"
                    autoComplete="username"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                    placeholder="you@example.com"
                    value={authEmail}
                    onChange={event => setAuthEmail(event.target.value)}
                    required
                  />
                </div>

                <div>
                  <label
                    className="mb-2 block text-sm font-semibold text-slate-700"
                    htmlFor="signin-password"
                  >
                    {t("Password")}
                  </label>
                  <input
                    id="signin-password"
                    type="password"
                    name="password"
                    autoComplete="current-password"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                    placeholder={t("Enter your password")}
                    value={authPassword}
                    onChange={event => setAuthPassword(event.target.value)}
                    required
                  />
                </div>

                {authError && (
                  <p className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-600">
                    {authError}
                  </p>
                )}

                {authSuccess && (
                  <p className="rounded-xl border border-green-100 bg-green-50 p-3 text-sm text-green-700">
                    {authSuccess}
                  </p>
                )}

                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-200"
                >
                  <LogIn size={18} />
                  {t("Sign In")}
                </button>
              </form>

              {import.meta.env.DEV && (
                <>
                  <div className="my-6 flex items-center gap-3">
                    <div className="h-px flex-1 bg-slate-200" />
                    <span className="text-xs font-medium text-slate-400">{t("OR")}</span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>

                  <button
                    type="button"
                    onClick={handleDemoLogin}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 py-3.5 text-sm font-semibold text-blue-700 transition hover:border-blue-300 hover:bg-blue-100"
                  >
                    <Boxes size={18} />
                    {t("Enter Presentation Demo")}
                  </button>
                </>
              )}

              <p className="mt-5 text-center text-xs leading-5 text-slate-500">
                {t("Employee accounts are created by your TinyDepot Admin.")}
              </p>
            </div>

            <div className="mt-6 text-center">
              <p className="text-xs font-medium text-slate-500">
                {t("TinyDepot Inventory Management System")}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {t("Secure backend authentication enabled.")}
              </p>
            </div>
          </div>
        </div>
      </div>
    )
  }
  const subOptionsForItem = subCategories.filter(sub =>
    categories.find(category => category.id === sub.categoryId)?.name === itemForm.category
  )

  // MAIN APPLICATION
  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-800 dark:bg-slate-950 dark:text-slate-100">
      <aside className="hidden w-64 shrink-0 flex-col bg-slate-950 px-4 py-6 text-white lg:flex">
        <div className="mb-8 flex items-center px-2">
          <img
            src="/images/tinydepot-logo.webp"
            alt="TinyDepot"
            className="h-12 w-full object-contain object-left"
          />
        </div>

        <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{t('Workspace')}</p>
        <nav className="flex-1 space-y-1">
          {visibleNavigation.map(({ name, icon: Icon }) => (
            <button
              key={name}
              onClick={() => setPage(name)}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium transition ${page === name ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
            >
              <Icon size={18} />
              {t(name)}
            </button>
          ))}
        </nav>

        {canUpgrade && (
          <button onClick={() => setPage('Upgrade')} className="mb-5 rounded-xl border border-blue-500/30 bg-blue-600/10 p-4 text-left transition hover:bg-blue-600/20">
            <Sparkles size={20} className="mb-2 text-blue-400" />
            <p className="text-sm font-semibold">{t('Upgrade to Pro')}</p>
            <p className="mt-1 text-xs text-slate-400">{t('Explore more features.')}</p>
          </button>
        )}

        <div className="flex items-center gap-3 border-t border-slate-800 px-2 pt-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-600 text-sm font-bold">
            {currentUser.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{currentUser.name}</p>
            <p className="truncate text-xs text-slate-400">{t(role)}</p>
          </div>
          <button onClick={handleSignOut} title={t('Sign Out')} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
            <LogOut size={17} />
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex min-h-[76px] items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex min-w-0 items-center gap-3">
            <div className="rounded-lg bg-blue-600 p-2 text-white lg:hidden"><Boxes size={20} /></div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{storeName}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t(allowedPages.includes(page) ? page : 'Dashboard')}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <label className="sr-only" htmlFor="app-language">{t("Language")}</label>
            <select
              id="app-language"
              value={language}
              onChange={event => setLanguage(event.target.value as LanguageCode)}
              className="max-w-28 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:max-w-36 sm:text-sm"
              title={t("Language")}
            >
              {languages.map(entry => (
                <option key={entry.code} value={entry.code}>{entry.nativeName}</option>
              ))}
            </select>
            <button onClick={() => setDark(!dark)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" title="Toggle theme">
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                title="Notifications"
                aria-label={`Notifications${unreadNotificationCount > 0 ? `, ${unreadNotificationCount} unread` : ''}`}
              >
                <Bell size={19} />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                    {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 top-12 z-30 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        Notifications
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {unreadNotificationCount} unread
                      </p>
                    </div>
                    <button
                      onClick={markAllNotificationsRead}
                      disabled={unreadNotificationCount === 0}
                      className="text-xs font-medium text-blue-600 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40 dark:text-blue-400"
                    >
                      Mark all as read
                    </button>
                  </div>

                  {visibleNotifications.length === 0 ? (
                    <p className={`${muted} py-4 text-center`}>
                      You're all caught up. No active notifications.
                    </p>
                  ) : (
                    <div className="max-h-72 space-y-2 overflow-y-auto">
                      {visibleNotifications.map(item => {
                        const isRead = currentNotificationStatus.read.includes(
                          String(item.id)
                        )

                        return (
                          <div
                            key={item.id}
                            className={`rounded-lg border p-3 text-sm ${
                              isRead
                                ? 'border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900'
                                : 'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-medium text-slate-800 dark:text-white">
                                Low stock: {item.name}
                              </p>
                              {!isRead && (
                                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-500" />
                              )}
                            </div>
                            <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                              Only {item.quantity} units remaining. Minimum required: {item.minimum}.
                            </p>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {visibleNotifications.length > 0 && (
                    <button
                      onClick={clearAllNotifications}
                      className="mt-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Clear all
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="hidden text-right sm:block">
              <p className="text-xs font-semibold text-slate-800 dark:text-white">{currentUser.name}</p>
              <p className="text-xs text-slate-500">{t(role)}</p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              {currentUser.name.slice(0, 2).toUpperCase()}
            </div>
            <button onClick={handleSignOut} className="hidden items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 sm:inline-flex dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
              <LogOut size={16} /> {t('Sign Out')}
            </button>
          </div>
        </header>

        {import.meta.env.DEV && isDemoMode() && (
          <div
            role="status"
            className="border-b border-amber-300 bg-amber-50 px-4 py-3 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-2 text-sm">
              <strong className="font-bold">PRESENTATION DEMO ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â SAMPLE DATA</strong>
              <span>
                Changes are stored in this browser only and do not affect the live database.
              </span>
            </div>
          </div>
        )}

        <div className="border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900 lg:hidden">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {visibleNavigation.map(({ name, icon: Icon }) => (
              <button key={name} onClick={() => setPage(name)} className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${page === name ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                <Icon size={15} /> {t(name)}
              </button>
            ))}
            {canUpgrade && (
              <button onClick={() => setPage('Upgrade')} className="shrink-0 rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{t('Upgrade')}</button>
            )}
            <button onClick={handleSignOut} className="shrink-0 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-950">{t('Sign Out')}</button>
          </div>
        </div>

        <div className="mx-auto max-w-[1600px] p-4 sm:p-7">
          {renderPage()}
        </div>
      </main>

      {/* Add / edit item */}
      {showItemForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="my-auto w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">{editing !== null ? 'Edit Item' : 'Add New Item'}</h2>
                <p className={muted}>Enter the product information below.</p>
              </div>
              <button onClick={resetItemForm} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20} /></button>
            </div>
            <form onSubmit={saveItem} className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelClass}>Item Name</label>
                <input className={inputClass} value={itemForm.name} onChange={event => setItemForm({ ...itemForm, name: event.target.value })} placeholder="Product name" required />
              </div>
              <div>
                <label className={labelClass}>SKU</label>
                <input className={inputClass} value={itemForm.sku} onChange={event => setItemForm({ ...itemForm, sku: event.target.value })} placeholder="TD-009" required />
                <Suspense fallback={<p className="text-xs text-slate-400">Loading barcode preview...</p>}><BarcodePreview value={itemForm.sku} language={language} /></Suspense>
              </div>
              <div>
                <label className={labelClass}>Category</label>
                <select
                  className={inputClass}
                  value={itemForm.category}
                  onChange={event => setItemForm({ ...itemForm, category: event.target.value, subCategory: '' })}
                >
                  {categories.map(category => <option key={category.id} value={category.name}>{category.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>
                  Subcategory <span className="text-xs font-normal text-slate-400">(optional)</span>
                </label>
                <select
                  className={inputClass}
                  value={itemForm.subCategory}
                  onChange={event => setItemForm({ ...itemForm, subCategory: event.target.value })}
                >
                  <option value="">None</option>
                  {subOptionsForItem.map(sub => <option key={sub.id} value={sub.name}>{sub.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>
                  Supplier <span className="text-xs font-normal text-slate-400">(optional)</span>
                </label>
                <select
                  className={inputClass}
                  value={itemForm.supplierId}
                  onChange={event => setItemForm({ ...itemForm, supplierId: event.target.value })}
                >
                  <option value="">No supplier assigned</option>
                  {suppliers.map(supplier => (
                    <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Quantity</label>
                <input type="number" min="0" className={inputClass} value={itemForm.quantity} onChange={event => setItemForm({ ...itemForm, quantity: event.target.value })} required />
              </div>
              <div>
                <label className={labelClass}>Threshold</label>
                <input type="number" min="0" className={inputClass} value={itemForm.minimum} onChange={event => setItemForm({ ...itemForm, minimum: event.target.value })} required />
              </div>
              <div>
                <label className={labelClass}>Purchase Price ({currency})</label>
                <input type="number" min="0" step="0.01" className={inputClass} value={itemForm.cost} onChange={event => setItemForm({ ...itemForm, cost: event.target.value })} required />
              </div>
              <div className="mt-2 flex justify-end gap-3 sm:col-span-2">
                <button type="button" onClick={resetItemForm} className={buttonSecondary}>Cancel</button>
                <button type="submit" className={buttonPrimary}><Check size={16} /> {editing !== null ? 'Save Changes' : 'Add Item'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add subcategory */}
      {showSubForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="my-auto w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">Add Subcategory</h2>
                <p className={muted}>Group items more precisely inside a category.</p>
              </div>
              <button onClick={() => setShowSubForm(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20} /></button>
            </div>
            <form onSubmit={addSubCategory} className="space-y-4">
              <div>
                <label className={labelClass}>
                  Category <span className="text-red-500">*</span>
                </label>
                <select
                  className={inputClass}
                  value={subForm.categoryId}
                  onChange={event => setSubForm({ ...subForm, categoryId: event.target.value })}
                  required
                >
                  {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass}>
                  Name <span className="text-red-500">*</span>
                </label>
                <input
                  className={inputClass}
                  placeholder="Enter subcategory name"
                  value={subForm.name}
                  onChange={event => setSubForm({ ...subForm, name: event.target.value })}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>
                  Description <span className="text-xs font-normal text-slate-400">(optional)</span>
                </label>
                <textarea
                  rows={3}
                  className={inputClass}
                  placeholder="Short description of this subcategory"
                  value={subForm.description}
                  onChange={event => setSubForm({ ...subForm, description: event.target.value })}
                />
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowSubForm(false)} className={buttonSecondary}>Cancel</button>
                <button type="submit" className={buttonPrimary}><Check size={16} /> Add Subcategory</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-[60] flex max-w-sm items-center gap-3 rounded-xl bg-slate-900 px-5 py-3 text-sm font-medium text-white shadow-xl">
          <Check size={18} className="text-green-400" />
          {toast}
          <button onClick={() => setToast('')} className="ml-2 text-slate-400 hover:text-white"><X size={16} /></button>
        </div>
      )}
    </div>
  )
}

export default App
