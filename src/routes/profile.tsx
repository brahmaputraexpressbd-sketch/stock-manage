import { useEffect, useRef, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Camera,
  FileText,
  Heart,
  LogOut,
  MapPin,
  Phone,
  Save,
  Settings,
  ShieldCheck,
  Trash2,
  TrendingUp,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession, logout } from "@/lib/auth-session";
import { useFavorites } from "@/lib/favorites";
import { useUserProfile } from "@/lib/profile";
import { formatNumber } from "@/lib/products";
import { ordersQueryKey } from "@/lib/types";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "আমার প্রোফাইল — Brahmaputra Lifestyle" },
      { name: "description", content: "ব্যবহারকারীর প্রোফাইল, ছবি ও তথ্য আপডেট করুন।" },
    ],
  }),
  component: ProfilePage,
});

function resizeAvatarToDataUrl(file: File, maxSize = 320): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas not supported"));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = () => reject(new Error("Invalid image"));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

function ProfilePage() {
  const navigate = useNavigate();
  const { session, isAdmin, userName } = useAuthSession();
  const { profile, saveProfile } = useUserProfile();
  const { favoriteCount } = useFavorites();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [phone, setPhone] = useState(profile.phone);
  const [address, setAddress] = useState(profile.address);
  const [bio, setBio] = useState(profile.bio);
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(profile.avatarDataUrl);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setPhone(profile.phone);
    setAddress(profile.address);
    setBio(profile.bio);
    setAvatarDataUrl(profile.avatarDataUrl);
  }, [profile]);

  const { data: orderStats } = useQuery({
    queryKey: [...ordersQueryKey, "profile-stats", isAdmin ? "all" : session?.employeeDbId ?? "none"],
    queryFn: async () => {
      if (!isAdmin && !session?.employeeDbId) {
        return { totalCount: 0, todayCount: 0 };
      }

      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const endOfToday = new Date(startOfToday);
      endOfToday.setDate(endOfToday.getDate() + 1);

      let totalQuery = (supabase as any)
        .from("orders")
        .select("id", { count: "exact", head: true })
        .neq("status", "cancelled");

      let todayQuery = (supabase as any)
        .from("orders")
        .select("id", { count: "exact", head: true })
        .neq("status", "cancelled")
        .gte("created_at", startOfToday.toISOString())
        .lt("created_at", endOfToday.toISOString());

      if (!isAdmin && session?.employeeDbId) {
        totalQuery = totalQuery.eq("employee_id", session.employeeDbId);
        todayQuery = todayQuery.eq("employee_id", session.employeeDbId);
      }

      const [totalRes, todayRes] = await Promise.all([totalQuery, todayQuery]);
      return {
        totalCount: totalRes.error ? 0 : (totalRes.count ?? 0),
        todayCount: todayRes.error ? 0 : (todayRes.count ?? 0),
      };
    },
  });

  const totalOrdersCount = orderStats?.totalCount ?? 0;
  const todayOrdersCount = orderStats?.todayCount ?? 0;

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeAvatarToDataUrl(file);
      setAvatarDataUrl(dataUrl);
      saveProfile({
        displayName: displayName.trim() || userName || "ব্যবহারকারী",
        phone: phone.trim(),
        address: address.trim(),
        bio: bio.trim(),
        avatarDataUrl: dataUrl,
      });
      toast.success("প্রোফাইল ছবি আপডেট হয়েছে!");
    } catch {
      toast.error("ছবিটি আপলোড করা যায়নি, অন্য ছবি চেষ্টা করুন");
    } finally {
      e.target.value = "";
    }
  };

  const handleRemovePhoto = () => {
    setAvatarDataUrl(null);
    saveProfile({
      displayName: displayName.trim() || userName || "ব্যবহারকারী",
      phone: phone.trim(),
      address: address.trim(),
      bio: bio.trim(),
      avatarDataUrl: null,
    });
    toast.info("প্রোফাইল ছবি সরানো হয়েছে");
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveProfile({
      displayName: displayName.trim() || userName || "ব্যবহারকারী",
      phone: phone.trim(),
      address: address.trim(),
      bio: bio.trim(),
      avatarDataUrl,
    });
    toast.success("প্রোফাইল তথ্য সংরক্ষণ করা হয়েছে!");
  };

  return (
    <div className="mx-auto min-h-screen max-w-md bg-[#F7F5EE] text-slate-800 pb-12 shadow-2xl font-sans">
      {/* Top Bar */}
      <header
        className="sticky top-0 z-30 bg-[#0B462B] px-4 py-3 text-white shadow-md flex items-center justify-between"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
      >
        <button
          type="button"
          onClick={() => navigate({ to: "/" })}
          className="rounded-full p-1.5 hover:bg-white/10 transition"
          aria-label="হোমে ফিরে যান"
        >
          <ArrowLeft className="size-5 text-white" />
        </button>
        <h1 className="font-display text-lg font-bold tracking-tight">আমার প্রোফাইল</h1>
        <button
          type="button"
          onClick={() => logout()}
          className="rounded-full p-1.5 text-rose-200 hover:bg-white/10 hover:text-white transition"
          title="লগআউট"
          aria-label="লগআউট"
        >
          <LogOut className="size-5" />
        </button>
      </header>

      <div className="p-4 space-y-4">
        {/* Hero Profile Card */}
        <section className="rounded-3xl border border-[#EAE6DA] bg-white overflow-hidden shadow-card">
          <div className="h-20 bg-gradient-to-r from-[#0B462B] via-[#135F3B] to-[#1D6E47]" />
          <div className="px-4 pb-5 -mt-11 flex flex-col items-center text-center">
            <div className="relative">
              <div className="size-24 rounded-full border-4 border-white bg-[#E6ECE6] shadow-md overflow-hidden flex items-center justify-center">
                {avatarDataUrl ? (
                  <img
                    src={avatarDataUrl}
                    alt={displayName}
                    className="size-full object-cover"
                  />
                ) : (
                  <span className="text-4xl" aria-hidden="true">
                    🌿
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-0 right-0 flex size-8 items-center justify-center rounded-full bg-[#0B462B] text-white shadow-md ring-2 ring-white hover:bg-[#135F3B] transition"
                title="ছবি পরিবর্তন করুন"
                aria-label="ছবি পরিবর্তন করুন"
              >
                <Camera className="size-4" />
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="hidden"
              />
            </div>

            <h2 className="mt-2.5 text-xl font-bold text-slate-900">
              {profile.displayName}
            </h2>

            <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0B462B]/10 px-3 py-0.5 text-xs font-semibold text-[#0B462B]">
                <ShieldCheck className="size-3.5" />
                {isAdmin ? "অ্যাডমিন" : "এমপ্লয়ী"}
              </span>
              {session?.employeeCode && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                  কোড: {session.employeeCode}
                </span>
              )}
            </div>

            {profile.bio && (
              <p className="mt-2 text-xs text-slate-500 max-w-xs">{profile.bio}</p>
            )}

            <div className="mt-3 flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 rounded-full text-xs border-[#E5E1D5] gap-1.5"
              >
                <Camera className="size-3.5 text-[#0B462B]" />
                ছবি পরিবর্তন
              </Button>
              {avatarDataUrl && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRemovePhoto}
                  className="h-8 rounded-full text-xs border-rose-200 text-rose-600 hover:bg-rose-50 gap-1"
                >
                  <Trash2 className="size-3.5" />
                  মুছুন
                </Button>
              )}
            </div>
          </div>
        </section>

        {/* Quick Stats */}
        <section className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-2xl border border-[#EAE6DA] bg-white p-3 shadow-card">
            <p className="text-[11px] font-medium text-slate-500">আজকের অর্ডার</p>
            <p className="mt-0.5 text-lg font-bold text-[#0B462B] tabular-nums">
              {formatNumber(todayOrdersCount)}টি
            </p>
          </div>
          <div className="rounded-2xl border border-[#EAE6DA] bg-white p-3 shadow-card">
            <p className="text-[11px] font-medium text-slate-500">মোট অর্ডার</p>
            <p className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
              {formatNumber(totalOrdersCount)}টি
            </p>
          </div>
          <Link
            to="/"
            search={{ q: "", cat: "all", page: 1 }}
            className="rounded-2xl border border-[#EAE6DA] bg-white p-3 shadow-card hover:border-rose-300 transition"
          >
            <p className="text-[11px] font-medium text-slate-500">প্রিয় পণ্য</p>
            <p className="mt-0.5 text-lg font-bold text-rose-600 tabular-nums flex items-center justify-center gap-1">
              <Heart className="size-4 fill-rose-500 text-rose-500" />
              {formatNumber(favoriteCount)}
            </p>
          </Link>
        </section>

        {/* Edit Profile Form */}
        <section className="rounded-2xl border border-[#EAE6DA] bg-white p-4 shadow-card">
          <h3 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-2.5 mb-3 flex items-center gap-2">
            <User className="size-4 text-[#0B462B]" />
            ব্যক্তিগত তথ্য আপডেট করুন
          </h3>

          <form onSubmit={handleSave} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="prof-name" className="text-xs font-semibold text-slate-600">
                আপনার নাম
              </Label>
              <Input
                id="prof-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="আপনার নাম লিখুন"
                className="h-10 rounded-xl bg-[#F7F5EE]/50 border-[#E5E1D5]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-phone" className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                <Phone className="size-3.5 text-slate-400" />
                মোবাইল নম্বর
              </Label>
              <Input
                id="prof-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="h-10 rounded-xl bg-[#F7F5EE]/50 border-[#E5E1D5]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-address" className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                <MapPin className="size-3.5 text-slate-400" />
                ঠিকানা
              </Label>
              <Input
                id="prof-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="আপনার ঠিকানা"
                className="h-10 rounded-xl bg-[#F7F5EE]/50 border-[#E5E1D5]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-bio" className="text-xs font-semibold text-slate-600">
                পদবি / পরিচিতি
              </Label>
              <Textarea
                id="prof-bio"
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="যেমন: সেলস ও স্টক ম্যানেজার"
                className="rounded-xl bg-[#F7F5EE]/50 border-[#E5E1D5] resize-none text-sm"
              />
            </div>

            <Button
              type="submit"
              className="w-full h-10 rounded-xl bg-[#0B462B] hover:bg-[#135F3B] text-white font-bold text-xs gap-1.5"
            >
              <Save className="size-4" />
              তথ্য সংরক্ষণ করুন
            </Button>
          </form>
        </section>

        {/* Quick Links & Logout */}
        <section className="rounded-2xl border border-[#EAE6DA] bg-white p-3.5 shadow-card space-y-2">
          {isAdmin && (
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate({ to: "/admin" })}
                className="rounded-xl border-[#E5E1D5] text-xs font-semibold gap-1.5"
              >
                <TrendingUp className="size-4 text-[#0B462B]" />
                অ্যাডমিন ড্যাশবোর্ড
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate({ to: "/admin/settings" })}
                className="rounded-xl border-[#E5E1D5] text-xs font-semibold gap-1.5"
              >
                <Settings className="size-4 text-[#0B462B]" />
                সেটিংস
              </Button>
            </div>
          )}

          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate({ to: "/admin/orders" })}
              className="w-full rounded-xl border-[#E5E1D5] text-xs font-semibold gap-1.5"
            >
              <FileText className="size-4 text-[#0B462B]" />
              সব অর্ডার দেখুন
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            onClick={() => logout()}
            className="w-full rounded-xl border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700 text-xs font-bold gap-1.5"
          >
            <LogOut className="size-4" />
            লগআউট
          </Button>
        </section>
      </div>
    </div>
  );
}
