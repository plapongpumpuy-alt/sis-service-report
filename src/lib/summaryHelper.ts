import { ServiceReportFormValues } from '@/types/service-report';
import { isReportCancelled } from '@/lib/cancelHelper';

export interface TechnicianDirectoryItem {
  fullName: string;
  nickname?: string;
  email?: string;
}

export type PeriodFilterMode = 'all' | 'month' | 'year' | 'custom';

export interface SummaryFilterOptions {
  mode: PeriodFilterMode;
  selectedMonth: string; // YYYY-MM
  selectedYear: string;  // YYYY (CE)
  startDate: string;     // YYYY-MM-DD
  endDate: string;       // YYYY-MM-DD
}

export interface StaffReportEntry {
  key: string;
  report: ServiceReportFormValues;
  role: 'leader' | 'assistant';
  durationMinutes: number;
  parsedDate: Date | null;
  dateKey: string; // YYYY-MM-DD in Asia/Bangkok
  isCancelled: boolean;
}

export interface BreakdownCount {
  name: string;
  count: number;
}

export interface StaffPerformanceSummary {
  staffName: string;
  nickname: string;
  email: string;
  isInternal: boolean;
  totalJobs: number;
  leaderJobs: number;
  assistantJobs: number;
  cancelledJobs: number;
  totalMinutes: number;
  avgMinutesPerJob: number;
  completedJobs: number;
  followUpJobs: number;
  pendingJobs: number;
  otherStatusJobs: number;
  uniqueSitesCount: number;
  sitesBreakdown: BreakdownCount[];
  jobTypesBreakdown: BreakdownCount[];
  latestJobDate: string;
  entries: StaffReportEntry[]; // Active + Cancelled entries for drill-down
}

export interface OverallSummaryMetrics {
  totalActiveReports: number;
  totalCancelledReports: number;
  totalTeamWorkMinutes: number; // Sum of report durations
  totalPersonManMinutes: number; // Sum of person-hours across staff
  uniqueSitesServed: number;
  activeStaffCount: number;
  jobTypesOverall: BreakdownCount[];
}

const HOURS_REGEX = /(\d+(?:\.\d+)?)\s*(?:ชั่วโมง|ชม\.?|hours?|hrs?)/i;
const MINS_REGEX = /(\d+)\s*(?:นาที|minutes?|mins?)/i;
const HHMM_REGEX = /^(\d{1,2}):(\d{2})$/;

/**
 * Parse a report's date into a reliable JS Date & YYYY-MM-DD string (Asia/Bangkok).
 * Handles ISO strings, Buddhist Era years (>=2400), and falls back to SR-YYYYMMDD-XXXX.
 */
export function parseReportDateInfo(report: Partial<ServiceReportFormValues>): {
  date: Date | null;
  dateKey: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  yearKey: string; // YYYY
} {
  const raw = String(report.dateTime || '').trim();

  if (raw) {
    // Try native Date parsing first
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Bangkok',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(parsed);

      let yearNum = Number(parts.find((p) => p.type === 'year')?.value || 0);
      const month = parts.find((p) => p.type === 'month')?.value || '01';
      const day = parts.find((p) => p.type === 'day')?.value || '01';

      // Normalize Buddhist Era if stored as >= 2400
      if (yearNum >= 2400) {
        yearNum -= 543;
      }

      if (yearNum >= 2000 && yearNum <= 2100) {
        const yearStr = String(yearNum);
        const normalizedDate = new Date(`${yearStr}-${month}-${day}T00:00:00+07:00`);
        return {
          date: isNaN(normalizedDate.getTime()) ? parsed : normalizedDate,
          dateKey: `${yearStr}-${month}-${day}`,
          monthKey: `${yearStr}-${month}`,
          yearKey: yearStr,
        };
      }
    }
  }

  // Fallback 1: extract YYYYMMDD from standard reportId (e.g. SR-20261201-3212)
  const idDateMatch = String(report.reportId || '').match(
    /^SR-(20\d{2}|25\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:-|$)/
  );
  if (idDateMatch) {
    let yearNum = Number(idDateMatch[1]);
    if (yearNum >= 2400) yearNum -= 543;
    if (yearNum >= 2000 && yearNum <= 2100) {
      const yearStr = String(yearNum);
      const month = idDateMatch[2];
      const day = idDateMatch[3];
      const fallbackDate = new Date(`${yearStr}-${month}-${day}T00:00:00+07:00`);
      return {
        date: isNaN(fallbackDate.getTime()) ? null : fallbackDate,
        dateKey: `${yearStr}-${month}-${day}`,
        monthKey: `${yearStr}-${month}`,
        yearKey: yearStr,
      };
    }
  }

  // Fallback 2: GAS fallback reportId with Unix ms timestamp (e.g. SR-1756800000000)
  const idEpochMatch = String(report.reportId || '').match(/^SR-(\d{13})$/);
  if (idEpochMatch) {
    const epochDate = new Date(Number(idEpochMatch[1]));
    if (!isNaN(epochDate.getTime())) {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Bangkok',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(epochDate);
      const y = parts.find((p) => p.type === 'year')?.value || '';
      const m = parts.find((p) => p.type === 'month')?.value || '';
      const d = parts.find((p) => p.type === 'day')?.value || '';
      if (Number(y) >= 2000 && Number(y) <= 2100) {
        return {
          date: epochDate,
          dateKey: `${y}-${m}-${d}`,
          monthKey: `${y}-${m}`,
          yearKey: y,
        };
      }
    }
  }

  return { date: null, dateKey: '', monthKey: '', yearKey: '' };
}

function extractClockMinutes(timeVal?: string): number | null {
  if (!timeVal) return null;
  const trimmed = String(timeVal).trim();
  const hhmm = trimmed.match(HHMM_REGEX);
  if (hhmm) {
    const h = Number(hhmm[1]);
    const m = Number(hhmm[2]);
    if (h >= 0 && h < 24 && m >= 0 && m < 60) {
      return h * 60 + m;
    }
  }
  if (trimmed.includes('T')) {
    const d = new Date(trimmed);
    if (!isNaN(d.getTime())) {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Bangkok',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(d);
      const h = Number(parts.find((p) => p.type === 'hour')?.value ?? NaN);
      const m = Number(parts.find((p) => p.type === 'minute')?.value ?? NaN);
      if (!isNaN(h) && !isNaN(m)) {
        return h * 60 + m;
      }
    }
  }
  return null;
}

/**
 * Parse work duration in minutes from `workDuration` string or fallback to `startTime` -> `endTime`.
 */
export function parseWorkDurationMinutes(report: Partial<ServiceReportFormValues>): number {
  const rawDuration = String(report.workDuration || '').trim();
  if (rawDuration) {
    let total = 0;
    let matched = false;

    const hMatch = rawDuration.match(HOURS_REGEX);
    if (hMatch) {
      total += Math.round( parseFloat(hMatch[1]) * 60 );
      matched = true;
    }

    const mMatch = rawDuration.match(MINS_REGEX);
    if (mMatch) {
      total += parseInt(mMatch[1], 10);
      matched = true;
    }

    if (matched && total >= 0) {
      return total;
    }

    const colonMatch = rawDuration.match(HHMM_REGEX);
    if (colonMatch) {
      return parseInt(colonMatch[1], 10) * 60 + parseInt(colonMatch[2], 10);
    }
  }

  // Fallback to startTime & endTime difference
  const sMins = extractClockMinutes(report.startTime);
  const eMins = extractClockMinutes(report.endTime);
  if (sMins !== null && eMins !== null) {
    let diff = eMins - sMins;
    if (diff < 0) diff += 24 * 60;
    // Guard against corrupt >24h diffs
    if (diff >= 0 && diff <= 24 * 60) {
      return diff;
    }
  }

  return 0;
}

export function formatMinutesThai(totalMinutes: number): string {
  const safeMins = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safeMins / 60);
  const mins = safeMins % 60;
  if (hours === 0) return `${mins} นาที`;
  if (mins === 0) return `${hours} ชม.`;
  return `${hours} ชม. ${mins} นาที`;
}

export function formatMinutesDecimalHours(totalMinutes: number): string {
  return (Math.max(0, totalMinutes) / 60).toFixed(2);
}

export function formatThaiMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });
}

export function matchesPeriodFilter(
  dateInfo: { dateKey: string; monthKey: string; yearKey: string },
  filter: SummaryFilterOptions
): boolean {
  if (filter.mode === 'all') return true;
  if (!dateInfo.dateKey) return false;

  if (filter.mode === 'month') {
    return !filter.selectedMonth || dateInfo.monthKey === filter.selectedMonth;
  }

  if (filter.mode === 'year') {
    return !filter.selectedYear || dateInfo.yearKey === filter.selectedYear;
  }

  if (filter.mode === 'custom') {
    if (filter.startDate && dateInfo.dateKey < filter.startDate) return false;
    if (filter.endDate && dateInfo.dateKey > filter.endDate) return false;
    return true;
  }

  return true;
}

function toSortedBreakdown(map: Map<string, number>): BreakdownCount[] {
  return Array.from(map.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'th'));
}

/**
 * Aggregate individual staff performance metrics and team-wide metrics from filtered reports.
 */
export function buildStaffPerformanceSummary(
  reports: ServiceReportFormValues[],
  directory: TechnicianDirectoryItem[],
  filter: SummaryFilterOptions
): {
  staffSummaries: StaffPerformanceSummary[];
  overall: OverallSummaryMetrics;
  availableMonths: string[];
  availableYears: string[];
} {
  const monthsSet = new Set<string>();
  const yearsSet = new Set<string>();

  // Directory lookup map by normalized full name
  const directoryMap = new Map<string, TechnicianDirectoryItem>();
  for (const tech of directory) {
    const cleanName = String(tech.fullName || '').trim();
    if (cleanName) {
      directoryMap.set(cleanName, {
        fullName: cleanName,
        nickname: String(tech.nickname || '').trim(),
        email: String(tech.email || '').trim(),
      });
    }
  }

  interface MutableStaffAcc {
    staffName: string;
    totalJobs: number;
    leaderJobs: number;
    assistantJobs: number;
    cancelledJobs: number;
    totalMinutes: number;
    completedJobs: number;
    followUpJobs: number;
    pendingJobs: number;
    otherStatusJobs: number;
    sitesMap: Map<string, number>;
    jobTypesMap: Map<string, number>;
    latestDateKey: string;
    entries: StaffReportEntry[];
  }

  const staffAccMap = new Map<string, MutableStaffAcc>();

  const getOrCreateAcc = (name: string): MutableStaffAcc => {
    let acc = staffAccMap.get(name);
    if (!acc) {
      acc = {
        staffName: name,
        totalJobs: 0,
        leaderJobs: 0,
        assistantJobs: 0,
        cancelledJobs: 0,
        totalMinutes: 0,
        completedJobs: 0,
        followUpJobs: 0,
        pendingJobs: 0,
        otherStatusJobs: 0,
        sitesMap: new Map(),
        jobTypesMap: new Map(),
        latestDateKey: '',
        entries: [],
      };
      staffAccMap.set(name, acc);
    }
    return acc;
  };

  // Pre-seed directory technicians so optional "show 0-job staff" works seamlessly
  for (const [cleanName] of directoryMap) {
    getOrCreateAcc(cleanName);
  }

  let totalActiveReports = 0;
  let totalCancelledReports = 0;
  let totalTeamWorkMinutes = 0;
  let totalPersonManMinutes = 0;
  const overallSitesSet = new Set<string>();
  const overallJobTypesMap = new Map<string, number>();

  reports.forEach((report, idx) => {
    const dateInfo = parseReportDateInfo(report);
    if (dateInfo.monthKey) monthsSet.add(dateInfo.monthKey);
    if (dateInfo.yearKey) yearsSet.add(dateInfo.yearKey);

    if (!matchesPeriodFilter(dateInfo, filter)) {
      return;
    }

    const cancelled = isReportCancelled(report);
    const durationMinutes = parseWorkDurationMinutes(report);
    const rawStaffList = (report.staffNames || [])
      .map((n) => String(n || '').trim())
      .filter(Boolean);

    // Deduplicate names within a single report while preserving order (index 0 = leader)
    const uniqueStaffInReport: string[] = [];
    for (const n of rawStaffList) {
      if (!uniqueStaffInReport.includes(n)) {
        uniqueStaffInReport.push(n);
      }
    }

    const explicitLeader = String(report.leaderName || '').trim();
    const effectiveLeader = explicitLeader || uniqueStaffInReport[0] || '';

    if (cancelled) {
      totalCancelledReports += 1;
    } else {
      totalActiveReports += 1;
      totalTeamWorkMinutes += durationMinutes;
      const site = String(report.siteName || '').trim();
      if (site) overallSitesSet.add(site);
      const jType = String(report.jobType || 'ไม่ระบุประเภทงาน').trim();
      overallJobTypesMap.set(jType, (overallJobTypesMap.get(jType) || 0) + 1);
    }

    uniqueStaffInReport.forEach((personName, personIdx) => {
      const acc = getOrCreateAcc(personName);
      const role: 'leader' | 'assistant' =
        personName === effectiveLeader || (personIdx === 0 && !explicitLeader)
          ? 'leader'
          : 'assistant';

      acc.entries.push({
        key: `${report.reportId || 'R'}-${idx}-${personIdx}`,
        report,
        role,
        durationMinutes,
        parsedDate: dateInfo.date,
        dateKey: dateInfo.dateKey,
        isCancelled: cancelled,
      });

      if (cancelled) {
        acc.cancelledJobs += 1;
        return; // Do NOT count cancelled reports toward active performance
      }

      acc.totalJobs += 1;
      if (role === 'leader') {
        acc.leaderJobs += 1;
      } else {
        acc.assistantJobs += 1;
      }

      acc.totalMinutes += durationMinutes;
      totalPersonManMinutes += durationMinutes;

      const status = String(report.jobStatus || '').trim();
      if (status === 'งานเสร็จเรียบร้อย') {
        acc.completedJobs += 1;
      } else if (status === 'ต้องมีการติดตามผล') {
        acc.followUpJobs += 1;
      } else if (status === 'รอการดำเนินการ') {
        acc.pendingJobs += 1;
      } else {
        acc.otherStatusJobs += 1;
      }

      const site = String(report.siteName || '').trim();
      if (site) {
        acc.sitesMap.set(site, (acc.sitesMap.get(site) || 0) + 1);
      }

      const jType = String(report.jobType || 'ไม่ระบุประเภทงาน').trim();
      acc.jobTypesMap.set(jType, (acc.jobTypesMap.get(jType) || 0) + 1);

      if (dateInfo.dateKey && dateInfo.dateKey > acc.latestDateKey) {
        acc.latestDateKey = dateInfo.dateKey;
      }
    });
  });

  const staffSummaries: StaffPerformanceSummary[] = Array.from(staffAccMap.values()).map((acc) => {
    const dirInfo = directoryMap.get(acc.staffName);
    return {
      staffName: acc.staffName,
      nickname: dirInfo?.nickname || '',
      email: dirInfo?.email || '',
      isInternal: Boolean(dirInfo),
      totalJobs: acc.totalJobs,
      leaderJobs: acc.leaderJobs,
      assistantJobs: acc.assistantJobs,
      cancelledJobs: acc.cancelledJobs,
      totalMinutes: acc.totalMinutes,
      avgMinutesPerJob: acc.totalJobs > 0 ? Math.round(acc.totalMinutes / acc.totalJobs) : 0,
      completedJobs: acc.completedJobs,
      followUpJobs: acc.followUpJobs,
      pendingJobs: acc.pendingJobs,
      otherStatusJobs: acc.otherStatusJobs,
      uniqueSitesCount: acc.sitesMap.size,
      sitesBreakdown: toSortedBreakdown(acc.sitesMap),
      jobTypesBreakdown: toSortedBreakdown(acc.jobTypesMap),
      latestJobDate: acc.latestDateKey,
      entries: acc.entries,
    };
  });

  const activeStaffCount = staffSummaries.filter((s) => s.totalJobs > 0).length;
  const availableMonths = Array.from(monthsSet).sort((a, b) => b.localeCompare(a));
  const availableYears = Array.from(yearsSet).sort((a, b) => b.localeCompare(a));

  return {
    staffSummaries,
    overall: {
      totalActiveReports,
      totalCancelledReports,
      totalTeamWorkMinutes,
      totalPersonManMinutes,
      uniqueSitesServed: overallSitesSet.size,
      activeStaffCount,
      jobTypesOverall: toSortedBreakdown(overallJobTypesMap),
    },
    availableMonths,
    availableYears,
  };
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerCsvDownload(filename: string, rows: unknown[][]) {
  const csvBody = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  // Prepend UTF-8 BOM (\uFEFF) so Microsoft Excel renders Thai text cleanly
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Export per-staff aggregated summary table as Excel-compatible UTF-8 CSV.
 */
export function exportStaffSummaryCsv(
  staffList: StaffPerformanceSummary[],
  periodLabel: string
) {
  const headers = [
    'ลำดับ',
    'ชื่อ-นามสกุล',
    'ชื่อเล่น',
    'ประเภทบุคลากร',
    'จำนวนงานทั้งหมด (ไม่นับยกเลิก)',
    'หัวหน้างาน (ครั้ง)',
    'ผู้ช่วย (ครั้ง)',
    'เวลาทำงานรวม',
    'เวลาทำงานรวม (ชั่วโมงทศนิยม)',
    'เฉลี่ยต่อใบงาน (นาที)',
    'จำนวนไซต์ลูกค้าที่เข้า (แห่ง)',
    'งานเสร็จเรียบร้อย',
    'ต้องมีการติดตามผล',
    'รอการดำเนินการ',
    'สถานะอื่นๆ',
    'ใบงานที่ยกเลิก (ไม่นับรวม)',
    'แจกแจงประเภทงาน (Job Type)',
    'รายชื่อไซต์ลูกค้าที่เข้าปฏิบัติงาน',
  ];

  const rows: unknown[][] = [
    [`รายงานสรุปผลงานรายบุคคล (SIS Service Report) - ช่วงเวลา: ${periodLabel}`],
    [],
    headers,
  ];

  staffList.forEach((s, i) => {
    const jobTypeSummary = s.jobTypesBreakdown
      .map((j) => `${j.name} (${j.count})`)
      .join('; ');
    const siteSummary = s.sitesBreakdown
      .map((site) => `${site.name} (${site.count})`)
      .join('; ');

    rows.push([
      i + 1,
      s.staffName,
      s.nickname || '-',
      s.isInternal ? 'พนักงานประจำ' : 'ช่างสมทบ/ภายนอก',
      s.totalJobs,
      s.leaderJobs,
      s.assistantJobs,
      formatMinutesThai(s.totalMinutes),
      formatMinutesDecimalHours(s.totalMinutes),
      s.avgMinutesPerJob,
      s.uniqueSitesCount,
      s.completedJobs,
      s.followUpJobs,
      s.pendingJobs,
      s.otherStatusJobs,
      s.cancelledJobs,
      jobTypeSummary || '-',
      siteSummary || '-',
    ]);
  });

  const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  triggerCsvDownload(`SIS_Staff_Summary_${dateStamp}.csv`, rows);
}

/**
 * Export detailed job log (all staff or a single person) as Excel-compatible UTF-8 CSV.
 */
export function exportDetailedStaffJobsCsv(
  staffList: StaffPerformanceSummary[],
  periodLabel: string,
  filenamePrefix = 'SIS_Staff_Detailed_Jobs'
) {
  const headers = [
    'ชื่อผู้ปฏิบัติงาน',
    'ชื่อเล่น',
    'บทบาทในใบงาน',
    'นับเป็นผลงาน',
    'รหัสใบรายงาน (Report ID)',
    'วันที่ปฏิบัติงาน',
    'เวลาเริ่ม',
    'เวลาเลิก',
    'ระยะเวลาทำงาน',
    'ชั่วโมงทศนิยม',
    'ลูกค้า / ไซต์งาน',
    'ประเภทงาน (Job Type)',
    'สถานะงาน (Job Status)',
    'ทีมช่างทั้งหมดในใบงาน',
  ];

  const rows: unknown[][] = [
    [`รายละเอียดใบงานรายบุคคล (SIS Service Report) - ช่วงเวลา: ${periodLabel}`],
    [],
    headers,
  ];

  staffList.forEach((s) => {
    s.entries.forEach((entry) => {
      const r = entry.report;
      rows.push([
        s.staffName,
        s.nickname || '-',
        entry.role === 'leader' ? 'หัวหน้างาน' : 'ผู้ช่วย',
        entry.isCancelled ? 'ไม่นับ (ยกเลิกรายงาน)' : 'นับผลงาน',
        r.reportId || '-',
        entry.dateKey || r.dateTime || '-',
        r.startTime || '-',
        r.endTime || '-',
        formatMinutesThai(entry.durationMinutes),
        formatMinutesDecimalHours(entry.durationMinutes),
        r.siteName || '-',
        r.jobType || '-',
        entry.isCancelled ? 'ยกเลิกรายงาน' : r.jobStatus || '-',
        (r.staffNames || []).join(', '),
      ]);
    });
  });

  const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  triggerCsvDownload(`${filenamePrefix}_${dateStamp}.csv`, rows);
}
