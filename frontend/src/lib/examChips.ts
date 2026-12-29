export interface ExamChip {
  slug: string;
  name: string;
}

export const EXAM_CHIPS: ExamChip[] = [
  { slug: 'neet', name: 'NEET' },
  { slug: 'jee-main', name: 'JEE Main' },
  { slug: 'jee-advanced', name: 'JEE Advanced' },
  { slug: 'upsc-cse', name: 'UPSC CSE' },
  { slug: 'ssc-cgl', name: 'SSC CGL' },
  { slug: 'ssc-chsl', name: 'SSC CHSL' },
  { slug: 'bpsc', name: 'BPSC' },
  { slug: 'bihar-tre', name: 'Bihar TRE' },
  { slug: 'bihar-stet', name: 'Bihar STET' },
  { slug: 'ctet-stet', name: 'CTET & STET' },
  { slug: 'cuet', name: 'CUET' },
  { slug: 'ibps-po', name: 'IBPS PO' },
  { slug: 'sbi-po', name: 'SBI PO' },
  { slug: 'rbi-grade-b', name: 'RBI Grade B' },
  { slug: 'rrb-ntpc', name: 'RRB NTPC' },
  { slug: 'ugc-net', name: 'UGC NET' },
  { slug: 'state-pscs', name: 'State PSCs' },
  { slug: 'cbse-icse', name: 'CBSE & ICSE' },
];

/*
 * Exams whose OFFICIAL syllabus is loaded and searchable right now.
 *
 * Deliberately not the full list of exams the platform supports: this claim is about the
 * commission's own syllabus being indexed and retrievable, which is a stronger and narrower
 * statement. Several more are parsed but not yet indexed, and listing those would promise a
 * student an answer the tutor cannot currently give.
 *
 * `chip` is the exam chip it belongs to; `whole` when it is that exam itself and not one paper of it.
 */
export const SYLLABUS_LIVE: { name: string; source: string; chip?: string; whole?: boolean }[] = [
  { name: 'SSC CGL', source: 'ssc.gov.in', chip: 'ssc-cgl', whole: true },
  { name: 'SSC MTS', source: 'ssc.gov.in' },
  { name: 'SSC GD Constable', source: 'ssc.gov.in' },
  { name: 'NEET UG', source: 'nta.ac.in', chip: 'neet', whole: true },
  { name: 'JEE Main', source: 'nta.ac.in', chip: 'jee-main', whole: true },
  { name: 'UPSC ESE', source: 'upsc.gov.in' },
  { name: 'UPSC CAPF', source: 'upsc.gov.in' },
  { name: 'BPSC LDC', source: 'bpsc.bihar.gov.in', chip: 'bpsc' },
  { name: 'BPSC DPRO', source: 'bpsc.bihar.gov.in', chip: 'bpsc' },
  { name: 'BPSC CDPO', source: 'bpsc.bihar.gov.in', chip: 'bpsc' },
];
