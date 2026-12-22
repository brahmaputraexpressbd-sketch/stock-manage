import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UserCheck, UserX, Clock, Plus, Loader2, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { employeesQueryKey, type Employee } from "@/lib/types";
import { formatNumber } from "@/lib/products";

export const Route = createFileRoute("/admin/employees")({
  component: EmployeesPage,
});

const PAGE_SIZE = 20;

function EmployeesPage() {
  const qc = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [empId, setEmpId] = useState("");
  const [empName, setEmpName] = useState("");
  const [empPhone, setEmpPhone] = useState("");
  const [activeTab, setActiveTab] = useState("approved");
  const [page, setPage] = useState(1);

  const { data: employees = [], isLoading } = useQuery({
    queryKey: employeesQueryKey,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("employees")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Employee[];
    },
  });

  const pending = employees.filter((e) => e.status === "pending");
  const approved = employees.filter((e) => e.status === "approved");
  const rejected = employees.filter((e) => e.status === "rejected");

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await (supabase as any)
        .from("employees")
        .update({ status })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, { status }) => {
      toast.success(status === "approved" ? "অ্যাপ্রুভ হয়েছে" : "রিজেক্ট হয়েছে");
      qc.invalidateQueries({ queryKey: employeesQueryKey });
    },
    onError: () => toast.error("আপডেট হয়নি"),
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      const id = empId.trim().toUpperCase();
      const name = empName.trim();
      if (!id || !name) throw new Error("আইডি ও নাম দিন");
      const { error } = await (supabase as any)
        .from("employees")
        .insert({
          employee_id: id,
          name,
          phone: empPhone.trim() || null,
          status: "approved",
        });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("এমপ্লয়ী যোগ হয়েছে (অটো অ্যাপ্রুভড)");
      qc.invalidateQueries({ queryKey: employeesQueryKey });
      setAddOpen(false);
      setEmpId("");
      setEmpName("");
      setEmpPhone("");
    },
    onError: (e: any) => toast.error(e.message || "যোগ করা যায়নি"),
  });

  const renderEmployee = (emp: Employee) => (
    <Card key={emp.id} className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="font-semibold truncate">{emp.name}</p>
        <p className="text-xs text-muted-foreground">
          আইডি: {emp.employee_id}
          {emp.phone && ` · ফোন: ${emp.phone}`}
        </p>
        <p className="text-[11px] text-muted-foreground">
          {new Date(emp.created_at).toLocaleDateString("bn-BD")}
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {emp.status === "pending" && (
          <>
            <Button
              size="sm"
              className="h-8 gap-1 bg-emerald-600 hover:bg-emerald-700"
              onClick={() => statusMutation.mutate({ id: emp.id, status: "approved" })}
              disabled={statusMutation.isPending}
            >
              <UserCheck className="size-3.5" /> অ্যাপ্রুভ
            </Button>
            <Button
              size="sm"
              variant="destructive"
              className="h-8 gap-1"
              onClick={() => statusMutation.mutate({ id: emp.id, status: "rejected" })}
              disabled={statusMutation.isPending}
            >
              <UserX className="size-3.5" /> রিজেক্ট
            </Button>
          </>
        )}
        {emp.status === "approved" && (
          <Badge className="bg-emerald-100 text-emerald-700">অ্যাপ্রুভড</Badge>
        )}
        {emp.status === "rejected" && (
          <Badge variant="destructive">রিজেক্টেড</Badge>
        )}
      </div>
    </Card>
  );

  const renderPaginatedList = (list: Employee[], emptyText: string) => {
    if (list.length === 0) {
      return <p className="text-center text-sm text-muted-foreground py-8">{emptyText}</p>;
    }
    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const items = list.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

    return (
      <div className="space-y-3">
        <div className="space-y-2">{items.map(renderEmployee)}</div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => {
                setPage((p) => Math.max(1, p - 1));
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              <ChevronLeft className="size-4 mr-1" />
              আগের পাতা
            </Button>
            <span className="text-xs font-semibold text-muted-foreground tabular-nums">
              পৃষ্ঠা {formatNumber(safePage)} / {formatNumber(totalPages)}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => {
                setPage((p) => Math.min(totalPages, p + 1));
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              পরের পাতা
              <ChevronRight className="size-4 ml-1" />
            </Button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">এমপ্লয়ী ম্যানেজমেন্ট</h1>
          <p className="text-sm text-muted-foreground">
            মোট: {formatNumber(employees.length)} · পেন্ডিং: {formatNumber(pending.length)}
          </p>
        </div>
        <Button onClick={() => setAddOpen(true)} size="sm">
          <Plus className="size-4" /> নতুন এমপ্লয়ী
        </Button>
      </div>

      {/* Pending alert */}
      {pending.length > 0 && (
        <Card className="border-warning/50 bg-warning/10 p-4">
          <div className="flex items-center gap-2 mb-3">
            <Clock className="size-5 text-warning-foreground" />
            <span className="text-sm font-semibold text-warning-foreground">
              {pending.length}টি রিকোয়েস্ট পেন্ডিং
            </span>
          </div>
          <div className="space-y-2">
            {pending.map(renderEmployee)}
          </div>
        </Card>
      )}

      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          setActiveTab(val);
          setPage(1);
        }}
      >
        <TabsList>
          <TabsTrigger value="approved">অ্যাপ্রুভড ({approved.length})</TabsTrigger>
          <TabsTrigger value="rejected">রিজেক্টেড ({rejected.length})</TabsTrigger>
          <TabsTrigger value="all">সব ({employees.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="approved" className="space-y-2 mt-3">
          {isLoading ? (
            [1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)
          ) : (
            renderPaginatedList(approved, "কোনো অ্যাপ্রুভড এমপ্লয়ী নেই")
          )}
        </TabsContent>

        <TabsContent value="rejected" className="space-y-2 mt-3">
          {renderPaginatedList(rejected, "কোনো রিজেক্টেড এমপ্লয়ী নেই")}
        </TabsContent>

        <TabsContent value="all" className="space-y-2 mt-3">
          {renderPaginatedList(employees, "কোনো এমপ্লয়ী নেই")}
        </TabsContent>
      </Tabs>

      {/* Add employee dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="rounded-2xl sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>নতুন এমপ্লয়ী যোগ করুন</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label className="text-sm font-medium">আইডি কোড</label>
              <Input
                autoFocus
                value={empId}
                onChange={(e) => setEmpId(e.target.value.toUpperCase())}
                placeholder="যেমন: EMP001"
                className="h-11"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">নাম</label>
              <Input
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                placeholder="এমপ্লয়ীর পুরো নাম"
                className="h-11"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">ফোন (ঐচ্ছিক)</label>
              <Input
                value={empPhone}
                onChange={(e) => setEmpPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="h-11"
              />
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                বাতিল
              </Button>
              <Button type="submit" disabled={addMutation.isPending}>
                {addMutation.isPending && <Loader2 className="animate-spin" />}
                যোগ করুন
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
