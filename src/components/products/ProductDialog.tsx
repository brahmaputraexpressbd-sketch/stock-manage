import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { removeProductImage, uploadProductImage, type Product } from "@/lib/products";
import { useAuthSession } from "@/lib/auth-session";
import { recordActivity } from "@/lib/activity-log";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product | null;
  onSaved: () => void;
};

export function ProductDialog({ open, onOpenChange, product, onSaved }: Props) {
  const { userName } = useAuthSession();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [priceNoKol, setPriceNoKol] = useState("");
  const [stockNoKol, setStockNoKol] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(product?.name ?? "");
    const hasOnlyNoKol =
      product &&
      Number(product.price) === 0 &&
      product.price_no_kol != null &&
      Number(product.price_no_kol) > 0;
    setPrice(product ? (hasOnlyNoKol ? "" : String(product.price)) : "");
    setStock(product ? (hasOnlyNoKol ? "" : String(product.stock)) : "");
    setPriceNoKol(product?.price_no_kol != null ? String(product.price_no_kol) : "");
    setStockNoKol(product && product.price_no_kol != null ? String(product.stock_no_kol) : "");
    setFile(null);
    setPreview(product?.imageSrc ?? null);
    setRemoveImage(false);
  }, [open, product]);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const pickFile = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      toast.error("শুধু ছবি ফাইল দিন");
      return;
    }
    if (f.size > 25 * 1024 * 1024) {
      toast.error("ছবি ২৫ MB এর কম হতে হবে");
      return;
    }
    setFile(f);
    setRemoveImage(false);
  };

  const clearImage = () => {
    setFile(null);
    setPreview(null);
    setRemoveImage(true);
    if (fileRef.current) fileRef.current.value = "";
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    const hasKol = price.trim() !== "";
    const hasNoKol = priceNoKol.trim() !== "";
    const priceNum = Number(price);
    const stockNum = stock.trim() === "" ? 0 : Number(stock);
    const priceNoKolNum = Number(priceNoKol);
    const stockNoKolNum = stockNoKol.trim() === "" ? 0 : Number(stockNoKol);

    let problem: string | null = null;
    if (!trimmed) problem = "বেডশিটের নাম লিখুন";
    else if (trimmed.length > 120) problem = "নাম ১২০ অক্ষরের মধ্যে রাখুন";
    else if (!hasKol && !hasNoKol) problem = "কমপক্ষে কোল সহ বা কোল ছাড়া যেকোনো একটির দাম লিখুন";
    else if (hasKol && (Number.isNaN(priceNum) || priceNum <= 0)) problem = "কোল সহ সঠিক দাম লিখুন";
    else if (hasKol && (!Number.isInteger(stockNum) || stockNum < 0))
      problem = "কোল সহ স্টক পূর্ণ সংখ্যায় লিখুন (০ বা বেশি)";
    else if (!hasKol && stock.trim() !== "" && stockNum > 0)
      problem = "কোল সহ স্টক দিলে কোল সহ দামও লিখুন";
    else if (hasNoKol && (Number.isNaN(priceNoKolNum) || priceNoKolNum <= 0))
      problem = "কোল ছাড়া সঠিক দাম লিখুন";
    else if (hasNoKol && (!Number.isInteger(stockNoKolNum) || stockNoKolNum < 0))
      problem = "কোল ছাড়া স্টক পূর্ণ সংখ্যায় লিখুন (০ বা বেশি)";
    else if (!hasNoKol && stockNoKol.trim() !== "" && stockNoKolNum > 0)
      problem = "কোল ছাড়া স্টক দিলে কোল ছাড়া দামও লিখুন";

    if (problem) {
      toast.error(problem);
      return;
    }

    setSaving(true);
    try {
      let imagePath = product?.image_url ?? null;
      const oldPath = product?.image_url ?? null;
      if (file) {
        try {
          imagePath = await uploadProductImage(file);
        } catch (err) {
          console.error(err);
          toast.error("ছবি আপলোড হয়নি, অন্য ছবি দিয়ে চেষ্টা করুন");
          return;
        }
      } else if (removeImage) imagePath = null;

      const payload = {
        name: trimmed,
        price: hasKol ? priceNum : 0,
        stock: hasKol ? stockNum : 0,
        price_no_kol: hasNoKol ? priceNoKolNum : null,
        stock_no_kol: hasNoKol ? stockNoKolNum : 0,
        image_url: imagePath,
      };
      const { error } = product
        ? await supabase.from("products").update(payload).eq("id", product.id)
        : await supabase.from("products").insert(payload);
      if (error) throw error;

      if (oldPath && oldPath !== imagePath) await removeProductImage(oldPath);

      if (product) {
        await recordActivity(`${userName} edited ${trimmed}`);
      } else {
        await recordActivity(`${userName} added a product: ${trimmed}`);
      }

      toast.success(product ? "আপডেট হয়েছে" : "বেডশিট যোগ হয়েছে");
      onSaved();
      onOpenChange(false);
    } catch (err) {
      console.error(err);
      toast.error("সেভ করা যায়নি, আবার চেষ্টা করুন");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-normal">
            {product ? "বেডশিট এডিট" : "নতুন বেডশিট"}
          </DialogTitle>
          <DialogDescription>
            কোল সহ বা কোল ছাড়া (অথবা দুটোই) যেকোনো একটির দাম ও স্টক দিন। ছবি নিজে থেকেই ছোট হয়ে
            আপলোড হবে।
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={save} className="space-y-4">
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />
            {preview ? (
              <div className="relative overflow-hidden rounded-xl border bg-muted">
                <img
                  src={preview}
                  alt="বেডশিটের ছবি"
                  className="aspect-[4/3] w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 flex justify-between gap-2 p-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => fileRef.current?.click()}
                  >
                    <ImagePlus /> ছবি বদলান
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={clearImage}
                    aria-label="ছবি সরান"
                  >
                    <X />
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-input bg-muted text-muted-foreground transition-colors hover:border-primary hover:text-primary"
              >
                <ImagePlus className="size-8" />
                <span className="font-medium">ছবি আপলোড করুন</span>
                <span className="text-xs">গ্যালারি বা ক্যামেরা থেকে</span>
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="p-name">বেডশিটের নাম</Label>
            <Input
              id="p-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="যেমন: কটন বেডশিট (কিং সাইজ, নীল ফুল)"
              className="h-11 text-base"
              maxLength={120}
            />
          </div>
          <fieldset className="space-y-2 rounded-xl border p-3">
            <legend className="px-1 text-sm font-semibold">কোল সহ</legend>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="p-price">দাম (৳)</Label>
                <Input
                  id="p-price"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="যেমন: ১০৮০"
                  className="h-11 text-base"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-stock">স্টক (পিস)</Label>
                <Input
                  id="p-stock"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step="1"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  placeholder="০"
                  className="h-11 text-base"
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">কোল সহ না থাকলে দাম ফাঁকা রাখুন।</p>
          </fieldset>

          <fieldset className="space-y-2 rounded-xl border p-3">
            <legend className="px-1 text-sm font-semibold">কোল ছাড়া</legend>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="p-price-nk">দাম (৳)</Label>
                <Input
                  id="p-price-nk"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={priceNoKol}
                  onChange={(e) => setPriceNoKol(e.target.value)}
                  placeholder="যেমন: ৯৮০"
                  className="h-11 text-base"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-stock-nk">স্টক (পিস)</Label>
                <Input
                  id="p-stock-nk"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step="1"
                  value={stockNoKol}
                  onChange={(e) => setStockNoKol(e.target.value)}
                  placeholder="০"
                  className="h-11 text-base"
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">কোল ছাড়া না থাকলে দাম ফাঁকা রাখুন।</p>
          </fieldset>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              className="h-11"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              বাতিল
            </Button>
            <Button type="submit" className="h-11 text-base" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              {product ? "আপডেট করুন" : "সেভ করুন"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
