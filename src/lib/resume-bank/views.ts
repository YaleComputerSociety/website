// What the browser is allowed to see of each record.

import { RESUME_SPONSORS, isAdminNetid } from './config';
import type { Student } from './types';

/** A student's own view of their record. The storage path stays on the server. */
export const studentView = (student: Student) => ({
  netid: student.netid,
  isAdmin: isAdminNetid(student.netid),
  profile: student.profile,
  resume: student.resume
    ? {
        filename: student.resume.filename,
        size: student.resume.size,
        uploadedAt: student.resume.uploadedAt,
      }
    : null,
  optIns: student.optIns,
  sponsors: RESUME_SPONSORS,
});

/** Reads a JSON body without throwing on bad input. */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
