import { useState } from "react";
import { ShoppingBag, Loader2, Plus, Trash2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-session";
import { productsQueryKey, formatTaka, resolveProductImages } from "@/lib/products";
import { ordersQueryKey } from "@/lib/types";
import { ProductSearchPicker } from "./ProductSearchPicker";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preselectedProduct?: any;
};

type OrderItemRow = {
  productId: string;
  product?: any;
  variantId: string;
  quantity: number;
  unitPrice: number;
};

export function OrderEntryDialog({ open, onOpenChange, preselectedProduct }: Props) {
  const qc = useQueryClient();
  const { session, userName } = useAuthSession();

  // Customer info
  const [customerName, setCustomerName] = useState("");
  const [village, setVillage] = useState("");
  const [thana, setThana] = useState("");
  const [district, setDistrict] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");

  // Selected items
  const [items, setItems] = useState<OrderItemRow[]>([]);

  // Fetch only a small initial batch; full catalog is searched/paginated via ProductSearchPicker
  const { data: products = [] } = useQuery({
    queryKey: ["order-initial-products"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("products")
        .select(
          `
          *,
          variants:product_variants(*)
        `,
        )
        .order("name", { ascending: true })
        .limit(20);
      if (error) throw error;
      return resolveProductImages(data ?? []);
    },
    enabled: open,
  });

  // Initialize preselected product if provided
  const handleOpenInit = () => {
    if (preselectedProduct) {
      const defaultVariant = preselectedProduct.variants?.[0];
      setItems([
        {
          productId: preselectedProduct.id,
          product: preselectedProduct,
          variantId: defaultVariant?.id || "",
          quantity: 1,
          unitPrice: Number(defaultVariant?.price || preselectedProduct.price || 0),
        },
      ]);
    } else {
      setItems([]);
    }
  };

  const addItemRow = () => {
    const firstProd = products[0];
    const firstVar = firstProd?.variants?.[0];
    setItems((prev) => [
      ...prev,
      {
        productId: firstProd?.id || "",
        product: firstProd,
        variantId: firstVar?.id || "",
        quantity: 1,
        unitPrice: Number(firstVar?.price || firstProd?.price || 0),
      },
    ]);
  };

  const removeItemRow = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const updateItemRow = (index: number, patch: Partial<OrderItemRow>) => {
    setItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], ...patch };
      return next;
    });
  };

  const calculateTotal = () => {
    return items.reduce((acc, it) => acc + (it.unitPrice * it.quantity), 0);
  };

  const createOrderMutation = useMutation({
    mutationFn: async () => {
      if (!customerName.trim()) throw new Error("কাস্টমারের নাম লিখুন");
      if (!village.trim()) throw new Error("গ্রাম / এলাকা লিখুন");
      if (!thana.trim()) throw new Error("থানা লিখুন");
      if (!district.trim()) throw new Error("জেলা লিখুন");
      if (!phone.trim()) throw new Error("মোবাইল নম্বর লিখুন");
      if (items.length === 0) throw new Error("কমপক্ষে একটি পণ্য সিলেক্ট করুন");

      // Verify stock availability
      for (const item of items) {
        if (!item.productId) throw new Error("প্রতিটি সারিতে একটি পণ্য নির্বাচন করুন");
        if (item.variantId) {
          const { data: vData } = await (supabase as any)
            .from("product_variants")
            .select("stock, size_label")
            .eq("id", item.variantId)
            .single();
          if (vData && vData.stock < item.quantity) {
            throw new Error(`দুঃখিত, '${vData.size_label}' এর পর্যাপ্ত স্টক নেই (আছে: ${vData.stock}টি)`);
          }
        } else {
          const { data: pData } = await (supabase as any)
            .from("products")
            .select("stock, name")
            .eq("id", item.productId)
            .single();
          if (pData && pData.stock < item.quantity) {
            throw new Error(`দুঃখিত, '${pData.name}' এর পর্যাপ্ত স্টক নেই (আছে: ${pData.stock}টি)`);
          }
        }
      }

      // 1. Create order
      const employeeDbId = session?.employeeDbId;
      if (!employeeDbId && !session?.isAdmin) {
        throw new Error("এমপ্লয়ী আইডি পাওয়া যায়নি, অনুগ্রহ করে পুনরায় লগইন করুন।");
      }

      // If admin and no employeeDbId, find or create admin employee profile or fallback
      let empIdToUse = employeeDbId;
      if (!empIdToUse) {
        // Fetch or create an admin employee entry
        const { data: adminEmp } = await (supabase as any)
          .from("employees")
          .select("id")
          .eq("employee_id", "ADMIN")
          .maybeSingle();

        if (adminEmp) {
          empIdToUse = adminEmp.id;
        } else {
          const { data: newAdminEmp } = await (supabase as any)
            .from("employees")
            .insert({ employee_id: "ADMIN", name: userName || "Admin", status: "approved" })
            .select("id")
            .single();
          empIdToUse = newAdminEmp?.id;
        }
      }

      const orderPayload = {
        employee_id: empIdToUse,
        customer_name: customerName.trim(),
        village: village.trim() || null,
        thana: thana.trim() || null,
        district: district.trim() || null,
        phone: phone.trim() || null,
        total_amount: calculateTotal(),
        status: "completed",
        notes: notes.trim() || null,
      };

      const { data: createdOrder, error: orderErr } = await (supabase as any)
        .from("orders")
        .insert(orderPayload)
        .select("id, order_number")
        .single();

      if (orderErr) throw orderErr;

      // 2. Insert order items & deduct stock
      for (const item of items) {
        const itemPayload = {
          order_id: createdOrder.id,
          product_id: item.productId,
          variant_id: item.variantId || null,
          quantity: item.quantity,
          unit_price: item.unitPrice,
        };

        const { error: itemErr } = await (supabase as any)
          .from("order_items")
          .insert(itemPayload);
        if (itemErr) throw itemErr;

        // Deduct variant stock or base product stock, and keep products.stock synced
        if (item.variantId) {
          const { data: vCurrent } = await (supabase as any)
            .from("product_variants")
            .select("stock")
            .eq("id", item.variantId)
            .single();

          if (vCurrent) {
            const newVarStock = Math.max(0, Number(vCurrent.stock || 0) - item.quantity);
            const { error: varErr } = await (supabase as any)
              .from("product_variants")
              .update({ stock: newVarStock })
              .eq("id", item.variantId);
            if (varErr) throw varErr;
          }

          if (item.productId) {
            const { data: allVars } = await (supabase as any)
              .from("product_variants")
              .select("stock")
              .eq("product_id", item.productId);
            if (allVars && allVars.length > 0) {
              const totalVarStock = allVars.reduce(
                (sum: number, v: any) => sum + Number(v.stock || 0),
                0,
              );
              const { error: prodSyncErr } = await (supabase as any)
                .from("products")
                .update({ stock: totalVarStock })
                .eq("id", item.productId);
              if (prodSyncErr) throw prodSyncErr;
            }
          }
        } else if (item.productId) {
          const { data: pCurrent } = await (supabase as any)
            .from("products")
            .select("stock")
            .eq("id", item.productId)
            .single();

          if (pCurrent) {
            const { error: prodErr } = await (supabase as any)
              .from("products")
              .update({ stock: Math.max(0, Number(pCurrent.stock || 0) - item.quantity) })
              .eq("id", item.productId);
            if (prodErr) throw prodErr;
          }
        }
      }

      return createdOrder;
    },
    onSuccess: (res) => {
      toast.success(`অর্ডার সম্পন্ন হয়েছে! (নং: ${res.order_number})`, {
        icon: <CheckCircle2 className="text-emerald-500" />,
      });
      // Invalidate relevant caches
      qc.invalidateQueries({ queryKey: productsQueryKey });
      qc.invalidateQueries({ queryKey: ordersQueryKey });
      qc.invalidateQueries({ queryKey: ["order-product-picker"] });
      qc.invalidateQueries({ queryKey: ["order-initial-products"] });
      // Reset form
      setCustomerName("");
      setVillage("");
      setThana("");
      setDistrict("");
      setPhone("");
      setNotes("");
      setItems([]);
      onOpenChange(false);
    },
    onError: (err: any) => {
      toast.error(err.message || "অর্ডার সেভ করা যায়নি");
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) handleOpenInit();
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-h-[92vh] overflow-y-auto overflow-x-hidden sm:max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-xl text-primary">
            <ShoppingBag className="size-5" />
            নতুন অর্ডার এন্ট্রি
          </DialogTitle>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            createOrderMutation.mutate();
          }}
          className="space-y-4"
        >
          {/* Customer info */}
          <div className="space-y-3 bg-muted/30 p-3 rounded-xl border">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              কাস্টমারের ঠিকানা ও তথ্য
            </p>

            <div className="space-y-1">
              <Label className="text-xs">কাস্টমারের নাম *</Label>
              <Input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="নাম লিখুন"
                className="h-10"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">গ্রাম / এলাকা *</Label>
                <Input
                  required
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  placeholder="গ্রাম"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">থানা *</Label>
                <Input
                  required
                  value={thana}
                  onChange={(e) => setThana(e.target.value)}
                  placeholder="থানা"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">জেলা *</Label>
                <Input
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="জেলা"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">মোবাইল নম্বর *</Label>
              <Input
                required
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="h-9 text-xs"
              />
            </div>
          </div>

          {/* Selected Products */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                অর্ডারের পণ্যসমূহ
              </Label>
              <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={addItemRow}>
                <Plus className="size-3.5 mr-1" /> পণ্য যোগ
              </Button>
            </div>

            {items.length === 0 ? (
              <div className="text-center py-4 border-2 border-dashed rounded-xl text-xs text-muted-foreground">
                কোনো পণ্য যোগ করা হয়নি। উপরে "পণ্য যোগ" চাপুন।
              </div>
            ) : (
              <div className="space-y-2.5">
                {items.map((item, idx) => {
                  const selProd = item.product || products.find((p) => p.id === item.productId);
                  const availableVariants = selProd?.variants || [];

                  return (
                    <div key={idx} className="p-2.5 border rounded-xl bg-card space-y-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {/* Searchable & Scroll-Paginated Product Picker */}
                        <ProductSearchPicker
                          value={item.productId}
                          selectedProduct={selProd}
                          onSelect={(newP) => {
                            const firstV = newP?.variants?.[0];
                            updateItemRow(idx, {
                              productId: newP.id,
                              product: newP,
                              variantId: firstV?.id || "",
                              unitPrice: Number(firstV?.price || newP?.price || 0),
                            });
                          }}
                        />

                        {/* Select Variant/Size */}
                        <select
                          className="w-28 shrink-0 h-9 px-2 text-xs rounded-lg border border-input bg-white"
                          value={item.variantId}
                          onChange={(e) => {
                            const newVId = e.target.value;
                            const vObj = availableVariants.find((v: any) => v.id === newVId);
                            updateItemRow(idx, {
                              variantId: newVId,
                              unitPrice: Number(vObj?.price || selProd?.price || 0),
                            });
                          }}
                        >
                          <option value="">সাইজ/ভ্যারিয়েন্ট</option>
                          {availableVariants.map((v: any) => (
                            <option key={v.id} value={v.id}>
                              {v.size_label} (স্টক: {v.stock})
                            </option>
                          ))}
                        </select>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-9 w-8 text-destructive shrink-0"
                          onClick={() => removeItemRow(idx)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>

                      <div className="flex items-center justify-between text-xs pt-1 border-t">
                        <div className="flex items-center gap-1.5">
                          <span>পরিমাণ:</span>
                          <Input
                            type="number"
                            min={1}
                            className="w-16 h-7 text-center text-xs"
                            value={item.quantity}
                            onChange={(e) => {
                              const q = parseInt(e.target.value) || 1;
                              updateItemRow(idx, { quantity: q });
                            }}
                          />
                        </div>
                        <span className="font-semibold text-primary">
                          উপমোট: {formatTaka(item.unitPrice * item.quantity)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Total & Action */}
          <div className="border-t pt-3 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">মোট বিল:</p>
              <p className="font-display text-xl font-bold text-primary">
                {formatTaka(calculateTotal())}
              </p>
            </div>

            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                বাতিল
              </Button>
              <Button
                type="submit"
                disabled={createOrderMutation.isPending || items.length === 0}
              >
                {createOrderMutation.isPending && <Loader2 className="size-4 animate-spin mr-1" />}
                অর্ডার নিশ্চিত করুন
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
