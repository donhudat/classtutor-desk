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
import { formatVND, formatDate, formatDateTime } from "@/lib/format";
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
  studentId: number;
  classId: number;
};

function monthLabel(iso: string) {
  const d = new Date(iso);
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

const ATT_LABEL: Record<string, string> = {
  attended: "Có mặt",
  late: "Đi muộn",
  absent: "Vắng",
  absent_excused: "Có phép",
};

const ATT_TONE: Record<string, string> = {
  attended: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30",
  late: "bg-amber-500/15 text-amber-700 border-amber-500/30",
  absent: "bg-red-500/15 text-red-700 border-red-500/30",
  absent_excused: "bg-sky-500/15 text-sky-700 border-sky-500/30",
};

const SESSION_LABEL: Record<string, string> = {
  completed: "Đã học",
  cancelled: "Đã huỷ",
  scheduled: "Chưa diễn ra",
};

const SESSION_TONE: Record<string, string> = {
  completed: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30",
  cancelled: "bg-red-500/15 text-red-700 border-red-500/30",
  scheduled: "bg-muted text-muted-foreground border-border",
};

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

  const sessionsQ = useQuery({
    queryKey: ["receipt-sessions", data?.studentId, data?.classId, data?.month],
    enabled: !!data && !!data.studentId && !!data.classId && !!data.month,
    queryFn: async () => {
      const d = new Date(data!.month);
      const nextIso = new Date(d.getFullYear(), d.getMonth() + 1, 1).toISOString().slice(0, 10);
      const { data: sessions, error } = await supabase
        .from("class_sessions")
        .select("id, starts_at, ends_at, status")
        .eq("class_id", data!.classId)
        .gte("starts_at", data!.month)
        .lt("starts_at", nextIso)
        .is("deleted_at", null)
        .order("starts_at");
      if (error) throw error;
      const ids = (sessions ?? []).map((s: any) => s.id);
      let atts: any[] = [];
      if (ids.length) {
        const { data: attData, error: e2 } = await supabase
          .from("attendances")
          .select("session_id, status")
          .eq("student_id", data!.studentId)
          .in("session_id", ids);
        if (e2) throw e2;
        atts = attData ?? [];
      }
      const map = new Map(atts.map((a) => [a.session_id, a]));
      return (sessions ?? []).map((s: any) => ({ ...s, attendance: map.get(s.id) ?? null }));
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
  const sessions = sessionsQ.data ?? [];

  const sessionStatus = (s: any) => {
    if (s.status === "cancelled") return { label: "Đã huỷ", tone: SESSION_TONE.cancelled };
    const att = s.attendance?.status as string | undefined;
    if (att) return { label: ATT_LABEL[att] ?? att, tone: ATT_TONE[att] ?? SESSION_TONE[s.status] };
    return { label: SESSION_LABEL[s.status] ?? "—", tone: SESSION_TONE[s.status] ?? SESSION_TONE.scheduled };
  };

  const print = () => {
    const html = `<!doctype html><html><head><meta charset="utf-8" />
<title>Phieu hoc phi</title>
<style>
 *{box-sizing:border-box} body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:0;padding:24px}
 .sheet{max-width:100%;margin:0 auto;border:1px solid #dbeafe;border-radius:16px;padding:32px}
 h1{font-size:24px;margin:0 0 4px} .muted{color:#64748b;font-size:13px}
 table{width:100%;border-collapse:collapse;margin-top:16px;font-size:13px}
 th,td{border:1px solid #e2e8f0;padding:8px 10px;text-align:left}
 th{background:#eff6ff}
 .right{text-align:right} .total{font-size:16px;font-weight:700}
 .pay{display:flex;gap:20px;margin-top:20px;align-items:flex-start}
 .qr{width:200px;height:200px;object-fit:contain;border:1px solid #e2e8f0;border-radius:12px;padding:6px}
 .sign{margin-top:36px;display:flex;justify-content:flex-end;text-align:center;font-size:13px}
 .session-list{display:grid;grid-template-columns:repeat(3, 1fr);gap:8px;margin-top:16px}
 .session-card{border:1px solid #e2e8f0;border-radius:10px;padding:8px;font-size:12px}
 .session-date{font-weight:600}
 .session-status{display:inline-block;margin-top:4px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600}
 .green{background:#d1fae5;color:#065f46}
 .amber{background:#fef3c7;color:#92400e}
 .red{background:#fee2e2;color:#991b1b}
 .sky{background:#e0f2fe;color:#075985}
 .gray{background:#f1f5f9;color:#475569}
</style></head><body><div class="sheet">
 <h1>PHIẾU HỌC PHÍ</h1>
 <div class="muted">${t?.name ?? ""} — Tháng ${monthLabel(data.month)}</div>
 <table>
  <tr><th style="width:30%">Học sinh</th><td>${data.studentName}</td></tr>
  <tr><th>Lớp</th><td>${data.className}${data.subject ? " — " + data.subject : ""}</td></tr>
  <tr><th>Số buổi trong tháng</th><td>${data.sessionCount}</td></tr>
  <tr><th>Buổi tính phí (có mặt + muộn)</th><td>${billed} (vắng ${data.absentCount}, có phép ${data.excusedCount})</td></tr>
  <tr><th>Đơn giá / buổi</th><td>${formatVND(data.pricePerSession)}</td></tr>
  <tr><th>Tổng học phí</th><td class="total">${formatVND(data.totalAmount)}</td></tr>
  <tr><th>Đã thanh toán</th><td>${formatVND(data.paidAmount)}</td></tr>
  <tr><th>Còn phải nộp</th><td class="total">${formatVND(remaining)}</td></tr>
  ${data.note ? `<tr><th>Ghi chú</th><td>${data.note}</td></tr>` : ""}
 </table>
 <div style="margin-top:16px">
  <div style="font-weight:600;font-size:14px;margin-bottom:8px">Chi tiết các buổi học</div>
  <div class="session-list">
   ${sessions.map((s: any) => {
      const st = sessionStatus(s);
      const colorClass = st.label === "Có mặt" ? "green" : st.label === "Đi muộn" ? "amber" : st.label === "Vắng" ? "red" : st.label === "Có phép" ? "sky" : "gray";
      return `<div class="session-card">
        <div class="session-date">${formatDateTime(s.starts_at)}</div>
        <div class="muted">${new Date(s.starts_at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} - ${new Date(s.ends_at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</div>
        <span class="session-status ${colorClass}">${st.label}</span>
      </div>`;
    }).join("")}
  </div>
 </div>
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
    const w = window.open("", "_blank", "width=1100,height=900");
    if (!w) return;
    w.document.write(html);
    w.document.close();
  };

  return (
    <Dialog open={!!data} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-none h-screen w-screen max-h-screen rounded-none border-0 p-0">
        <div className="flex h-full flex-col">
          <DialogHeader className="border-b px-6 py-4">
            <DialogTitle className="text-xl font-semibold">Phiếu học phí — Tháng {monthLabel(data.month)}</DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6">
            <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 lg:grid-cols-[420px_1fr]">
              {/* Summary */}
              <div className="space-y-6">
                <div className="space-y-2 rounded-2xl border border-border bg-muted/30 p-5 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">Học sinh</span><span className="font-medium">{data.studentName}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Lớp</span><span>{data.className}</span></div>
                  {data.subject && <div className="flex justify-between"><span className="text-muted-foreground">Môn học</span><span>{data.subject}</span></div>}
                  <div className="flex justify-between"><span className="text-muted-foreground">Buổi tính phí</span><span>{billed} / {data.sessionCount}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Đơn giá</span><span>{formatVND(data.pricePerSession)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Tổng</span><span className="font-semibold">{formatVND(data.totalAmount)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Đã trả</span><span>{formatVND(data.paidAmount)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Còn lại</span><span className="font-semibold text-destructive">{formatVND(remaining)}</span></div>
                  {data.note && <div className="pt-1 text-xs text-muted-foreground">Ghi chú: {data.note}</div>}
                </div>

                <div className="flex items-start gap-4 rounded-2xl border border-border p-5">
                  {qrUrl ? (
                    <img src={qrUrl} alt="Mã QR thanh toán học phí" className="h-44 w-44 rounded-xl border border-border object-contain p-1" />
                  ) : (
                    <div className="flex h-44 w-44 items-center justify-center rounded-xl border border-dashed border-border p-2 text-center text-[11px] text-muted-foreground">
                      Chưa có mã QR. Tải lên ở trang Cài đặt.
                    </div>
                  )}
                  <div className="text-sm text-muted-foreground">
                    <div className="mb-2 font-semibold text-foreground">Thông tin chuyển khoản</div>
                    {t?.bank_name && <div>Ngân hàng: {t.bank_name}</div>}
                    {t?.bank_account_no && <div>STK: {t.bank_account_no}</div>}
                    {t?.bank_account_name && <div>Chủ TK: {t.bank_account_name}</div>}
                    <div className="mt-1 text-foreground">Nội dung: HP {monthLabel(data.month)} {data.studentName}</div>
                    {t?.payment_note && <div className="mt-2 text-xs">{t.payment_note}</div>}
                  </div>
                </div>

                <div className="rounded-2xl border border-border p-5 text-sm">
                  <div className="text-muted-foreground">Người thu tiền</div>
                  <div className="mt-8 text-center text-muted-foreground">(Ký, ghi rõ họ tên)</div>
                </div>
              </div>

              {/* Session details */}
              <div className="rounded-2xl border border-border bg-muted/20 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div className="font-semibold">Chi tiết các buổi học</div>
                  <div className="text-sm text-muted-foreground">{sessions.length} buổi trong tháng</div>
                </div>
                {sessionsQ.isLoading ? (
                  <div className="py-10 text-center text-sm text-muted-foreground">Đang tải chi tiết buổi học...</div>
                ) : sessions.length === 0 ? (
                  <div className="py-10 text-center text-sm text-muted-foreground">Không có buổi học trong tháng.</div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {sessions.map((s) => {
                      const st = sessionStatus(s);
                      return (
                        <div key={s.id} className="rounded-xl border border-border bg-card p-3 text-sm">
                          <div className="font-semibold text-foreground">{formatDateTime(s.starts_at)}</div>
                          <div className="text-xs text-muted-foreground">
                            {new Date(s.starts_at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} - {new Date(s.ends_at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                          </div>
                          <div className="mt-2">
                            <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${st.tone}`}>
                              {st.label}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="border-t px-6 py-4">
            <Button variant="outline" onClick={onClose}>Đóng</Button>
            <Button onClick={print}><Printer className="mr-2 h-4 w-4" /> In / Lưu PDF</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
