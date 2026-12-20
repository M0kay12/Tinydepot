import { demoRequest, isDemoMode } from './demoApi'

// All TinyDepot backend calls are kept in this file.
// This application uses the real TinyDepot backend only.

export const API_USE_MOCK = false

const BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1'

export type ApiRole =
  | 'Admin'
  | 'Staff'
  | 'Warehouse Manager'

type BackendRole = 'ADMIN' | 'STAFF' | 'WAREHOUSE_MANAGER'

export type ApiUser = {
  id: string
  firstName: string
  lastName: string
  email: string
  role?: string
}

export type ApiCategory = {
  id: string
  name: string
  description?: string | null
}

export type ApiSubCategory = {
  id: string
  name: string
  description?: string | null
  categoryId: string
  categoryName?: string
}

export type ApiProduct = {
  id: string
  name: string
  barcode: string
  description?: string | null
  price?: number
  purchasePrice?: number
  subCategoryId: string
  subCategoryName?: string
  supplierId?: string | null
  supplier?: {
    name?: string
    email?: string | null
    phone?: string | null
  } | null
}

export type ApiWarehouse = {
  id: string
  name: string
  address: string
  phone?: string | null
}

export type ApiSupplier = {
  id: string
  name: string
  phone?: string | null
  email?: string | null
  address?: string | null
}

export type SupplierBody = {
  name: string
  phone?: string | null
  email?: string | null
  address?: string | null
}

export type ApiInventory = {
  id: string
  quantity: number
  threshold: number
  product?: {
    id?: string
    name?: string
  }
  warehouse?: {
    id?: string
    name?: string
  }
  createdAt?: string
  updatedAt?: string
}

export type ApiInventoryTransaction = {
  id: string
  transactionType: string
  quantity: number
  createdAt: string
  updatedAt?: string
  stockOutReason?: 'SALE' | 'DAMAGED' | 'LOST' | 'INTERNAL_USE' | null
  unitSellingPrice?: number | null
  unitPurchasePrice?: number | null
  inventory?: {
    id?: string
    quantity?: number
    product?: {
      id?: string
      name?: string
    }
    warehouse?: {
      id?: string
      name?: string
    }
  }
  destinationInventory?: {
    id?: string
    quantity?: number
    product?: {
      id?: string
      name?: string
    }
    warehouse?: {
      id?: string
      name?: string
    }
  }
}

export type ProductBody = {
  name: string
  barcode: string
  description?: string
  price?: number
  purchasePrice?: number
  supplierId?: string | null
}

export type WarehouseBody = {
  name: string
  address: string
  phone?: string
}

export type CreateInventoryBody = {
  quantity: number
  threshold: number
}

export type CreateInventoryTransactionBody = {
  transactionType: 'STOCK_IN' | 'STOCK_OUT' | 'TRANSFER'
  quantity: number
  destinationWarehouseId?: string
  stockOutReason?: 'SALE' | 'DAMAGED' | 'LOST' | 'INTERNAL_USE'
}

export type UpdateAccountBody = {
  firstName?: string
  lastName?: string
  email?: string
  password?: string
}

type RegisterBody = {
  firstName: string
  lastName: string
  email: string
  password: string
  role?: BackendRole
}

// ---------------------------------------------------------------------------
// Backend request helper
// ---------------------------------------------------------------------------

async function request<T>(
  path: string,
  options: RequestInit = {},
  retried = false
): Promise<T> {
  if (isDemoMode()) return demoRequest<T>(path, options)

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers
    }
  })

  if (response.status === 401 && !retried && !path.startsWith('/auth/')) {
    const refresh = await fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include'
    })

    if (refresh.ok) {
      return request<T>(path, options, true)
    }
  }

  const responseText = await response.text()
  let data: any = null

  try {
    data = responseText ? JSON.parse(responseText) : null
  } catch {
    data = null
  }

  if (!response.ok) {
    throw new Error(
      data?.message ||
      data?.errorMessage ||
      `Request failed (${response.status})`
    )
  }

  return data as T
}

// ---------------------------------------------------------------------------
// Response helpers
// ---------------------------------------------------------------------------

const asList = <T,>(data: any): T[] => {
  if (Array.isArray(data)) return data

  const possibleLists = [
    'data',
    'items',
    'users',
    'allUsers',
    'products',
    'allProducts',
    'warehouses',
    'allWarehouses',
    'suppliers',
    'allSuppliers',
    'categories',
    'allCategories',
    'subCategories',
    'allSubCategories',
    'inventories',
    'allInventories',
    'inventoryTransactions',
    'allInventoryTransactions',
    'orders',
    'allOrders'
  ]

  for (const key of possibleLists) {
    if (Array.isArray(data?.[key])) {
      return data[key]
    }
  }

  return []
}

const unwrap = <T,>(data: any): T =>
  (
    data?.data ??
    data?.product ??
    data?.productFound ??
    data?.newProduct ??
    data?.updatedProduct ??
    data?.warehouse ??
    data?.warehouseFound ??
    data?.supplier ??
    data?.supplierFound ??
    data?.newSupplier ??
    data?.updatedSupplier ??
    data?.inventory ??
    data?.inventoryFound ??
    data?.user ??
    data?.userFound ??
    data?.newUser ??
    data
  ) as T

const normalizeProduct = (product: any): ApiProduct => ({
  id: String(product.id),
  name: product.name ?? '',
  barcode: product.barcode ?? '',
  description: product.description ?? null,
  price:
    product.price === null || product.price === undefined
      ? undefined
      : Number(product.price),
  purchasePrice:
    product.purchasePrice === null || product.purchasePrice === undefined
      ? undefined
      : Number(product.purchasePrice),
  supplierId: product.supplierId ?? product.supplier?.id ?? null,
  supplier: product.supplier
    ? {
        name: product.supplier.name ?? '',
        email: product.supplier.email ?? null,
        phone: product.supplier.phone ?? null
      }
    : null,
  subCategoryId:
    product.subCategoryId ??
    product.subcategoryId ??
    product.subCategory?.id ??
    '',
  subCategoryName: product.subCategory?.name ?? ''
})

const normalizeSubCategory = (subcategory: any): ApiSubCategory => ({
  id: String(subcategory.id),
  name: subcategory.name ?? '',
  description: subcategory.description ?? null,
  categoryId:
    subcategory.categoryId ??
    subcategory.category?.id ??
    '',
  categoryName: subcategory.category?.name ?? ''
})

const normalizeInventory = (inventory: any): ApiInventory => ({
  id: String(inventory.id),
  quantity: Number(inventory.quantity ?? 0),
  threshold: Number(inventory.threshold ?? 0),
  product: inventory.product
    ? {
        id: inventory.product.id,
        name: inventory.product.name
      }
    : undefined,
  warehouse: inventory.warehouse
    ? {
        id: inventory.warehouse.id,
        name: inventory.warehouse.name
      }
    : undefined,
  createdAt: inventory.createdAt,
  updatedAt: inventory.updatedAt
})

const normalizeTransaction = (
  transaction: any
): ApiInventoryTransaction => ({
  id: String(transaction.id),
  transactionType: transaction.transactionType ?? '',
  quantity: Number(transaction.quantity ?? 0),
  createdAt: transaction.createdAt ?? '',
  updatedAt: transaction.updatedAt,
  stockOutReason: transaction.stockOutReason ?? null,
  unitSellingPrice: transaction.unitSellingPrice == null
    ? null
    : Number(transaction.unitSellingPrice),
  unitPurchasePrice: transaction.unitPurchasePrice == null
    ? null
    : Number(transaction.unitPurchasePrice),
  inventory: transaction.inventory
    ? {
        id: transaction.inventory.id,
        quantity: transaction.inventory.quantity,
        product: transaction.inventory.product
          ? {
              id: transaction.inventory.product.id,
              name: transaction.inventory.product.name
            }
          : undefined,
        warehouse: transaction.inventory.warehouse
          ? {
              id: transaction.inventory.warehouse.id,
              name: transaction.inventory.warehouse.name
            }
          : undefined
      }
    : undefined,
  destinationInventory: transaction.destinationInventory
    ? {
        id: transaction.destinationInventory.id,
        quantity: transaction.destinationInventory.quantity,
        product: transaction.destinationInventory.product
          ? {
              id: transaction.destinationInventory.product.id,
              name: transaction.destinationInventory.product.name
            }
          : undefined,
        warehouse: transaction.destinationInventory.warehouse
          ? {
              id: transaction.destinationInventory.warehouse.id,
              name: transaction.destinationInventory.warehouse.name
            }
          : undefined
      }
    : undefined
})

// ---------------------------------------------------------------------------
// Public API used by the frontend
// ---------------------------------------------------------------------------

export const api = {
  // Authentication

  register: (body: RegisterBody): Promise<unknown> =>
    request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(body)
    }),

  login: (email: string, password: string): Promise<unknown> =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    }),

  logout: (): Promise<unknown> =>
    request('/auth/logout', { method: 'POST' }),

  me: async (): Promise<ApiUser> =>
    unwrap<ApiUser>(await request<any>('/auth/me')),

  // User management

  getUsers: async (): Promise<ApiUser[]> =>
    asList<ApiUser>(await request<any>('/users')),
  createUser: async (body: {
    firstName: string
    lastName: string
    email: string
    password: string
    role: ApiRole
  }): Promise<ApiUser> => {
    if (isDemoMode()) {
      return unwrap<ApiUser>(
        await request<any>('/users', {
          method: 'POST',
          body: JSON.stringify(body)
        })
      )
    }


    const role: BackendRole =
      body.role === 'Admin'
        ? 'ADMIN'
        : body.role === 'Warehouse Manager'
          ? 'WAREHOUSE_MANAGER'
          : 'STAFF'

    return unwrap<ApiUser>(
      await request<any>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          firstName: body.firstName,
          lastName: body.lastName,
          email: body.email,
          password: body.password,
          role
        } satisfies RegisterBody)
      })
    )
  },

  updateUserRole: (
    id: string,
    role: ApiRole
  ): Promise<ApiUser> => {
    void id
    void role

    return Promise.reject(
      new Error(
        'The documented backend API does not provide an endpoint to change another userâ€™s role.'
      )
    )
  },

  updateMyAccount: async (
    body: UpdateAccountBody
  ): Promise<ApiUser> =>
    unwrap<ApiUser>(
      await request<any>('/users/me', {
        method: 'PATCH',
        body: JSON.stringify(body)
      })
    ),

  deleteMyAccount: (): Promise<unknown> =>
    request('/users/me', { method: 'DELETE' }),

  // Categories

  getCategories: async (): Promise<ApiCategory[]> =>
    asList<ApiCategory>(await request<any>('/categories')),

  addCategory: (
    name: string,
    description?: string
  ): Promise<unknown> =>
    request('/categories', {
      method: 'POST',
      body: JSON.stringify({ name, description })
    }),

  deleteCategory: (id: string): Promise<unknown> =>
    request(`/categories/${id}`, { method: 'DELETE' }),

  // Subcategories

  getSubCategories: async (): Promise<ApiSubCategory[]> =>
    asList<any>(await request<any>('/subCategories'))
      .map(normalizeSubCategory),

  addSubCategory: (
    categoryId: string,
    name: string,
    description?: string
  ): Promise<unknown> =>
    request(`/categories/${categoryId}/subCategories`, {
      method: 'POST',
      body: JSON.stringify({ name, description })
    }),

  deleteSubCategory: (id: string): Promise<unknown> =>
    request(`/subCategories/${id}`, { method: 'DELETE' }),

  // Products

  getProducts: async (subcategoryId?: string): Promise<ApiProduct[]> => {
    const path = subcategoryId
      ? `/subCategories/${subcategoryId}/products`
      : '/products'

    return asList<any>(await request<any>(path))
      .map(product => {
        const normalized = normalizeProduct(product)

        return {
          ...normalized,
          subCategoryId: normalized.subCategoryId || subcategoryId || ''
        }
      })
  },

  // Product creation supports an optional supplier.

  addProduct: async (
    subcategoryId: string,
    body: ProductBody
  ): Promise<ApiProduct> =>
    normalizeProduct(
      unwrap<any>(
        await request<any>(`/subCategories/${subcategoryId}/products`, {
          method: 'POST',
          body: JSON.stringify(body)
        })
      )
    ),

  updateProduct: async (
    id: string,
    body: Partial<ProductBody>
  ): Promise<ApiProduct> =>
    normalizeProduct(
      unwrap<any>(
        await request<any>(`/products/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(body)
        })
      )
    ),

  deleteProduct: (id: string): Promise<unknown> =>
    request(`/products/${id}`, { method: 'DELETE' }),

  deleteProductsBySubcategory: (subcategoryId: string): Promise<unknown> =>
    request(`/subCategories/${subcategoryId}/products`, {
      method: 'DELETE'
    }),

  // Warehouses

  getWarehouses: async (): Promise<ApiWarehouse[]> =>
    asList<ApiWarehouse>(await request<any>('/warehouses')),

  getWarehouse: async (id: string): Promise<ApiWarehouse> =>
    unwrap<ApiWarehouse>(await request<any>(`/warehouses/${id}`)),

  addWarehouse: async (body: WarehouseBody): Promise<ApiWarehouse> =>
    unwrap<ApiWarehouse>(
      await request<any>('/warehouses', {
        method: 'POST',
        body: JSON.stringify(body)
      })
    ),

  updateWarehouse: async (
    id: string,
    body: Partial<WarehouseBody>
  ): Promise<ApiWarehouse> =>
    unwrap<ApiWarehouse>(
      await request<any>(`/warehouses/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body)
      })
    ),

  deleteWarehouse: (id: string): Promise<unknown> =>
    request(`/warehouses/${id}`, { method: 'DELETE' }),

  deleteAllWarehouses: (): Promise<unknown> =>
    request('/warehouses', { method: 'DELETE' }),

  // Suppliers

  getSuppliers: async (): Promise<ApiSupplier[]> =>
    asList<ApiSupplier>(await request<any>('/suppliers')),

  createSupplier: async (body: SupplierBody): Promise<ApiSupplier> =>
    unwrap<ApiSupplier>(
      await request<any>('/suppliers', {
        method: 'POST',
        body: JSON.stringify(body)
      })
    ),

  updateSupplier: async (
    id: string,
    body: Partial<SupplierBody>
  ): Promise<ApiSupplier> =>
    unwrap<ApiSupplier>(
      await request<any>(`/suppliers/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body)
      })
    ),

  deleteSupplier: (id: string): Promise<unknown> =>
    request(`/suppliers/${id}`, { method: 'DELETE' }),

  // Inventory

  createInventory: async (
    productId: string,
    warehouseId: string,
    body: CreateInventoryBody
  ): Promise<ApiInventory> =>
    normalizeInventory(
      unwrap<any>(
        await request<any>(
          `/products/${productId}/warehouses/${warehouseId}/inventories`,
          {
            method: 'POST',
            body: JSON.stringify(body)
          }
        )
      )
    ),

  getInventories: async (): Promise<ApiInventory[]> =>
    asList<any>(await request<any>('/inventories'))
      .map(normalizeInventory),

  getInventory: async (id: string): Promise<ApiInventory> =>
    normalizeInventory(
      unwrap<any>(await request<any>(`/inventories/${id}`))
    ),

  getProductInventories: async (
    productId: string
  ): Promise<ApiInventory[]> =>
    asList<any>(
      await request<any>(`/products/${productId}/inventories`)
    ).map(normalizeInventory),

  getWarehouseInventories: async (
    warehouseId: string
  ): Promise<ApiInventory[]> =>
    asList<any>(
      await request<any>(`/warehouses/${warehouseId}/inventories`)
    ).map(normalizeInventory),

  // Inventory transactions

  createInventoryTransaction: async (
    inventoryId: string,
    body: CreateInventoryTransactionBody
  ): Promise<ApiInventoryTransaction> =>
    normalizeTransaction(
      unwrap<any>(
        await request<any>(
          `/inventories/${inventoryId}/inventoryTransactions`,
          {
            method: 'POST',
            body: JSON.stringify(body)
          }
        )
      )
    ),

  getInventoryTransactions: async (
    inventoryId?: string
  ): Promise<ApiInventoryTransaction[]> => {
    const path = inventoryId
      ? `/inventories/${inventoryId}/inventoryTransactions`
      : '/inventoryTransactions'

    return asList<any>(await request<any>(path))
      .map(normalizeTransaction)
  }
}

