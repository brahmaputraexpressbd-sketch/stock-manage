import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Loader2, GripVertical } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { categoriesQueryKey, type Category } from "@/lib/types";

export const Route = createFileRoute("/admin/categories")({
  component: CategoriesPage,
});

function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\u0980-\u09FFa-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .trim() || `cat-${Date.now()}`;
}

function CategoriesPage() {
  const qc = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("");

  const { data: categories = [], isLoading } = useQuery({
    queryKey: categoriesQueryKey,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("categories")
        .select("*")
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Category[];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const trimmed = name.trim();
      if (!trimmed) throw new Error("নাম দিন");
      const payload = {
        name: trimmed,
        slug: editing ? editing.slug : slugify(trimmed),
        icon: icon.trim() || null,
        sort_order: editing ? editing.sort_order : categories.length,
      };
      const { error } = editing
        ? await (supabase as any).from("categories").update(payload).eq("id", editing.id)
        : await (supabase as any).from("categories").insert(payload);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(editing ? "আপডেট হয়েছে" : "ক্যাটাগরি যোগ হয়েছে");
      qc.invalidateQueries({ queryKey: categoriesQueryKey });
      closeDialog();
    },
    onError: (e: any) => toast.error(e.message || "সেভ হয়নি"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from("categories").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("মুছে ফেলা হয়েছে");
      qc.invalidateQueries({ queryKey: categoriesQueryKey });
      setDeleting(null);
    },
    onError: () => toast.error("মোছা যায়নি"),
  });

  const openNew = () => {
    setEditing(null);
    setName("");
    setIcon("");
    setDialogOpen(true);
  };

  const openEdit = (c: Category) => {
    setEditing(c);
    setName(c.name);
    setIcon(c.icon ?? "");
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setEditing(null);
  };

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">ক্যাটাগরি ম্যানেজমেন্ট</h1>
          <p className="text-sm text-muted-foreground">পণ্যের ক্যাটাগরি যোগ ও ম্যানেজ করুন</p>
        </div>
        <Button onClick={openNew} size="sm">
          <Plus className="size-4" /> নতুন ক্যাটাগরি
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : categories.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          এখনো কোনো ক্যাটাগরি নেই। উপরে "নতুন ক্যাটাগরি" বাটন চাপুন।
        </Card>
      ) : (
        <div className="space-y-2">
          {categories.map((c, i) => (
            <Card
              key={c.id}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <GripVertical className="size-4 text-muted-foreground/40 shrink-0" />
                <span className="text-xl">{c.icon || "📦"}</span>
                <div className="min-w-0">
                  <p className="font-semibold truncate">{c.name}</p>
                  <p className="text-xs text-muted-foreground">{c.slug}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Badge variant="secondary" className="text-xs">
                  #{i + 1}
                </Badge>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => openEdit(c)}
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setDeleting(c)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Add/Edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={(o) => !saveMutation.isPending && (o ? null : closeDialog())}>
        <DialogContent className="rounded-2xl sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{editing ? "ক্যাটাগরি এডিট" : "নতুন ক্যাটাগরি"}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label className="text-sm font-medium">ক্যাটাগরির নাম</label>
              <Input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="যেমন: শাড়ি, থ্রি-পিস"
                className="h-11"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">আইকন (ইমোজি)</label>
              <Input
                value={icon}
                onChange={(e) => setIcon(e.target.value)}
                placeholder="যেমন: 👗"
                className="h-11"
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={closeDialog}
                disabled={saveMutation.isPending}
              >
                বাতিল
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending && <Loader2 className="animate-spin" />}
                {editing ? "আপডেট" : "সেভ"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>ক্যাটাগরি মুছবেন?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleting?.name}" মুছে ফেললে এই ক্যাটাগরির পণ্যগুলো ক্যাটাগরিবিহীন হয়ে যাবে।
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>না</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                if (deleting) deleteMutation.mutate(deleting.id);
              }}
            >
              {deleteMutation.isPending && <Loader2 className="animate-spin" />}
              হ্যাঁ, মুছুন
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
