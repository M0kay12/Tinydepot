type DemoRecord = Record<string, any>

type DemoData = {
  user: DemoRecord | null
  accounts: DemoRecord[]
  categories: DemoRecord[]
  subCategories: DemoRecord[]
  products: DemoRecord[]
  warehouses: DemoRecord[]
  inventories: DemoRecord[]
  transactions: DemoRecord[]
  suppliers: DemoRecord[]
}
const MODE_KEY = 'tinydepot-presentation-demo'
const DATA_KEY = 'tinydepot-presentation-data'

const demoUser = {
  id: 'demo-admin',
  firstName: 'Presentation',
  lastName: 'Admin',
  email: 'demo@tinydepot.local',
  role: 'ADMIN'
}

const seedData = (): DemoData => {
  const categories = [
    { id: 'cat-1', name: 'Electronics', description: 'Electronic devices and equipment' },
    { id: 'cat-2', name: 'Accessories', description: 'Computer and device accessories' },
    { id: 'cat-3', name: 'Stationery', description: 'Paper and stationery products' },
    { id: 'cat-4', name: 'Office Supplies', description: 'General office supplies' }
  ]

  const subCategories = [
    { id: 'sub-1', name: 'Computers', categoryId: 'cat-1', categoryName: 'Electronics' },
    { id: 'sub-2', name: 'Peripherals', categoryId: 'cat-1', categoryName: 'Electronics' },
    { id: 'sub-3', name: 'Cables', categoryId: 'cat-2', categoryName: 'Accessories' },
    { id: 'sub-4', name: 'Notebooks', categoryId: 'cat-3', categoryName: 'Stationery' },
    { id: 'sub-5', name: 'Printer Supplies', categoryId: 'cat-4', categoryName: 'Office Supplies' }
  ]

  const products = [
    { id: '1', name: 'Mechanical Keyboard', barcode: 'TD-001', price: 1200, subCategoryId: 'sub-2' },
    { id: '2', name: 'Wireless Mouse', barcode: 'TD-002', price: 650, subCategoryId: 'sub-2' },
    { id: '3', name: 'USB Cable', barcode: 'TD-003', price: 180, subCategoryId: 'sub-3' },
    { id: '4', name: 'Notebook A5', barcode: 'TD-004', price: 90, subCategoryId: 'sub-4' },
    { id: '5', name: 'Monitor 24 inch', barcode: 'TD-005', price: 4200, subCategoryId: 'sub-1' },
    { id: '6', name: 'Printer Ink Black', barcode: 'TD-006', price: 750, subCategoryId: 'sub-5' },
    { id: '7', name: 'Laptop Stand', barcode: 'TD-007', price: 950, subCategoryId: 'sub-2' },
    { id: '8', name: 'HDMI Cable 2m', barcode: 'TD-008', price: 250, subCategoryId: 'sub-3' }
  ]

  const warehouses = [
    { id: 'demo-warehouse-1', name: 'Mersin Main Warehouse', address: 'Mersin, Turkey', phone: '+90 555 100 1001' },
    { id: 'demo-warehouse-2', name: 'Istanbul Main Warehouse', address: 'Istanbul, Turkey', phone: '+90 555 100 1002' }
  ]

  const quantities = [50, 2, 5, 3, 12, 1, 18, 34]
  const thresholds = [10, 10, 15, 10, 5, 5, 5, 10]

  const inventories = products.map((product, index) => ({
    id: 'demo-inventory-' + product.id,
    quantity: quantities[index],
    threshold: thresholds[index],
    product: { id: product.id, name: product.name },
    warehouse: { id: warehouses[0].id, name: warehouses[0].name },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }))

  const transactions = [
    {
      id: 'demo-tx-1',
      transactionType: 'IN',
      quantity: 25,
      createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
      inventory: inventories[0]
    },
    {
      id: 'demo-tx-2',
      transactionType: 'OUT',
      quantity: 4,
      createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      inventory: inventories[1]
    },
    {
      id: 'demo-tx-3',
      transactionType: 'IN',
      quantity: 12,
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      inventory: inventories[2]
    },
    {
      id: 'demo-tx-4',
      transactionType: 'OUT',
      quantity: 2,
      createdAt: new Date().toISOString(),
      inventory: inventories[4]
    }
  ]

  return {
    user: null,
    accounts: [{ ...demoUser, password: 'Demo123!' }],
    categories,
    subCategories,
    products,
    warehouses,
    inventories,
    transactions,
    suppliers: [
      { id: 'demo-supplier-1', name: 'Global Electronics Distribution', phone: '+90 555 200 1001', email: 'contact@globalelectronics.example' },
      { id: 'demo-supplier-2', name: 'Office Supplies Ltd', phone: '+90 555 200 1002', email: 'sales@officesupplies.example' },
      { id: 'demo-supplier-3', name: 'Tech Accessories Wholesale', phone: '+90 555 200 1003', email: 'orders@techaccessories.example' }
    ]
  }
}

const readData = (): DemoData => {
  try {
    const saved = localStorage.getItem(DATA_KEY)
    if (!saved) return seedData()

    const parsed = JSON.parse(saved) as Partial<DemoData>
    const defaults = seedData()

    return {
      ...defaults,
      ...parsed,
      user: parsed.user === undefined ? null : parsed.user,
      accounts: Array.isArray(parsed.accounts)
        ? parsed.accounts
        : [{ ...demoUser, password: 'Demo123!' }]
    }
  } catch {
    return seedData()
  }
}

const saveData = (data: DemoData): void => {
  localStorage.setItem(DATA_KEY, JSON.stringify(data))
}

export const isDemoMode = () =>
  localStorage.getItem(MODE_KEY) === 'true'

export const enableDemoMode = () => {
  if (!localStorage.getItem(DATA_KEY)) {
    saveData(seedData())
  }
  localStorage.setItem(MODE_KEY, 'true')
}

export const disableDemoMode = () => {
  localStorage.removeItem(MODE_KEY)
}

export async function demoRequest<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase()
  const route = path.split('?')[0]
  const parts = route.split('/').filter(Boolean)
  const body = options.body ? JSON.parse(String(options.body)) as DemoRecord : {}
  const data = readData()
  const now = new Date().toISOString()
  let result: any

  if (route === '/auth/login' && method === 'POST') {
    const account = data.accounts.find(
      item =>
        String(item.email).toLowerCase() === String(body.email).trim().toLowerCase() &&
        item.password === body.password
    )

    if (!account) {
      throw new Error('Invalid email or password.')
    }

    const { password: _password, ...safeAccount } = account
    data.user = safeAccount
    result = { message: 'Demo login successful.' }
  } else if (route === '/auth/me' && method === 'GET') {
    if (!data.user) throw new Error('You are not signed in.')
    result = data.user
  } else if (route === '/auth/logout' && method === 'POST') {
    data.user = null
    result = { message: 'Demo session ended.' }
  } else if (route === '/users' && method === 'GET') {
    if (!data.user || data.user.role !== 'ADMIN') {
      throw new Error('Only an Admin can view employee accounts.')
    }

    result = data.accounts.map(({ password: _password, ...account }) => account)
  } else if (route === '/users' && method === 'POST') {
    if (!data.user || data.user.role !== 'ADMIN') {
      throw new Error('Only an Admin can create employee accounts.')
    }

    const firstName = String(body.firstName || '').trim()
    const lastName = String(body.lastName || '').trim()
    const email = String(body.email || '').trim().toLowerCase()
    const password = String(body.password || '')
    const role = String(body.role || '').toUpperCase().replace(/ /g, '_')

    if (!firstName || !lastName || !email) {
      throw new Error('First name, last name and email are required.')
    }

    if (password.length < 6) {
      throw new Error('The employee password must contain at least 6 characters.')
    }

    if (!['STAFF', 'WAREHOUSE_MANAGER'].includes(role)) {
      throw new Error('Employees can only be Staff or Warehouse Manager.')
    }

    if (data.accounts.some(item => String(item.email).toLowerCase() === email)) {
      throw new Error('An account with this email already exists.')
    }

    const account = {
      id: 'demo-employee-' + Date.now(),
      firstName,
      lastName,
      email,
      password,
      role
    }

    data.accounts.push(account)

    const { password: _password, ...safeAccount } = account
    result = safeAccount
  } else if (route === '/users/me' && method === 'PATCH') {
    if (!data.user) throw new Error('You are not signed in.')
    data.user = { ...data.user, ...body }
    result = data.user
  } else if (route === '/users/me' && method === 'DELETE') {
    result = { message: 'Demo account operation completed.' }
  } else if (route === '/categories' && method === 'GET') {
    result = data.categories
  } else if (route === '/categories' && method === 'POST') {
    result = { id: 'demo-cat-' + Date.now(), ...body }
    data.categories.push(result)
  } else if (parts[0] === 'categories' && parts[2] === 'subCategories' && method === 'POST') {
    const category = data.categories.find(item => item.id === parts[1])
    result = {
      id: 'demo-sub-' + Date.now(),
      categoryId: parts[1],
      categoryName: category?.name || '',
      ...body
    }
    data.subCategories.push(result)
  } else if (route === '/subCategories' && method === 'GET') {
    result = data.subCategories
  } else if (parts[0] === 'categories' && parts.length === 2 && method === 'DELETE') {
    data.categories = data.categories.filter(item => item.id !== parts[1])
    result = { message: 'Category deleted.' }
  } else if (parts[0] === 'subCategories' && parts.length === 2 && method === 'DELETE') {
    data.subCategories = data.subCategories.filter(item => item.id !== parts[1])
    result = { message: 'Subcategory deleted.' }
  } else if (route === '/products' && method === 'GET') {
    result = data.products
  } else if (parts[0] === 'subCategories' && parts[2] === 'products' && method === 'GET') {
    result = data.products.filter(item => item.subCategoryId === parts[1])
  } else if (parts[0] === 'subCategories' && parts[2] === 'products' && method === 'POST') {
    result = {
      id: 'demo-product-' + Date.now(),
      subCategoryId: parts[1],
      ...body
    }
    data.products.push(result)
  } else if (parts[0] === 'subCategories' && parts[2] === 'products' && method === 'DELETE') {
    data.products = data.products.filter(item => item.subCategoryId !== parts[1])
    result = { message: 'Products deleted.' }
  } else if (parts[0] === 'products' && parts.length === 2 && method === 'PATCH') {
    const product = data.products.find(item => item.id === parts[1])
    if (!product) throw new Error('Demo product not found.')
    Object.assign(product, body)
    result = product
  } else if (parts[0] === 'products' && parts.length === 2 && method === 'DELETE') {
    data.products = data.products.filter(item => item.id !== parts[1])
    data.inventories = data.inventories.filter(item => item.product?.id !== parts[1])
    result = { message: 'Product deleted.' }
  } else if (route === '/warehouses' && method === 'GET') {
    result = data.warehouses
  } else if (route === '/warehouses' && method === 'POST') {
    result = { id: 'demo-warehouse-' + Date.now(), ...body }
    data.warehouses.push(result)
  } else if (route === '/warehouses' && method === 'DELETE') {
    data.warehouses = []
    data.inventories = []
    result = { message: 'Demo warehouses cleared.' }
  } else if (parts[0] === 'warehouses' && parts.length === 2 && method === 'GET') {
    result = data.warehouses.find(item => item.id === parts[1])
  } else if (parts[0] === 'warehouses' && parts.length === 2 && method === 'PATCH') {
    const warehouse = data.warehouses.find(item => item.id === parts[1])
    if (!warehouse) throw new Error('Demo warehouse not found.')
    Object.assign(warehouse, body)
    result = warehouse
  } else if (parts[0] === 'warehouses' && parts.length === 2 && method === 'DELETE') {
    data.warehouses = data.warehouses.filter(item => item.id !== parts[1])
    data.inventories = data.inventories.filter(item => item.warehouse?.id !== parts[1])
    result = { message: 'Warehouse deleted.' }
  } else if (route === '/suppliers' && method === 'GET') {
    result = data.suppliers
  } else if (route === '/inventories' && method === 'GET') {
    result = data.inventories
  } else if (parts[0] === 'inventories' && parts[2] === 'inventoryTransactions' && method === 'GET') {
    result = data.transactions.filter(item => item.inventory?.id === parts[1])
  } else if (parts[0] === 'inventories' && parts[2] === 'inventoryTransactions' && method === 'POST') {
    const inventory = data.inventories.find(item => item.id === parts[1])
    if (!inventory) throw new Error('Demo inventory not found.')
    if (body.transactionType === 'OUT' && inventory.quantity < body.quantity) {
      throw new Error('There is not enough stock in this warehouse.')
    }
    inventory.quantity += body.transactionType === 'IN' ? body.quantity : -body.quantity
    inventory.updatedAt = now
    result = {
      id: 'demo-tx-' + Date.now(),
      transactionType: body.transactionType,
      quantity: body.quantity,
      createdAt: now,
      inventory: { ...inventory }
    }
    data.transactions.unshift(result)
  } else if (route === '/inventoryTransactions' && method === 'GET') {
    result = data.transactions
  } else if (parts[0] === 'products' && parts[2] === 'warehouses' && parts[4] === 'inventories' && method === 'POST') {
    const product = data.products.find(item => item.id === parts[1])
    const warehouse = data.warehouses.find(item => item.id === parts[3])
    if (!product || !warehouse) throw new Error('Demo product or warehouse not found.')
    result = {
      id: 'demo-inventory-' + Date.now(),
      quantity: body.quantity,
      threshold: body.threshold,
      product: { id: product.id, name: product.name },
      warehouse: { id: warehouse.id, name: warehouse.name },
      createdAt: now,
      updatedAt: now
    }
    data.inventories.push(result)
  } else if (parts[0] === 'inventories' && parts.length === 2 && method === 'GET') {
    result = data.inventories.find(item => item.id === parts[1])
  } else if (parts[0] === 'products' && parts[2] === 'inventories' && method === 'GET') {
    result = data.inventories.filter(item => item.product?.id === parts[1])
  } else if (parts[0] === 'warehouses' && parts[2] === 'inventories' && method === 'GET') {
    result = data.inventories.filter(item => item.warehouse?.id === parts[1])
  } else {
    throw new Error('Demo API route not implemented: ' + method + ' ' + route)
  }

  saveData(data)
  return result as T
}