export type MonthlyPaymentStatus = "unpaid" | "partial" | "paid";

export type MonthlyPaymentSummary = {
  month: string;
  student_id: number;
  class_enrollment_id: number;
  session_count: number;
  attended_count: number;
  late_count: number;
  absent_count: number;
  excused_count: number;
  total_amount: number;
  paid_amount: number;
  status: MonthlyPaymentStatus;
};

export type QuarterlyPaymentGroup<T extends MonthlyPaymentSummary> = {
  key: string;
  label: string;
  student_id: number;
  class_enrollment_id: number;
  months: T[];
  session_count: number;
  attended_count: number;
  late_count: number;
  absent_count: number;
  excused_count: number;
  total_amount: number;
  paid_amount: number;
  status: MonthlyPaymentStatus;
};

export function quarterLabel(month: string) {
  const [year, monthNumber] = month.slice(0, 7).split("-").map(Number);
  const quarter = Math.ceil(monthNumber / 3);
  return `Quý ${quarter}/${year}`;
}

export function groupPaymentsByQuarter<T extends MonthlyPaymentSummary>(rows: T[]) {
  const groups = new Map<string, T[]>();

  rows.forEach((row) => {
    const [year, monthNumber] = row.month.slice(0, 7).split("-").map(Number);
    const quarter = Math.ceil(monthNumber / 3);
    const key = `${row.student_id}:${row.class_enrollment_id}:${year}:Q${quarter}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  });

  return Array.from(groups.entries()).map(([key, months]) => {
    const first = months[0];
    const totalAmount = months.reduce((sum, row) => sum + row.total_amount, 0);
    const paidAmount = months.reduce((sum, row) => sum + row.paid_amount, 0);
    const sortedMonths = [...months].sort((a, b) => b.month.localeCompare(a.month));

    return {
      key,
      label: quarterLabel(first.month),
      student_id: first.student_id,
      class_enrollment_id: first.class_enrollment_id,
      months: sortedMonths,
      session_count: months.reduce((sum, row) => sum + row.session_count, 0),
      attended_count: months.reduce((sum, row) => sum + row.attended_count, 0),
      late_count: months.reduce((sum, row) => sum + row.late_count, 0),
      absent_count: months.reduce((sum, row) => sum + row.absent_count, 0),
      excused_count: months.reduce((sum, row) => sum + row.excused_count, 0),
      total_amount: totalAmount,
      paid_amount: paidAmount,
      status:
        totalAmount === 0 || paidAmount >= totalAmount
          ? ("paid" as const)
          : paidAmount > 0
            ? ("partial" as const)
            : ("unpaid" as const),
    };
  });
}