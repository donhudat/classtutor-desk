import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Calculator, Wallet, CheckCircle2, Search, X, ChevronDown, ChevronLeft, ChevronRight, SlidersHorizontal, Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/features/layout/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { formatVND, formatDate } from "@/lib/format";
import { toast } from "@/hooks/use-toast";
import { ReceiptDialog, type ReceiptData } from "@/features/payments/ReceiptDialog";

type PaymentRow = {
  id: number;
  student_id: number;
  class_enrollment_id: number;
  month: string;
  session_count: number;
  attended_count: number;
  late_count: number;
  absent_count: number;
  excused_count: number;
  price_per_session: number;
  total_amount: number;
  paid_amount: number;
  status: "unpaid" | "partial" | "paid";
  paid_at: string | null;
  note: string | null;
  students?: { profiles?: { full_name: string; login_id: string } } | null;
  class_enrollments?: { classes?: { id: number; name: string; subject: string | null } | null } | null;
};

const STATUS_LABEL: Record<PaymentRow["status"], string> = {
  unpaid: "Chưa thanh toán",
  partial: "Thanh toán một phần",
  paid: "Đã thanh toán",
};

const STATUS_VARIANT: Record<PaymentRow["status"], "default" | "secondary" | "destructive" | "outline"> = {
  unpaid: "destructive",
  partial: "secondary",
  paid: "default",
};

function monthOptions(count = 12): string[] {
  const arr: string[] = [];
  const now = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    arr.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`);
  }
  return arr;
}

function formatMonthLabel(iso: string) {
  const d = new Date(iso);
  return `Tháng ${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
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
const SESSION_TONE: Record<string, string> = {
  completed: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30",
  cancelled: "bg-red-500/15 text-red-700 border-red-500/30",
  scheduled: "bg-muted text-muted-foreground border-border",
};
const SESSION_LABEL: Record<string, string> = {
  completed: "Đã học",
  cancelled: "Đã huỷ",
  scheduled: "Chưa diễn ra",
};

function fmtDM(iso: string) {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function fmtHM(iso: string) {
  return new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

function AttendanceBreakdown({
  studentId,
  classId,
  month,
  children,
}: {
  studentId: number;
  classId: number;
  month: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const q = useQuery({
    queryKey: ["payment-breakdown", studentId, classId, month],
    enabled: open && !!classId && !!studentId,
    queryFn: async () => {
      const d = new Date(month);
      const nextIso = new Date(d.getFullYear(), d.getMonth() + 1, 1).toISOString().slice(0, 10);
      const { data: sessions, error } = await supabase
        .from("class_sessions")
        .select("id, starts_at, ends_at, status")
        .eq("class_id", classId)
        .gte("starts_at", month)
        .lt("starts_at", nextIso)
        .is("deleted_at", null)
        .order("starts_at");
      if (error) throw error;
      const ids = (sessions ?? []).map((s: any) => s.id);
      let atts: any[] = [];
      if (ids.length) {
        const { data, error: e2 } = await supabase
          .from("attendances")
          .select("session_id, status, note, checked_in_at")
          .eq("student_id", studentId)
          .in("session_id", ids);
        if (e2) throw e2;
        atts = data ?? [];
      }
      const map = new Map(atts.map((a) => [a.session_id, a]));
      return (sessions ?? []).map((s: any) => ({ ...s, attendance: map.get(s.id) ?? null }));
    },
  });

  return (
    <HoverCard openDelay={120} closeDelay={80} onOpenChange={setOpen}>
      <HoverCardTrigger asChild>
        <button type="button" className="cursor-help text-inherit">{children}</button>
      </HoverCardTrigger>
      <HoverCardContent className="w-[340px] p-0" align="center">
        <div className="border-b px-3 py-2 text-xs font-semibold">Chi tiết buổi học</div>
        <div className="max-h-[280px] overflow-auto p-2">
          {q.isLoading ? (
            <div className="px-2 py-4 text-center text-xs text-muted-foreground">Đang tải...</div>
          ) : (q.data ?? []).length === 0 ? (
            <div className="px-2 py-4 text-center text-xs text-muted-foreground">Không có buổi học trong tháng.</div>
          ) : (
            <ul className="space-y-1">
              {q.data!.map((s: any) => {
                const isCancelled = s.status === "cancelled";
                const att = s.attendance?.status as string | undefined;
                const tone = isCancelled
                  ? SESSION_TONE.cancelled
                  : att
                  ? ATT_TONE[att] ?? SESSION_TONE[s.status]
                  : SESSION_TONE[s.status] ?? SESSION_TONE.scheduled;
                const label = isCancelled
                  ? "Đã huỷ"
                  : att
                  ? ATT_LABEL[att] ?? att
                  : SESSION_LABEL[s.status] ?? "—";
                return (
                  <li
                    key={s.id}
                    className={`flex items-center justify-between gap-2 rounded border px-2 py-1.5 text-xs ${tone}`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{fmtDM(s.starts_at)}</span>
                      <span className="opacity-70">{fmtHM(s.starts_at)}</span>
                    </div>
                    <span className="font-medium">{label}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="border-t px-3 py-2 text-[10px] text-muted-foreground">
          Có mặt / Muộn được tính học phí. Vắng / Có phép / Đã huỷ không tính.
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}

function toMonthInput(iso: string) {
  // "YYYY-MM-01" -> "YYYY-MM"
  return iso.slice(0, 7);
}
function fromMonthInput(v: string) {
  // "YYYY-MM" -> "YYYY-MM-01"
  return `${v}-01`;
}
function monthsBetween(fromIso: string, toIso: string): string[] {
  const out: string[] = [];
  const a = new Date(fromIso);
  const b = new Date(toIso);
  let y = a.getFullYear(), m = a.getMonth();
  const ey = b.getFullYear(), em = b.getMonth();
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m + 1).padStart(2, "0")}-01`);
    m++; if (m > 11) { m = 0; y++; }
  }
  return out;
}

function MonthPicker({ value, onChange, placeholder }: { value: string; onChange: (iso: string) => void; placeholder?: string }) {
  const selected = value ? new Date(value) : null;
  const [year, setYear] = useState<number>(selected ? selected.getFullYear() : new Date().getFullYear());
  const [open, setOpen] = useState(false);
  const months = ["T1","T2","T3","T4","T5","T6","T7","T8","T9","T10","T11","T12"];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-10 w-[150px] justify-between font-normal">
          <span>{selected ? formatMonthLabel(value) : (placeholder ?? "Chọn tháng")}</span>
          <ChevronDown className="h-4 w-4 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[240px] p-3" align="start">
        <div className="mb-2 flex items-center justify-between">
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => setYear((y) => y - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="text-sm font-medium">{year}</div>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => setYear((y) => y + 1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {months.map((m, i) => {
            const iso = `${year}-${String(i + 1).padStart(2, "0")}-01`;
            const isSelected = value === iso;
            return (
              <Button
                key={m}
                type="button"
                variant={isSelected ? "default" : "ghost"}
                size="sm"
                className="h-9 rounded-md text-xs"
                onClick={() => { onChange(iso); setOpen(false); }}
              >
                {m}
              </Button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default function PaymentsPage() {
  const qc = useQueryClient();
  const months = useMemo(() => monthOptions(12), []);
  const [fromMonth, setFromMonth] = useState<string>(months[0]);
  const [toMonth, setToMonth] = useState<string>(months[0]);
  const [classId, setClassId] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [studentIds, setStudentIds] = useState<number[]>([]);
  const [parentIds, setParentIds] = useState<number[]>([]);
  const [computing, setComputing] = useState(false);
  const [editing, setEditing] = useState<PaymentRow | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const classesQ = useQuery({
    queryKey: ["classes-min"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("classes")
        .select("id, name, subject")
        .is("deleted_at", null)
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const studentsQ = useQuery({
    queryKey: ["students-min-pay"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select("id, parent_id, profiles(full_name, login_id)")
        .is("deleted_at", null);
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const parentsQ = useQuery({
    queryKey: ["parents-min-pay"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("parents")
        .select("id, profiles(full_name)")
        .is("deleted_at", null);
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  // Effective student id filter combining direct student picks + parent picks
  const effectiveStudentIds = useMemo<number[] | null>(() => {
    const set = new Set<number>();
    let any = false;
    if (studentIds.length) {
      any = true;
      studentIds.forEach((id) => set.add(id));
    }
    if (parentIds.length) {
      any = true;
      const ps = new Set(parentIds);
      (studentsQ.data ?? []).forEach((s: any) => {
        if (s.parent_id && ps.has(s.parent_id)) set.add(s.id);
      });
    }
    return any ? Array.from(set) : null;
  }, [studentIds, parentIds, studentsQ.data]);

  const paymentsQ = useQuery({
    queryKey: ["payments", fromMonth, toMonth, classId, status, effectiveStudentIds?.join(",") ?? ""],
    queryFn: async () => {
      // Ensure from <= to
      const lo = fromMonth <= toMonth ? fromMonth : toMonth;
      const hi = fromMonth <= toMonth ? toMonth : fromMonth;
      let q = supabase
        .from("payments")
        .select(
          "id, student_id, class_enrollment_id, month, session_count, attended_count, late_count, absent_count, excused_count, price_per_session, total_amount, paid_amount, status, paid_at, note, students(profiles(full_name, login_id)), class_enrollments(classes(id, name, subject))"
        )
        .gte("month", lo)
        .lte("month", hi)
        .order("month", { ascending: false })
        .order("id", { ascending: false });
      if (status !== "all") q = q.eq("status", status as PaymentRow["status"]);
      if (effectiveStudentIds && effectiveStudentIds.length > 0) {
        q = q.in("student_id", effectiveStudentIds);
      } else if (effectiveStudentIds && effectiveStudentIds.length === 0) {
        return [] as PaymentRow[];
      }
      const { data, error } = await q;
      if (error) throw error;
      let rows = (data ?? []) as unknown as PaymentRow[];
      if (classId !== "all") {
        const cid = Number(classId);
        rows = rows.filter((r) => r.class_enrollments?.classes?.id === cid);
      }
      return rows;
    },
  });

  const filtered = useMemo(() => {
    if (!search.trim()) return paymentsQ.data ?? [];
    const s = search.toLowerCase();
    return (paymentsQ.data ?? []).filter(
      (r) =>
        r.students?.profiles?.full_name?.toLowerCase().includes(s) ||
        r.students?.profiles?.login_id?.toLowerCase().includes(s)
    );
  }, [paymentsQ.data, search]);

  const totals = useMemo(() => {
    const list = filtered;
    return {
      total: list.reduce((s, r) => s + r.total_amount, 0),
      paid: list.reduce((s, r) => s + r.paid_amount, 0),
      remaining: list.reduce((s, r) => s + Math.max(0, r.total_amount - r.paid_amount), 0),
      count: list.length,
    };
  }, [filtered]);

  const handleCompute = async () => {
    setComputing(true);
    try {
      const lo = fromMonth <= toMonth ? fromMonth : toMonth;
      const hi = fromMonth <= toMonth ? toMonth : fromMonth;
      const list = monthsBetween(lo, hi);
      let total = 0;
      for (const m of list) {
        const { data, error } = await supabase.rpc("compute_tuition_for_tenant_month", { _month: m });
        if (error) throw error;
        total += data ?? 0;
      }
      toast({
        title: "Đã tính học phí",
        description: `Cập nhật ${total} phiếu cho ${list.length} tháng (${formatMonthLabel(lo)} → ${formatMonthLabel(hi)})`,
      });
      qc.invalidateQueries({ queryKey: ["payments"] });
    } catch (err: any) {
      toast({ title: "Lỗi", description: err.message, variant: "destructive" });
    } finally {
      setComputing(false);
    }
  };

  const toggleStudent = (id: number) =>
    setStudentIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const toggleParent = (id: number) =>
    setParentIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <div>
      <PageHeader
        title="Học phí"
        description="Tính học phí theo khoảng tháng và ghi nhận thanh toán."
        actions={
          <Button onClick={handleCompute} disabled={computing}>
            <Calculator className="mr-2 h-4 w-4" />
            {computing ? "Đang tính..." : "Tính lại học phí"}
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardContent className="py-4">
          <div className="text-xs text-muted-foreground">Số phiếu</div>
          <div className="font-display text-2xl font-semibold">{totals.count}</div>
        </CardContent></Card>
        <Card><CardContent className="py-4">
          <div className="text-xs text-muted-foreground">Tổng học phí</div>
          <div className="font-display text-2xl font-semibold">{formatVND(totals.total)}</div>
        </CardContent></Card>
        <Card><CardContent className="py-4">
          <div className="text-xs text-muted-foreground">Đã thu</div>
          <div className="font-display text-2xl font-semibold text-emerald-600 dark:text-emerald-400">{formatVND(totals.paid)}</div>
        </CardContent></Card>
        <Card><CardContent className="py-4">
          <div className="text-xs text-muted-foreground">Còn lại</div>
          <div className="font-display text-2xl font-semibold text-destructive">{formatVND(totals.remaining)}</div>
        </CardContent></Card>
      </div>

      <Card className="mb-4">
        <CardContent className="py-3">
          <div className="flex flex-wrap items-center gap-2">
            <MonthPicker value={fromMonth} onChange={setFromMonth} placeholder="Từ tháng" />
            <span className="text-xs text-muted-foreground">→</span>
            <MonthPicker value={toMonth} onChange={setToMonth} placeholder="Đến tháng" />

            <div className="relative ml-auto w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo tên / mã HS"
                className="h-10 pl-9"
              />
            </div>
            <Button variant="outline" size="sm" onClick={() => setShowAdvanced((v) => !v)}>
              <SlidersHorizontal className="mr-1 h-3.5 w-3.5" />
              Bộ lọc
              {(classId !== "all" ? 1 : 0) + (status !== "all" ? 1 : 0) + (studentIds.length ? 1 : 0) + (parentIds.length ? 1 : 0) > 0 && (
                <Badge variant="secondary" className="ml-1.5 h-5 px-1.5 text-[10px]">
                  {(classId !== "all" ? 1 : 0) + (status !== "all" ? 1 : 0) + (studentIds.length ? 1 : 0) + (parentIds.length ? 1 : 0)}
                </Badge>
              )}
              <ChevronDown className={`ml-1 h-3.5 w-3.5 transition-transform ${showAdvanced ? "rotate-180" : ""}`} />
            </Button>
          </div>

          {showAdvanced && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
              <Select value={classId} onValueChange={setClassId}>
                <SelectTrigger className="w-[180px]"><SelectValue placeholder="Lớp" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả lớp</SelectItem>
                  {(classesQ.data ?? []).map((c: any) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="w-[170px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả trạng thái</SelectItem>
                  <SelectItem value="unpaid">Chưa thanh toán</SelectItem>
                  <SelectItem value="partial">Thanh toán một phần</SelectItem>
                  <SelectItem value="paid">Đã thanh toán</SelectItem>
                </SelectContent>
              </Select>

              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="justify-start">
                    Học sinh{studentIds.length ? ` (${studentIds.length})` : ""}
                    <ChevronDown className="ml-1 h-3.5 w-3.5 opacity-60" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-72 p-2" align="start">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="text-xs text-muted-foreground">Chọn học sinh</span>
                    {studentIds.length > 0 && (
                      <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => setStudentIds([])}>
                        <X className="mr-1 h-3 w-3" /> Bỏ chọn
                      </Button>
                    )}
                  </div>
                  <div className="max-h-64 overflow-auto pr-1">
                    {(studentsQ.data ?? []).map((s: any) => {
                      const id = s.id as number;
                      const checked = studentIds.includes(id);
                      return (
                        <label key={id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-muted">
                          <Checkbox checked={checked} onCheckedChange={() => toggleStudent(id)} />
                          <span className="text-sm">{s.profiles?.full_name ?? "—"}</span>
                          <span className="ml-auto text-[11px] text-muted-foreground">@{s.profiles?.login_id}</span>
                        </label>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>

              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="justify-start">
                    Phụ huynh{parentIds.length ? ` (${parentIds.length})` : ""}
                    <ChevronDown className="ml-1 h-3.5 w-3.5 opacity-60" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-72 p-2" align="start">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="text-xs text-muted-foreground">Chọn phụ huynh</span>
                    {parentIds.length > 0 && (
                      <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => setParentIds([])}>
                        <X className="mr-1 h-3 w-3" /> Bỏ chọn
                      </Button>
                    )}
                  </div>
                  <div className="max-h-64 overflow-auto pr-1">
                    {(parentsQ.data ?? []).map((p: any) => {
                      const id = p.id as number;
                      const checked = parentIds.includes(id);
                      return (
                        <label key={id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-muted">
                          <Checkbox checked={checked} onCheckedChange={() => toggleParent(id)} />
                          <span className="text-sm">{p.profiles?.full_name ?? "—"}</span>
                        </label>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>

              {(classId !== "all" || status !== "all" || studentIds.length > 0 || parentIds.length > 0) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => { setClassId("all"); setStatus("all"); setStudentIds([]); setParentIds([]); }}
                >
                  <X className="mr-1 h-3 w-3" /> Xoá lọc
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tháng</TableHead>
                <TableHead>Học sinh</TableHead>
                <TableHead>Lớp</TableHead>
                <TableHead className="text-center">Buổi đã học</TableHead>
                <TableHead className="text-right">Đơn giá</TableHead>
                <TableHead className="text-right">Tổng</TableHead>
                <TableHead className="text-right">Đã trả</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paymentsQ.isLoading ? (
                <TableRow><TableCell colSpan={9} className="py-10 text-center text-muted-foreground">Đang tải...</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={9} className="py-10 text-center text-muted-foreground">
                  Chưa có phiếu nào. Bấm "Tính lại học phí" để tạo.
                </TableCell></TableRow>
              ) : (
                filtered.map((r) => {
                  const remaining = Math.max(0, r.total_amount - r.paid_amount);
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-nowrap text-sm">{formatMonthLabel(r.month)}</TableCell>
                      <TableCell>
                        <div className="font-medium">{r.students?.profiles?.full_name ?? "—"}</div>
                        <div className="text-xs text-muted-foreground">@{r.students?.profiles?.login_id}</div>
                      </TableCell>
                      <TableCell>
                        <div>{r.class_enrollments?.classes?.name ?? "—"}</div>
                        {r.class_enrollments?.classes?.subject && (
                          <div className="text-xs text-muted-foreground">{r.class_enrollments.classes.subject}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-center">
                        {r.class_enrollments?.classes?.id ? (
                          <AttendanceBreakdown
                            studentId={r.student_id}
                            classId={r.class_enrollments.classes.id}
                            month={r.month}
                          >
                            <span className="inline-flex flex-col items-center underline-offset-2 hover:underline">
                              <span>
                                <span className="font-medium">{r.attended_count + r.late_count}</span>
                                <span className="text-muted-foreground"> / {r.session_count}</span>
                              </span>
                              {(r.late_count > 0 || r.absent_count > 0 || r.excused_count > 0) && (
                                <span className="text-[11px] text-muted-foreground">
                                  {r.late_count > 0 && `muộn ${r.late_count}`}
                                  {r.late_count > 0 && (r.absent_count > 0 || r.excused_count > 0) && " · "}
                                  {r.absent_count > 0 && `vắng ${r.absent_count}`}
                                  {r.absent_count > 0 && r.excused_count > 0 && " · "}
                                  {r.excused_count > 0 && `phép ${r.excused_count}`}
                                </span>
                              )}
                            </span>
                          </AttendanceBreakdown>
                        ) : (
                          <>
                            <span className="font-medium">{r.attended_count + r.late_count}</span>
                            <span className="text-muted-foreground"> / {r.session_count}</span>
                          </>
                        )}
                      </TableCell>
                      <TableCell className="text-right">{formatVND(r.price_per_session)}</TableCell>
                      <TableCell className="text-right font-medium">{formatVND(r.total_amount)}</TableCell>
                      <TableCell className="text-right">
                        <div>{formatVND(r.paid_amount)}</div>
                        {remaining > 0 && r.paid_amount > 0 && (
                          <div className="text-xs text-destructive">Thiếu {formatVND(remaining)}</div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANT[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                        {r.paid_at && (
                          <div className="mt-1 text-[11px] text-muted-foreground">{formatDate(r.paid_at)}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Xuất phiếu học phí"
                            onClick={() =>
                              setReceipt({
                                id: r.id,
                                month: r.month,
                                studentName: r.students?.profiles?.full_name ?? "—",
                                className: r.class_enrollments?.classes?.name ?? "—",
                                subject: r.class_enrollments?.classes?.subject ?? null,
                                sessionCount: r.session_count,
                                attendedCount: r.attended_count,
                                lateCount: r.late_count,
                                absentCount: r.absent_count,
                                excusedCount: r.excused_count,
                                pricePerSession: r.price_per_session,
                                totalAmount: r.total_amount,
                                paidAmount: r.paid_amount,
                                note: r.note,
                                studentId: r.student_id,
                                classId: r.class_enrollments?.classes?.id ?? 0,
                              })
                            }
                          >
                            <Printer className="mr-1 h-3.5 w-3.5" /> Phiếu thu
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setEditing(r)}>
                            <Wallet className="mr-1 h-3.5 w-3.5" /> Thanh toán
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <PaymentDialog payment={editing} onClose={() => setEditing(null)} />
      <ReceiptDialog data={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
}

function PaymentDialog({ payment, onClose }: { payment: PaymentRow | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [paid, setPaid] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [saving, setSaving] = useState(false);

  useMemo(() => {
    if (payment) {
      setPaid(String(payment.paid_amount ?? 0));
      setNote(payment.note ?? "");
    }
  }, [payment]);

  if (!payment) return null;

  const save = async (markFullPaid = false) => {
    setSaving(true);
    try {
      const paidAmount = markFullPaid ? payment.total_amount : Math.max(0, Math.floor(Number(paid) || 0));
      const newStatus: PaymentRow["status"] =
        payment.total_amount === 0 || paidAmount >= payment.total_amount
          ? "paid"
          : paidAmount > 0
          ? "partial"
          : "unpaid";
      const { error } = await supabase
        .from("payments")
        .update({
          paid_amount: paidAmount,
          status: newStatus,
          note: note || null,
          paid_at: newStatus === "paid" ? new Date().toISOString() : null,
        })
        .eq("id", payment.id);
      if (error) throw error;
      toast({ title: "Đã cập nhật thanh toán" });
      qc.invalidateQueries({ queryKey: ["payments"] });
      onClose();
    } catch (err: any) {
      toast({ title: "Lỗi", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const remaining = Math.max(0, payment.total_amount - (Number(paid) || 0));

  return (
    <Dialog open={!!payment} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ghi nhận thanh toán</DialogTitle>
          <DialogDescription>
            {payment.students?.profiles?.full_name} — {payment.class_enrollments?.classes?.name} — {formatMonthLabel(payment.month)}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-3 text-sm">
            <div><div className="text-xs text-muted-foreground">Buổi đã học</div><div className="font-medium">{payment.attended_count + payment.late_count} / {payment.session_count}</div></div>
            <div><div className="text-xs text-muted-foreground">Đơn giá</div><div className="font-medium">{formatVND(payment.price_per_session)}</div></div>
            <div><div className="text-xs text-muted-foreground">Tổng</div><div className="font-medium">{formatVND(payment.total_amount)}</div></div>
            <div><div className="text-xs text-muted-foreground">Còn lại</div><div className="font-medium text-destructive">{formatVND(remaining)}</div></div>
          </div>
          <div>
            <Label>Số tiền đã trả (VND)</Label>
            <Input
              type="number"
              min={0}
              value={paid}
              onChange={(e) => setPaid(e.target.value)}
            />
          </div>
          <div>
            <Label>Ghi chú</Label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Tuỳ chọn" />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={saving}>Huỷ</Button>
          <Button variant="secondary" onClick={() => save(true)} disabled={saving}>
            <CheckCircle2 className="mr-1 h-4 w-4" /> Đánh dấu đã thanh toán đủ
          </Button>
          <Button onClick={() => save(false)} disabled={saving}>Lưu</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
