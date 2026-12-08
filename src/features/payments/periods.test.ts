import { describe, expect, it } from "vitest";
import { groupPaymentsByQuarter } from "./periods";

describe("groupPaymentsByQuarter", () => {
  it("sums three monthly records by student and class enrollment", () => {
    const groups = groupPaymentsByQuarter([
      { id: 1, month: "2026-01-01", student_id: 4, class_enrollment_id: 20, session_count: 4, attended_count: 3, late_count: 0, absent_count: 1, excused_count: 0, total_amount: 300000, paid_amount: 100000, status: "partial" as const },
      { id: 2, month: "2026-02-01", student_id: 4, class_enrollment_id: 20, session_count: 5, attended_count: 4, late_count: 1, absent_count: 0, excused_count: 0, total_amount: 500000, paid_amount: 200000, status: "partial" as const },
      { id: 3, month: "2026-03-01", student_id: 4, class_enrollment_id: 20, session_count: 3, attended_count: 2, late_count: 0, absent_count: 1, excused_count: 0, total_amount: 200000, paid_amount: 0, status: "unpaid" as const },
      { id: 4, month: "2026-04-01", student_id: 4, class_enrollment_id: 20, session_count: 4, attended_count: 4, late_count: 0, absent_count: 0, excused_count: 0, total_amount: 400000, paid_amount: 400000, status: "paid" as const },
    ]);

    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({
      label: "Quý 1/2026",
      session_count: 12,
      attended_count: 9,
      late_count: 1,
      total_amount: 1000000,
      paid_amount: 300000,
      status: "partial",
      months: [{ month: "2026-03-01" }, { month: "2026-02-01" }, { month: "2026-01-01" }],
    });
    expect(groups[1]).toMatchObject({ label: "Quý 2/2026", total_amount: 400000, status: "paid" });
  });

  it("keeps separate students and class enrollments in separate quarter groups", () => {
    const groups = groupPaymentsByQuarter([
      { month: "2026-01-01", student_id: 4, class_enrollment_id: 20, session_count: 1, attended_count: 1, late_count: 0, absent_count: 0, excused_count: 0, total_amount: 100000, paid_amount: 0, status: "unpaid" as const },
      { month: "2026-01-01", student_id: 5, class_enrollment_id: 20, session_count: 1, attended_count: 1, late_count: 0, absent_count: 0, excused_count: 0, total_amount: 100000, paid_amount: 0, status: "unpaid" as const },
    ]);

    expect(groups).toHaveLength(2);
  });
});