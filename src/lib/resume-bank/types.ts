export type Profile = {
  name: string;
  email: string;
  classYear: number;
  major: string;
  /** True once the student has clicked the confirmation link sent to `email`. */
  emailVerified: boolean;
  /** False once the student unsubscribes from reminder emails. */
  reminders: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ResumeMeta = {
  /** Where the PDF lives in file storage. Never sent to a browser. */
  path: string;
  filename: string;
  size: number;
  uploadedAt: string;
};

/** sponsorId -> ISO time the student opted in. This is the consent record. */
export type OptIns = Record<string, string>;

export type Student = {
  netid: string;
  /** Random id sponsors see in place of the NetID. */
  publicId: string;
  profile: Profile | null;
  resume: ResumeMeta | null;
  optIns: OptIns;
};

export type SponsorEvent = {
  id: string;
  sponsorId: string;
  title: string;
  /** Calendar date in New Haven, as YYYY-MM-DD. */
  date: string;
};

export type AccessLogEntry = {
  at: string;
  sponsorId: string;
  email: string;
  action: 'view-list' | 'download-resume' | 'download-book' | 'download-csv';
  /** publicId of the student, for single downloads. */
  student?: string;
  count?: number;
};

export type SponsorSession = {
  sponsorId: string;
  email: string;
};
