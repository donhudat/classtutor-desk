import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Save, KeyRound, Building2, User, QrCode, Upload, Loader2, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/features/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth, useRole } from "@/features/auth/AuthProvider";
import { toast } from "@/hooks/use-toast";

export default function SettingsPage() {
  const { profile, user, refresh } = useAuth();
  const { isTeacher } = useRole();
  const qc = useQueryClient();

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [pwd, setPwd] = useState("");
  const [pwd2, setPwd2] = useState("");
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name ?? "");
      setPhone(profile.phone ?? "");
    }
  }, [profile]);

  const tenantQ = useQuery({
    queryKey: ["tenant", profile?.tenant_id],
    enabled: !!profile?.tenant_id && isTeacher,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenants")
        .select("id, name, timezone, payment_qr_url, bank_name, bank_account_no, bank_account_name, payment_note")
        .eq("id", profile!.tenant_id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const [tenantName, setTenantName] = useState("");
  const [savingTenant, setSavingTenant] = useState(false);
  useEffect(() => {
    if (tenantQ.data) setTenantName(tenantQ.data.name ?? "");
  }, [tenantQ.data]);

  // Thanh toán / mã QR
  const qrInputRef = useRef<HTMLInputElement>(null);
  const [bankName, setBankName] = useState("");
  const [bankNo, setBankNo] = useState("");
  const [bankOwner, setBankOwner] = useState("");
  const [payNote, setPayNote] = useState("");
  const [qrPath, setQrPath] = useState<string | null>(null);
  const [qrPreview, setQrPreview] = useState<string | null>(null);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [savingPay, setSavingPay] = useState(false);

  useEffect(() => {
    const t = tenantQ.data as any;
    if (!t) return;
    setBankName(t.bank_name ?? "");
    setBankNo(t.bank_account_no ?? "");
    setBankOwner(t.bank_account_name ?? "");
    setPayNote(t.payment_note ?? "");
    setQrPath(t.payment_qr_url ?? null);
  }, [tenantQ.data]);

  useEffect(() => {
    let cancelled = false;
    if (!qrPath) { setQrPreview(null); return; }
    (async () => {
      const { data } = await supabase.storage.from("payment-qr").createSignedUrl(qrPath, 3600);
      if (!cancelled) setQrPreview(data?.signedUrl ?? null);
    })();
    return () => { cancelled = true; };
  }, [qrPath]);

  const uploadQr = async (file: File | undefined) => {
    if (!file || !profile?.tenant_id) return;
    if (!file.type.startsWith("image/")) {
      toast({ title: "Chỉ chấp nhận file ảnh", variant: "destructive" });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: "Ảnh tối đa 5MB", variant: "destructive" });
      return;
    }
    setUploadingQr(true);
    try {
      const ext = (file.name.split(".").pop() ?? "png").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `${profile.tenant_id}/qr-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("payment-qr")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (upErr) throw upErr;
      const { error } = await supabase
        .from("tenants")
        .update({ payment_qr_url: path } as any)
        .eq("id", profile.tenant_id);
      if (error) throw error;
      setQrPath(path);
      qc.invalidateQueries({ queryKey: ["tenant"] });
      qc.invalidateQueries({ queryKey: ["tenant-receipt"] });
      toast({ title: "Đã tải lên mã QR" });
    } catch (e: any) {
      toast({ title: "Lỗi tải ảnh", description: e.message, variant: "destructive" });
    } finally {
      setUploadingQr(false);
      if (qrInputRef.current) qrInputRef.current.value = "";
    }
  };

  const removeQr = async () => {
    if (!profile?.tenant_id || !qrPath) return;
    try {
      await supabase.storage.from("payment-qr").remove([qrPath]);
      const { error } = await supabase
        .from("tenants")
        .update({ payment_qr_url: null } as any)
        .eq("id", profile.tenant_id);
      if (error) throw error;
      setQrPath(null);
      qc.invalidateQueries({ queryKey: ["tenant"] });
      qc.invalidateQueries({ queryKey: ["tenant-receipt"] });
      toast({ title: "Đã xoá mã QR" });
    } catch (e: any) {
      toast({ title: "Lỗi", description: e.message, variant: "destructive" });
    }
  };

  const savePaymentInfo = async () => {
    if (!profile?.tenant_id) return;
    setSavingPay(true);
    try {
      const { error } = await supabase
        .from("tenants")
        .update({
          bank_name: bankName || null,
          bank_account_no: bankNo || null,
          bank_account_name: bankOwner || null,
          payment_note: payNote || null,
        } as any)
        .eq("id", profile.tenant_id);
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["tenant"] });
      qc.invalidateQueries({ queryKey: ["tenant-receipt"] });
      toast({ title: "Đã lưu thông tin thanh toán" });
    } catch (e: any) {
      toast({ title: "Lỗi", description: e.message, variant: "destructive" });
    } finally {
      setSavingPay(false);
    }
  };

  const saveProfile = async () => {
    if (!user) return;
    setSavingProfile(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ full_name: fullName, phone: phone || null })
        .eq("id", user.id);
      if (error) throw error;
      toast({ title: "Đã lưu thông tin cá nhân" });
      await refresh();
    } catch (e: any) {
      toast({ title: "Lỗi", description: e.message, variant: "destructive" });
    } finally {
      setSavingProfile(false);
    }
  };

  const saveTenant = async () => {
    if (!profile?.tenant_id) return;
    setSavingTenant(true);
    try {
      const { error } = await supabase
        .from("tenants")
        .update({ name: tenantName })
        .eq("id", profile.tenant_id);
      if (error) throw error;
      toast({ title: "Đã lưu thông tin trung tâm" });
      qc.invalidateQueries({ queryKey: ["tenant"] });
    } catch (e: any) {
      toast({ title: "Lỗi", description: e.message, variant: "destructive" });
    } finally {
      setSavingTenant(false);
    }
  };

  const savePassword = async () => {
    if (pwd.length < 6) {
      toast({ title: "Mật khẩu tối thiểu 6 ký tự", variant: "destructive" });
      return;
    }
    if (pwd !== pwd2) {
      toast({ title: "Hai mật khẩu không khớp", variant: "destructive" });
      return;
    }
    setSavingPwd(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pwd });
      if (error) throw error;
      toast({ title: "Đã đổi mật khẩu" });
      setPwd("");
      setPwd2("");
    } catch (e: any) {
      toast({ title: "Lỗi", description: e.message, variant: "destructive" });
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div>
      <PageHeader title="Cài đặt" description="Quản lý thông tin cá nhân, trung tâm và bảo mật." />

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <User className="h-4 w-4" /> Thông tin cá nhân
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label>Tên đăng nhập</Label>
              <Input value={profile?.login_id ?? ""} disabled />
            </div>
            <div>
              <Label>Email</Label>
              <Input value={profile?.email ?? ""} disabled />
            </div>
            <div>
              <Label>Họ tên</Label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <Label>Số điện thoại</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <Button onClick={saveProfile} disabled={savingProfile}>
              <Save className="mr-2 h-4 w-4" /> Lưu
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4" /> Đổi mật khẩu
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label>Mật khẩu mới</Label>
              <Input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} />
            </div>
            <div>
              <Label>Nhập lại mật khẩu</Label>
              <Input type="password" value={pwd2} onChange={(e) => setPwd2(e.target.value)} />
            </div>
            <Button onClick={savePassword} disabled={savingPwd}>
              <Save className="mr-2 h-4 w-4" /> Đổi mật khẩu
            </Button>
          </CardContent>
        </Card>

        {isTeacher && (
          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="h-4 w-4" /> Trung tâm
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label>Tên trung tâm</Label>
                <Input value={tenantName} onChange={(e) => setTenantName(e.target.value)} />
              </div>
              <div>
                <Label>Múi giờ</Label>
                <Input value={tenantQ.data?.timezone ?? ""} disabled />
              </div>
              <Button onClick={saveTenant} disabled={savingTenant}>
                <Save className="mr-2 h-4 w-4" /> Lưu
              </Button>
            </CardContent>
          </Card>
      )}

      {isTeacher && (
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <QrCode className="h-4 w-4" /> Thanh toán học phí (mã QR &amp; tài khoản)
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-[200px_1fr]">
            <div className="space-y-2">
              {qrPreview ? (
                <img
                  src={qrPreview}
                  alt="Mã QR thanh toán học phí của trung tâm"
                  className="h-44 w-44 rounded-2xl border border-border object-contain p-2"
                />
              ) : (
                <div className="flex h-44 w-44 items-center justify-center rounded-2xl border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
                  Chưa có mã QR
                </div>
              )}
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={uploadingQr} onClick={() => qrInputRef.current?.click()}>
                  {uploadingQr ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Upload className="mr-1 h-4 w-4" />}
                  Tải lên
                </Button>
                {qrPath && (
                  <Button size="sm" variant="ghost" onClick={removeQr}>
                    <Trash2 className="mr-1 h-4 w-4" /> Xoá
                  </Button>
                )}
              </div>
              <input
                ref={qrInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => uploadQr(e.target.files?.[0])}
              />
            </div>
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Ngân hàng</Label>
                  <Input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="VD: Vietcombank" />
                </div>
                <div>
                  <Label>Số tài khoản</Label>
                  <Input value={bankNo} onChange={(e) => setBankNo(e.target.value)} />
                </div>
                <div>
                  <Label>Chủ tài khoản</Label>
                  <Input value={bankOwner} onChange={(e) => setBankOwner(e.target.value)} />
                </div>
                <div>
                  <Label>Ghi chú trên phiếu</Label>
                  <Input value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="VD: Vui lòng nộp trước ngày 10" />
                </div>
              </div>
              <Button onClick={savePaymentInfo} disabled={savingPay}>
                <Save className="mr-2 h-4 w-4" /> Lưu
              </Button>
            </div>
          </CardContent>
        </Card>
        )}
      </div>
    </div>
  );
}
