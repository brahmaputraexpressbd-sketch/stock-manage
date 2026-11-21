// ব্রহ্মপুত্র এক্সপ্রেস — Application types for new tables

// ── Categories ──────────────────────────────────────────────
export type Category = {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  sort_order: number;
  created_at: string;
};

export type CategoryInsert = {
  name: string;
  slug: string;
  icon?: string | null;
  sort_order?: number;
};

// ── Product Variants ────────────────────────────────────────
export type ProductVariant = {
  id: string;
  product_id: string;
  size_label: string;
  price: number;
  stock: number;
  sku: string | null;
  sort_order: number;
  created_at: string;
};

export type ProductVariantInsert = {
  product_id: string;
  size_label: string;
  price: number;
  stock: number;
  sku?: string | null;
  sort_order?: number;
};

// ── Extended Product ────────────────────────────────────────
export type ProductWithCategory = {
  id: string;
  name: string;
  category_id: string | null;
  description: string | null;
  image_url: string | null;
  note: string | null;
  price: number;
  stock: number;
  price_no_kol: number | null;
  stock_no_kol: number;
  created_at: string;
  updated_at: string;
  category?: Category;
  variants?: ProductVariant[];
  imageSrc?: string | null;
  thumbSrc?: string | null;
};

// ── Employees ───────────────────────────────────────────────
export type Employee = {
  id: string;
  employee_id: string;
  name: string;
  phone: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
};

export type EmployeeInsert = {
  employee_id: string;
  name: string;
  phone?: string | null;
};

// ── Orders ──────────────────────────────────────────────────
export type Order = {
  id: string;
  order_number: string;
  employee_id: string;
  customer_name: string;
  village: string | null;
  district: string | null;
  thana: string | null;
  phone: string | null;
  total_amount: number;
  status: "completed" | "cancelled";
  notes: string | null;
  created_at: string;
};

export type OrderInsert = {
  employee_id: string;
  customer_name: string;
  village?: string | null;
  district?: string | null;
  thana?: string | null;
  phone?: string | null;
  total_amount?: number;
  notes?: string | null;
};

export type OrderWithDetails = Order & {
  employee?: Employee;
  items?: OrderItemWithProduct[];
};

// ── Order Items ─────────────────────────────────────────────
export type OrderItem = {
  id: string;
  order_id: string;
  product_id: string;
  variant_id: string;
  quantity: number;
  unit_price: number;
  created_at: string;
};

export type OrderItemInsert = {
  order_id: string;
  product_id: string;
  variant_id: string;
  quantity: number;
  unit_price: number;
};

export type OrderItemWithProduct = OrderItem & {
  product?: ProductWithCategory;
  variant?: ProductVariant;
};

// ── Query Keys ──────────────────────────────────────────────
export const categoriesQueryKey = ["categories"] as const;
export const employeesQueryKey = ["employees"] as const;
export const ordersQueryKey = ["orders"] as const;
export const orderQueryKey = (id: string) => ["orders", id] as const;
export const variantsQueryKey = (productId: string) => ["variants", productId] as const;
