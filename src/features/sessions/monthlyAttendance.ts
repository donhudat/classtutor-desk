export type MonthlyAttendanceSession = {
  id: number;
  starts_at: string;
  status: "scheduled" | "completed" | "cancelled";
};

export type MonthlyAttendanceEnrollment = {
  student_id: number;
  end_date: string | null;
};

export type MonthlyAttendanceUpsert = {
  tenant_id: number;
  session_id: number;
  student_id: number;
  status: "attended";
  recorded_by: string;
};

export function canBulkMarkSession(
  session: MonthlyAttendanceSession,
  now: Date = new Date(),
) {
  return session.status !== "cancelled" && new Date(session.starts_at).getTime() <= now.getTime();
}

export function eligibleStudentIdsForSession(
  enrollments: MonthlyAttendanceEnrollment[],
  startsAt: string,
) {
  const sessionDate = startsAt.slice(0, 10);
  return Array.from(
    new Set(
      enrollments
        .filter((enrollment) => !enrollment.end_date || enrollment.end_date >= sessionDate)
        .map((enrollment) => enrollment.student_id),
    ),
  );
}

export function buildMonthlyAttendanceUpserts({
  sessions,
  enrollments,
  selectedSessionIds,
  tenantId,
  recordedBy,
  now = new Date(),
}: {
  sessions: MonthlyAttendanceSession[];
  enrollments: MonthlyAttendanceEnrollment[];
  selectedSessionIds: number[];
  tenantId: number;
  recordedBy: string;
  now?: Date;
}): MonthlyAttendanceUpsert[] {
  const selected = new Set(selectedSessionIds);
  return sessions
    .filter((session) => selected.has(session.id) && canBulkMarkSession(session, now))
    .flatMap((session) =>
      eligibleStudentIdsForSession(enrollments, session.starts_at).map((studentId) => ({
        tenant_id: tenantId,
        session_id: session.id,
        student_id: studentId,
        status: "attended" as const,
        recorded_by: recordedBy,
      })),
    );
}