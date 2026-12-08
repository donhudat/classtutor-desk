import { describe, expect, it } from "vitest";
import { buildMonthlyAttendanceUpserts } from "./monthlyAttendance";

describe("buildMonthlyAttendanceUpserts", () => {
  it("marks selected past sessions attended without including cancelled or future sessions", () => {
    const records = buildMonthlyAttendanceUpserts({
      sessions: [
        { id: 11, starts_at: "2026-04-03T09:00:00.000Z", status: "scheduled" },
        { id: 12, starts_at: "2026-04-10T09:00:00.000Z", status: "cancelled" },
        { id: 13, starts_at: "2026-04-20T09:00:00.000Z", status: "scheduled" },
      ],
      enrollments: [
        { student_id: 2, end_date: null },
        { student_id: 3, end_date: "2026-04-05" },
      ],
      selectedSessionIds: [11, 12, 13],
      tenantId: 7,
      recordedBy: "teacher-id",
      now: new Date("2026-04-15T12:00:00.000Z"),
    });

    expect(records).toEqual([
      { tenant_id: 7, session_id: 11, student_id: 2, status: "attended", recorded_by: "teacher-id" },
      { tenant_id: 7, session_id: 11, student_id: 3, status: "attended", recorded_by: "teacher-id" },
    ]);
  });

  it("excludes students whose enrollment ended before a selected session", () => {
    const records = buildMonthlyAttendanceUpserts({
      sessions: [{ id: 5, starts_at: "2026-05-12T09:00:00.000Z", status: "completed" }],
      enrollments: [
        { student_id: 8, end_date: "2026-05-11" },
        { student_id: 9, end_date: "2026-05-12" },
      ],
      selectedSessionIds: [5],
      tenantId: 7,
      recordedBy: "teacher-id",
      now: new Date("2026-05-13T00:00:00.000Z"),
    });

    expect(records.map((record) => record.student_id)).toEqual([9]);
  });
});