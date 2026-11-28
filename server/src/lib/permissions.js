export const PERMISSIONS = {
  'dashboard.read': 'View dashboard metrics',
  'products.read': 'View products and inventory',
  'products.write': 'Create and edit products',
  'products.delete': 'Archive or delete products',
  'categories.write': 'Manage categories',
  'inventory.write': 'Adjust stock levels',
  'orders.read': 'View orders',
  'orders.write': 'Update orders, record refunds and payments',
  'customers.read': 'View customer accounts',
  'customers.write': 'Activate or deactivate customer accounts',
  'coupons.write': 'Manage discounts and coupons',
  'reviews.moderate': 'Moderate customer reviews',
  'content.write': 'Manage homepage, pages and site content',
  'settings.write': 'Manage store settings',
  'users.manage': 'Manage staff accounts and roles',
  'audit.read': 'View the audit log',
};

export const ROLES = {
  super_admin: { name: 'Super Admin', description: 'Full access to every area', permissions: Object.keys(PERMISSIONS) },
  product_manager: {
    name: 'Product Manager',
    description: 'Catalogue, categories, inventory and coupons',
    permissions: ['dashboard.read', 'products.read', 'products.write', 'products.delete', 'categories.write', 'inventory.write', 'coupons.write'],
  },
  order_manager: {
    name: 'Order Manager',
    description: 'Orders, payments and customers',
    permissions: ['dashboard.read', 'products.read', 'orders.read', 'orders.write', 'customers.read', 'customers.write'],
  },
  content_manager: {
    name: 'Content Manager',
    description: 'Homepage, pages and reviews',
    permissions: ['dashboard.read', 'products.read', 'content.write', 'reviews.moderate'],
  },
};
