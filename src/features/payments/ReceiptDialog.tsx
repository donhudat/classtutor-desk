import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatVND, formatDate } from "@/lib/format";
import { useAuth } from "@/features/auth/AuthProvider";

export type ReceiptData = {
  id: number;
  month: string;
  studentName: string;
  className: string;
  subject?: string | null;
  sessionCount: number;
  attendedCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  pricePerSession: number;
  totalAmount: number;
  paidAmount: number;
  note?: string | null;
};

function monthLabel(iso: string) {
  const d = new Date(iso);
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

export function ReceiptDialog({
  data,
  onClose,
}: {
  data: ReceiptData | null;
  onClose: () => void;
}) {
  const { profile } = useAuth();
  const [qrUrl, setQrUrl] = useState<string | null>(null);

  const tenantQ = useQuery({
    queryKey: ["tenant-receipt", profile?.tenant_id],
    enabled: !!profile?.tenant_id && !!data,
    queryFn: async () => {
      const { data: t, error } = await supabase
        .from("tenants")
        .select("name, payment_qr_url, bank_name, bank_account_no, bank_account_name, payment_note")
        .eq("id", profile!.tenant_id)
        .maybeSingle();
      if (error) throw error;
      return t;
    },
  });

  useEffect(() => {
    let cancelled = false;
    const path = tenantQ.data?.payment_qr_url;
    if (!path) {
      setQrUrl(null);
      return;
    }
    (async () => {
      const { data: signed } = await supabase.storage
        .from("payment-qr")
        .createSignedUrl(path, 3600);
      if (!cancelled) setQrUrl(signed?.signedUrl ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [tenantQ.data?.payment_qr_url]);

  if (!data) return null;
  const t = tenantQ.data;
  const remaining = Math.max(0, data.totalAmount - data.paidAmount);
  const billed = data.attendedCount + data.lateCount;

  const print = () => {
    const html = `<!doctype html><html><head><meta charset="utf-8" />
<title>Phieu hoc phi</title>
<style>
 *{box-sizing:border-box} body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:0;padding:24px}
 .sheet{max-width:720px;margin:0 auto;border:1px solid #dbeafe;border-radius:16px;padding:28px}
 h1{font-size:20px;margin:0 0 4px} .muted{color:#64748b;font-size:12px}
 table{width:100%;border-collapse:collapse;margin-top:16px;font-size:13px}
 th,td{border:1px solid #e2e8f0;padding:8px 10px;text-align:left}
 th{background:#eff6ff}
 .right{text-align:right} .total{font-size:16px;font-weight:700}
 .pay{display:flex;gap:20px;margin-top:20px;align-items:flex-start}
 .qr{width:170px;height:170px;object-fit:contain;border:1px solid #e2e8f0;border-radius:12px;padding:6px}
 .sign{margin-top:36px;display:flex;justify-content:flex-end;text-align:center;font-size:13px}
</style></head><body><div class="sheet">
 <h1>PHIẾU HỌC PHÍ</h1>
 <div class="muted">${t?.name ?? ""} — Tháng ${monthLabel(data.month)}</div>
 <table>
  <tr><th style="width:35%">Học sinh</th><td>${data.studentName}</td></tr>
  <tr><th>Lớp</th><td>${data.className}${data.subject ? " — " + data.subject : ""}</td></tr>
  <tr><th>Số buổi trong tháng</th><td>${data.sessionCount}</td></tr>
  <tr><th>Buổi tính phí (có mặt + muộn)</th><td>${billed} (vắng ${data.absentCount}, có phép ${data.excusedCount})</td></tr>
  <tr><th>Đơn giá / buổi</th><td>${formatVND(data.pricePerSession)}</td></tr>
  <tr><th>Tổng học phí</th><td class="total">${formatVND(data.totalAmount)}</td></tr>
  <tr><th>Đã thanh toán</th><td>${formatVND(data.paidAmount)}</td></tr>
  <tr><th>Còn phải nộp</th><td class="total">${formatVND(remaining)}</td></tr>
  ${data.note ? `<tr><th>Ghi chú</th><td>${data.note}</td></tr>` : ""}
 </table>
 <div class="pay">
  ${qrUrl ? `<img class="qr" src="${qrUrl}" alt="QR thanh toán" />` : ""}
  <div class="muted" style="font-size:13px;color:#0f172a">
   <div style="font-weight:600;margin-bottom:6px">Thông tin chuyển khoản</div>
   ${t?.bank_name ? `<div>Ngân hàng: ${t.bank_name}</div>` : ""}
   ${t?.bank_account_no ? `<div>Số tài khoản: ${t.bank_account_no}</div>` : ""}
   ${t?.bank_account_name ? `<div>Chủ tài khoản: ${t.bank_account_name}</div>` : ""}
   <div>Nội dung: HP ${monthLabel(data.month)} ${data.studentName}</div>
   ${t?.payment_note ? `<div class="muted" style="margin-top:6px">${t.payment_note}</div>` : ""}
  </div>
 </div>
 <div class="sign"><div>Người thu tiền<br/><span class="muted">(Ký, ghi rõ họ tên)</span></div></div>
 <div class="muted" style="margin-top:24px">Ngày in: ${formatDate(new Date())}</div>
</div>
<script>window.onload=function(){setTimeout(function(){window.print()},300)}</script>
</body></html>`;
    const w = window.open("", "_blank", "width=820,height=900");
    if (!w) return;
    w.document.write(html);
    w.document.close();
  };

  return (
    <Dialog open={!!data} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Phiếu học phí — Tháng {monthLabel(data.month)}</DialogTitle>
        </DialogHeader>

        <div className="space-y-2 rounded-2xl border border-border bg-muted/30 p-4 text-sm">
          <div className="flex justify-between"><span className="text-muted-foreground">Học sinh</span><span className="font-medium">{data.studentName}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Lớp</span><span>{data.className}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Buổi tính phí</span><span>{billed} / {data.sessionCount}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Đơn giá</span><span>{formatVND(data.pricePerSession)}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Tổng</span><span className="font-semibold">{formatVND(data.totalAmount)}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Đã trả</span><span>{formatVND(data.paidAmount)}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Còn lại</span><span className="font-semibold text-destructive">{formatVND(remaining)}</span></div>
        </div>

        <div className="flex items-start gap-4">
          {qrUrl ? (
            <img src={qrUrl} alt="Mã QR thanh toán học phí" className="h-32 w-32 rounded-xl border border-border object-contain p-1" />
          ) : (
            <div className="flex h-32 w-32 items-center justify-center rounded-xl border border-dashed border-border p-2 text-center text-[11px] text-muted-foreground">
              Chưa có mã QR. Tải lên ở trang Cài đặt.
            </div>
          )}
          <div className="text-xs text-muted-foreground">
            {t?.bank_name && <div>Ngân hàng: {t.bank_name}</div>}
            {t?.bank_account_no && <div>STK: {t.bank_account_no}</div>}
            {t?.bank_account_name && <div>Chủ TK: {t.bank_account_name}</div>}
            <div>Nội dung: HP {monthLabel(data.month)} {data.studentName}</div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Đóng</Button>
          <Button onClick={print}><Printer className="mr-2 h-4 w-4" /> In / Lưu PDF</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}