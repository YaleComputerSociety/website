// Builds what a sponsor downloads: a CSV of students and a zip "resume book".

import { Zip, ZipPassThrough } from 'fflate';

import type { ResumeFiles } from './backends';
import type { ResumeMeta } from './types';
import { csvRow, sponsorFilename } from './validate';

type BookStudent = {
  name: string;
  email: string;
  classYear: number;
  major: string;
  resumeUpdatedAt: string;
  optedInAt: string;
  resume: ResumeMeta;
};

/** Gives every student a distinct file name, adding " (2)" and so on for shared names. */
export function bookFilenames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const base = sponsorFilename(name);
    const count = (seen.get(base.toLowerCase()) ?? 0) + 1;
    seen.set(base.toLowerCase(), count);
    return count === 1 ? base : base.replace(/\.pdf$/, ` (${count}).pdf`);
  });
}

export function studentsCsv(students: BookStudent[]): string {
  const files = bookFilenames(students.map((s) => s.name));
  const rows = students.map((s, i) =>
    csvRow([
      s.name,
      s.email,
      s.classYear,
      s.major,
      files[i],
      s.resumeUpdatedAt.slice(0, 10),
      s.optedInAt.slice(0, 10),
    ])
  );
  const header = csvRow([
    'Name',
    'Email',
    'Class year',
    'Major',
    'Resume file',
    'Resume updated',
    'Shared since',
  ]);
  // The BOM makes Excel read names with accents correctly.
  return `﻿${[header, ...rows].join('\r\n')}\r\n`;
}

/** Streams a zip of every resume plus the CSV, without holding the whole book in memory. */
export function resumeBookStream(
  students: BookStudent[],
  files: ResumeFiles
): ReadableStream<Uint8Array> {
  const names = bookFilenames(students.map((s) => s.name));

  return new ReadableStream<Uint8Array>({
    start(controller) {
      const zip = new Zip((error, chunk, final) => {
        if (error) return controller.error(error);
        controller.enqueue(chunk);
        if (final) controller.close();
      });

      const addFile = async (name: string, source: ReadableStream<Uint8Array>) => {
        // PDFs are already compressed, so they are stored as they are.
        const entry = new ZipPassThrough(name);
        zip.add(entry);
        const reader = source.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          entry.push(value, false);
        }
        entry.push(new Uint8Array(0), true);
      };

      (async () => {
        await addFile('students.csv', new Blob([studentsCsv(students)]).stream());
        for (let i = 0; i < students.length; i++) {
          const file = await files.open(students[i].resume.path);
          if (file) await addFile(names[i], file.stream);
        }
        zip.end();
      })().catch((error) => controller.error(error));
    },
  });
}
