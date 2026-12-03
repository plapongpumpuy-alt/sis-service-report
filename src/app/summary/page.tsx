"use client";

import React, { useState, useEffect, useMemo } from 'react';
import dynamic from 'next/dynamic';
import {
  BarChart3,
  Download,
  RefreshCw,
  Search,
  Crown,
  UserCheck,
  Clock,
  Building2,
  Users,
  FileCheck2,
  Calendar,
  ChevronRight,
  Briefcase,
  Award,
  Ban,
} from 'lucide-react';
import { ServiceReportFormValues } from '@/types/service-report';
import { formatHistoryReport } from '@/lib/cancelHelper';
import {
  PeriodFilterMode,
  StaffPerformanceSummary,
  TechnicianDirectoryItem,
  buildStaffPerformanceSummary,
  exportDetailedStaffJobsCsv,
  exportStaffSummaryCsv,
  formatMinutesThai,
  formatThaiMonthLabel,
} from '@/lib/summaryHelper';
import StaffDetailModal from '@/components/StaffDetailModal';

const PreviewModal = dynamic(() => import('@/components/pdf/PreviewModal'), { ssr: false });

type SortByOption = 'totalJobs' | 'totalMinutes' | 'leaderJobs' | 'uniqueSites' | 'name';
type PersonnelFilter = 'all' | 'internal' | 'external';

export default function SummaryPage() {
  const [reports, setReports] = useState<ServiceReportFormValues[]>([]);
  const [directory, setDirectory] = useState<TechnicianDirectoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Period filter state
  const [periodMode, setPeriodMode] = useState<PeriodFilterMode>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [selectedYear, setSelectedYear] = useState<string>(() => String(new Date().getFullYear()));
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Search, sort & display toggles
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortByOption>('totalJobs');
  const [personnelFilter, setPersonnelFilter] = useState<PersonnelFilter>('all');
  const [includeZeroJobStaff, setIncludeZeroJobStaff] = useState(false);
  const [expandedSitesStaff, setExpandedSitesStaff] = useState<Record<string, boolean>>({});

  // Drill-down & PDF preview state
  const [selectedStaffName, setSelectedStaffName] = useState<string | null>(null);
  const [previewReport, setPreviewReport] = useState<ServiceReportFormValues | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      const [historyRes, optionsRes] = await Promise.all([
        fetch('/api/history'),
        fetch('/api/options'),
      ]);

      const [historyJson, optionsJson] = await Promise.all([
        historyRes.json(),
        optionsRes.json(),
      ]);

      if (historyJson.status === 'success') {
        const formatted = (historyJson.data || []).map(formatHistoryReport);
        setReports(formatted);
      } else {
        setLoadError(historyJson.message || 'ไม่สามารถดึงข้อมูลประวัติใบงานได้');
      }

      if (optionsJson.status === 'success') {
        setDirectory(optionsJson.technicians || []);
      }
    } catch (err: any) {
      console.error('Summary load error:', err);
      setLoadError('เชื่อมต่อข้อมูลไม่สำเร็จ กรุณาลองกดรีเฟรชอีกครั้ง');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const { staffSummaries, overall, availableMonths, availableYears } = useMemo(
    () =>
      buildStaffPerformanceSummary(reports, directory, {
        mode: periodMode,
        selectedMonth,
        selectedYear,
        startDate,
        endDate,
      }),
    [reports, directory, periodMode, selectedMonth, selectedYear, startDate, endDate]
  );

  // Sync default month/year to latest available when switching mode if current has no data
  const handleSelectMode = (mode: PeriodFilterMode) => {
    setPeriodMode(mode);
    if (mode === 'month' && availableMonths.length > 0 && !availableMonths.includes(selectedMonth)) {
      setSelectedMonth(availableMonths[0]);
    }
    if (mode === 'year' && availableYears.length > 0 && !availableYears.includes(selectedYear)) {
      setSelectedYear(availableYears[0]);
    }
  };

  const periodLabel = useMemo(() => {
    if (periodMode === 'all') return 'ข้อมูลทั้งหมด';
    if (periodMode === 'month') return selectedMonth ? formatThaiMonthLabel(selectedMonth) : 'รายเดือน';
    if (periodMode === 'year') {
      const ce = Number(selectedYear);
      return ce ? `ปี พ.ศ. ${ce + 543} (${ce})` : 'รายปี';
    }
    if (periodMode === 'custom') {
      if (startDate && endDate) return `${startDate} ถึง ${endDate}`;
      if (startDate) return `ตั้งแต่ ${startDate}`;
      if (endDate) return `ถึง ${endDate}`;
      return 'กำหนดช่วงวันที่';
    }
    return 'ข้อมูลทั้งหมด';
  }, [periodMode, selectedMonth, selectedYear, startDate, endDate]);

  const filteredAndSortedStaff = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();

    return staffSummaries
      .filter((s) => {
        if (!includeZeroJobStaff && s.totalJobs === 0 && s.cancelledJobs === 0) return false;
        if (personnelFilter === 'internal' && !s.isInternal) return false;
        if (personnelFilter === 'external' && s.isInternal) return false;

        if (!q) return true;
        return (
          s.staffName.toLowerCase().includes(q) ||
          s.nickname.toLowerCase().includes(q) ||
          s.sitesBreakdown.some((site) => site.name.toLowerCase().includes(q)) ||
          s.jobTypesBreakdown.some((jt) => jt.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === 'totalJobs') {
          return (
            b.totalJobs - a.totalJobs ||
            b.leaderJobs - a.leaderJobs ||
            b.totalMinutes - a.totalMinutes ||
            a.staffName.localeCompare(b.staffName, 'th')
          );
        }
        if (sortBy === 'totalMinutes') {
          return (
            b.totalMinutes - a.totalMinutes ||
            b.totalJobs - a.totalJobs ||
            a.staffName.localeCompare(b.staffName, 'th')
          );
        }
        if (sortBy === 'leaderJobs') {
          return (
            b.leaderJobs - a.leaderJobs ||
            b.totalJobs - a.totalJobs ||
            a.staffName.localeCompare(b.staffName, 'th')
          );
        }
        if (sortBy === 'uniqueSites') {
          return (
            b.uniqueSitesCount - a.uniqueSitesCount ||
            b.totalJobs - a.totalJobs ||
            a.staffName.localeCompare(b.staffName, 'th')
          );
        }
        return a.staffName.localeCompare(b.staffName, 'th');
      });
  }, [staffSummaries, includeZeroJobStaff, personnelFilter, searchQuery, sortBy]);

  const maxJobsAmongFiltered = useMemo(
    () => Math.max(1, ...filteredAndSortedStaff.map((s) => s.totalJobs)),
    [filteredAndSortedStaff]
  );

  const activeModalStaff: StaffPerformanceSummary | null = useMemo(
    () =>
      selectedStaffName
        ? staffSummaries.find((s) => s.staffName === selectedStaffName) || null
        : null,
    [selectedStaffName, staffSummaries]
  );

  const toggleExpandSites = (staffName: string) => {
    setExpandedSitesStaff((prev) => ({ ...prev, [staffName]: !prev[staffName] }));
  };

  return (
    <main className="min-h-screen p-4 sm:p-6 max-w-5xl mx-auto space-y-5">
      {/* 1. Hero Header + Export Actions */}
      <section className="bg-gradient-to-r from-blue-700 via-indigo-600 to-blue-600 text-white p-5 sm:p-6 rounded-2xl shadow-md space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <BarChart3 className="w-6 h-6 text-blue-100" />
              <h2 className="font-extrabold text-xl sm:text-2xl">
                สรุปผลงานรายบุคคล (Staff Performance)
              </h2>
            </div>
            <p className="text-blue-100 text-xs sm:text-sm">
              ประมวลผลจากข้อมูลใบ Service Report จริง แยกบทบาทหัวหน้างาน/ผู้ช่วย ชั่วโมงทำงาน ประเภทงาน และไซต์ลูกค้า (ตัดใบที่ยกเลิกรายงานออกอัตโนมัติ)
            </p>
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={isLoading}
            className="self-start sm:self-auto flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold transition-colors shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            รีเฟรชข้อมูล
          </button>
        </div>

        {/* Export CSV / Excel Buttons */}
        <div className="pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-blue-100 flex items-center gap-1.5">
            <Calendar className="w-4 h-4" />
            <span>
              ช่วงเวลาที่แสดงผล: <strong className="text-white">{periodLabel}</strong>
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isLoading || filteredAndSortedStaff.length === 0}
              onClick={() => exportStaffSummaryCsv(filteredAndSortedStaff, periodLabel)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition-colors"
            >
              <Download className="w-4 h-4" />
              ดาวน์โหลดสรุปรายคน (Excel/CSV)
            </button>
            <button
              type="button"
              disabled={isLoading || filteredAndSortedStaff.length === 0}
              onClick={() => exportDetailedStaffJobsCsv(filteredAndSortedStaff, periodLabel)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-blue-700 hover:bg-blue-50 disabled:opacity-50 text-xs font-bold shadow-sm transition-colors"
            >
              <Download className="w-4 h-4" />
              ดาวน์โหลดรายละเอียดทุกใบงาน (CSV)
            </button>
          </div>
        </div>
      </section>

      {/* 2. Period Filter & Search Controls */}
      <section className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 space-y-4">
        {/* Period Mode Selector */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'ทั้งหมด' },
                { id: 'month', label: 'รายเดือน' },
                { id: 'year', label: 'รายปี' },
                { id: 'custom', label: 'กำหนดช่วงวันที่' },
              ] as { id: PeriodFilterMode; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectMode(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  periodMode === tab.id
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Contextual Date Pickers */}
          {periodMode === 'month' ? (
            <div className="flex flex-wrap items-center gap-2">
              {availableMonths.length > 0 ? (
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="border border-gray-300 rounded-xl px-3 py-2 text-xs sm:text-sm bg-white font-medium text-gray-800 outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {availableMonths.map((m) => (
                    <option key={m} value={m}>
                      {formatThaiMonthLabel(m)}
                    </option>
                  ))}
                </select>
              ) : null}
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="border border-gray-300 rounded-xl px-3 py-1.5 text-xs sm:text-sm bg-gray-50 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          ) : null}

          {periodMode === 'year' ? (
            <div className="flex items-center gap-2">
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="border border-gray-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm bg-white font-medium text-gray-800 outline-none focus:ring-2 focus:ring-blue-500"
              >
                {(availableYears.length > 0 ? availableYears : [String(new Date().getFullYear())]).map(
                  (y) => (
                    <option key={y} value={y}>
                      พ.ศ. {Number(y) + 543} ({y})
                    </option>
                  )
                )}
              </select>
            </div>
          ) : null}

          {periodMode === 'custom' ? (
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
              <div className="flex items-center gap-1.5">
                <span className="text-gray-600 font-medium">ตั้งแต่:</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="border border-gray-300 rounded-xl px-3 py-1.5 bg-gray-50 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-gray-600 font-medium">ถึง:</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="border border-gray-300 rounded-xl px-3 py-1.5 bg-gray-50 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          ) : null}
        </div>

        {/* Search, Personnel Filter & Sort Row */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-3 border-t border-gray-100">
          <div className="sm:col-span-5 relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาชื่อช่าง, ชื่อเล่น, ชื่อลูกค้า หรือประเภทงาน..."
              className="w-full pl-10 pr-3 py-2.5 border border-gray-200 rounded-xl text-xs sm:text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              value={personnelFilter}
              onChange={(e) => setPersonnelFilter(e.target.value as PersonnelFilter)}
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-xs sm:text-sm bg-gray-50 font-medium text-gray-700 outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">บุคลากร: ทั้งหมด</option>
              <option value="internal">เฉพาะพนักงานประจำ</option>
              <option value="external">เฉพาะช่างสมทบ / ภายนอก</option>
            </select>
          </div>

          <div className="sm:col-span-4">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortByOption)}
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-xs sm:text-sm bg-gray-50 font-medium text-gray-700 outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="totalJobs">เรียงตาม: จำนวนงานมากสุด</option>
              <option value="totalMinutes">เรียงตาม: ชั่วโมงทำงานรวมมากสุด</option>
              <option value="leaderJobs">เรียงตาม: เป็นหัวหน้างานมากสุด</option>
              <option value="uniqueSites">เรียงตาม: ไซต์ลูกค้าหลากหลายสุด</option>
              <option value="name">เรียงตาม: ชื่อ ก - ฮ</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-gray-600">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeZeroJobStaff}
              onChange={(e) => setIncludeZeroJobStaff(e.target.checked)}
              className="w-4 h-4 rounded text-blue-600 border-gray-300 focus:ring-blue-500"
            />
            <span>แสดงรายชื่อพนักงานในระบบที่ยังไม่มีใบงานในช่วงเวลานี้ด้วย</span>
          </label>
          <span className="font-medium text-gray-500">
            แสดง {filteredAndSortedStaff.length} คน
          </span>
        </div>
      </section>

      {/* 3. Loading / Error / Content */}
      {isLoading ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-14 text-center text-gray-500 font-medium">
          กำลังประมวลผลข้อมูลสรุปผลงานจากใบ Service Report...
        </div>
      ) : loadError ? (
        <div className="bg-red-50 rounded-2xl border border-red-200 p-8 text-center text-red-700 space-y-3">
          <p className="font-semibold">{loadError}</p>
          <button
            type="button"
            onClick={loadData}
            className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700"
          >
            ลองใหม่อีกครั้ง
          </button>
        </div>
      ) : (
        <>
          {/* 3.1 Executive KPI Cards */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-gray-500">ใบงานที่นับผลงาน</span>
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <FileCheck2 className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-extrabold text-gray-900">
                {overall.totalActiveReports}{' '}
                <span className="text-xs font-medium text-gray-500">ใบงาน</span>
              </div>
              {overall.totalCancelledReports > 0 ? (
                <p className="text-[11px] text-red-600 mt-1">
                  ตัดใบยกเลิกออก {overall.totalCancelledReports} ใบ
                </p>
              ) : (
                <p className="text-[11px] text-emerald-600 mt-1">ไม่มีใบงานที่ถูกยกเลิก</p>
              )}
            </div>

            <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-gray-500">ชั่วโมงปฏิบัติงานรวม</span>
                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-extrabold text-gray-900">
                {formatMinutesThai(overall.totalPersonManMinutes)}
              </div>
              <p className="text-[11px] text-gray-500 mt-1">
                เวลาหน้างานของทีม: {formatMinutesThai(overall.totalTeamWorkMinutes)}
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-gray-500">ไซต์ลูกค้าที่เข้าดูแล</span>
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                  <Building2 className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-extrabold text-gray-900">
                {overall.uniqueSitesServed}{' '}
                <span className="text-xs font-medium text-gray-500">แห่ง</span>
              </div>
              <p className="text-[11px] text-gray-500 mt-1">นับเฉพาะลูกค้าที่ไม่ซ้ำกัน</p>
            </div>

            <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-gray-500">ผู้ปฏิบัติงานที่มีผลงาน</span>
                <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-extrabold text-gray-900">
                {overall.activeStaffCount}{' '}
                <span className="text-xs font-medium text-gray-500">คน</span>
              </div>
              <p className="text-[11px] text-gray-500 mt-1">รวมพนักงานประจำและช่างสมทบ</p>
            </div>
          </section>

          {/* 3.2 Visual Comparison Chart (Stacked Leader + Assistant Bars) */}
          {filteredAndSortedStaff.some((s) => s.totalJobs > 0) ? (
            <section className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-blue-600" />
                  <h3 className="font-bold text-base text-gray-900">
                    เปรียบเทียบสัดส่วนผลงานรายบุคคล
                  </h3>
                </div>
                <div className="flex items-center gap-4 text-xs font-medium text-gray-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-blue-600 inline-block" />
                    หัวหน้างาน
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-sky-400 inline-block" />
                    ผู้ช่วย
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                {filteredAndSortedStaff
                  .filter((s) => s.totalJobs > 0)
                  .map((s) => {
                    const leaderPct = (s.leaderJobs / maxJobsAmongFiltered) * 100;
                    const assistantPct = (s.assistantJobs / maxJobsAmongFiltered) * 100;
                    return (
                      <button
                        key={s.staffName}
                        type="button"
                        onClick={() => setSelectedStaffName(s.staffName)}
                        className="w-full text-left group hover:bg-slate-50 p-2 rounded-xl transition-colors"
                      >
                        <div className="flex items-center justify-between text-xs sm:text-sm mb-1 gap-2">
                          <span className="font-semibold text-gray-800 group-hover:text-blue-700 truncate">
                            {s.staffName}{' '}
                            {s.nickname ? (
                              <span className="text-gray-400 font-normal">({s.nickname})</span>
                            ) : null}
                          </span>
                          <span className="text-xs font-bold text-gray-700 shrink-0">
                            {s.totalJobs} งาน{' '}
                            <span className="text-gray-400 font-normal">
                              ({formatMinutesThai(s.totalMinutes)})
                            </span>
                          </span>
                        </div>
                        <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden flex">
                          {leaderPct > 0 ? (
                            <div
                              style={{ width: `${leaderPct}%` }}
                              className="bg-blue-600 h-full transition-all"
                              title={`หัวหน้างาน ${s.leaderJobs} งาน`}
                            />
                          ) : null}
                          {assistantPct > 0 ? (
                            <div
                              style={{ width: `${assistantPct}%` }}
                              className="bg-sky-400 h-full transition-all"
                              title={`ผู้ช่วย ${s.assistantJobs} งาน`}
                            />
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
              </div>
            </section>
          ) : null}

          {/* 3.3 Individual Staff Detailed Performance Cards */}
          {filteredAndSortedStaff.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-gray-500">
              ไม่พบข้อมูลผลงานพนักงานตามเงื่อนไขที่เลือก
            </div>
          ) : (
            <section className="space-y-4">
              {filteredAndSortedStaff.map((staff, idx) => {
                const isSitesExpanded = Boolean(expandedSitesStaff[staff.staffName]);
                const displayedSites = isSitesExpanded
                  ? staff.sitesBreakdown
                  : staff.sitesBreakdown.slice(0, 5);

                return (
                  <div
                    key={staff.staffName}
                    className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:border-blue-200 transition-all"
                  >
                    {/* Card Header */}
                    <div className="p-4 sm:p-5 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-50 to-white">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-extrabold text-sm shrink-0 ${
                            idx === 0 && staff.totalJobs > 0
                              ? 'bg-amber-100 text-amber-700 ring-1 ring-amber-300'
                              : idx === 1 && staff.totalJobs > 0
                              ? 'bg-slate-200 text-slate-700'
                              : idx === 2 && staff.totalJobs > 0
                              ? 'bg-orange-100 text-orange-700'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          #{idx + 1}
                        </div>

                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-extrabold text-base sm:text-lg text-gray-900">
                              {staff.staffName}
                            </h3>
                            {staff.nickname ? (
                              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
                                {staff.nickname}
                              </span>
                            ) : null}
                            <span
                              className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                                staff.isInternal
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-purple-50 text-purple-700 border border-purple-200'
                              }`}
                            >
                              {staff.isInternal ? 'พนักงานประจำ' : 'ช่างสมทบ/ภายนอก'}
                            </span>
                          </div>
                          {staff.email ? (
                            <p className="text-xs text-gray-500 mt-0.5">{staff.email}</p>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <div className="text-right">
                          <div className="text-xl sm:text-2xl font-extrabold text-blue-700 leading-none">
                            {staff.totalJobs}{' '}
                            <span className="text-xs font-semibold text-gray-500">ใบงาน</span>
                          </div>
                          <div className="text-xs text-gray-500 mt-1">
                            รวม {formatMinutesThai(staff.totalMinutes)}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="p-4 sm:p-5 space-y-4">
                      {/* 4 Role & Time Metric Boxes */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                        <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-100">
                          <div className="flex items-center gap-1.5 text-blue-700 font-semibold mb-1">
                            <Crown className="w-3.5 h-3.5" />
                            <span>หัวหน้างาน</span>
                          </div>
                          <div className="text-lg font-extrabold text-gray-900">
                            {staff.leaderJobs} <span className="text-xs font-normal">งาน</span>
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-100">
                          <div className="flex items-center gap-1.5 text-sky-700 font-semibold mb-1">
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>ผู้ช่วย</span>
                          </div>
                          <div className="text-lg font-extrabold text-gray-900">
                            {staff.assistantJobs} <span className="text-xs font-normal">งาน</span>
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-indigo-50/60 border border-indigo-100">
                          <div className="flex items-center gap-1.5 text-indigo-700 font-semibold mb-1">
                            <Clock className="w-3.5 h-3.5" />
                            <span>ชั่วโมงทำงาน</span>
                          </div>
                          <div className="text-sm sm:text-base font-extrabold text-gray-900">
                            {formatMinutesThai(staff.totalMinutes)}
                          </div>
                          <div className="text-[11px] text-gray-500">
                            เฉลี่ย {formatMinutesThai(staff.avgMinutesPerJob)}/งาน
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-100">
                          <div className="flex items-center gap-1.5 text-emerald-700 font-semibold mb-1">
                            <Building2 className="w-3.5 h-3.5" />
                            <span>ไซต์ลูกค้าที่เข้า</span>
                          </div>
                          <div className="text-lg font-extrabold text-gray-900">
                            {staff.uniqueSitesCount}{' '}
                            <span className="text-xs font-normal">แห่ง</span>
                          </div>
                        </div>
                      </div>

                      {/* Job Status Breakdown Pills */}
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-gray-600">สถานะงาน:</span>
                        <span className="px-2.5 py-1 rounded-full bg-green-100 text-green-800 font-semibold">
                          งานเสร็จเรียบร้อย: {staff.completedJobs}
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-800 font-semibold">
                          ต้องมีการติดตามผล: {staff.followUpJobs}
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-yellow-100 text-yellow-800 font-semibold">
                          รอการดำเนินการ: {staff.pendingJobs}
                        </span>
                        {staff.otherStatusJobs > 0 ? (
                          <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 font-semibold">
                            อื่นๆ: {staff.otherStatusJobs}
                          </span>
                        ) : null}
                        {staff.cancelledJobs > 0 ? (
                          <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-medium inline-flex items-center gap-1">
                            <Ban className="w-3 h-3" />
                            ยกเลิก {staff.cancelledJobs} ใบ (ไม่นับรวม)
                          </span>
                        ) : null}
                      </div>

                      {/* 2-Column Breakdown: Job Types & Customer Sites */}
                      {staff.totalJobs > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
                          {/* Job Type Breakdown */}
                          <div className="space-y-2">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-gray-700">
                              <Briefcase className="w-3.5 h-3.5 text-blue-600" />
                              <span>แจกแจงประเภทงาน (Job Type)</span>
                            </div>
                            <div className="space-y-1.5">
                              {staff.jobTypesBreakdown.map((jt) => {
                                const pct = Math.round((jt.count / staff.totalJobs) * 100);
                                return (
                                  <div key={jt.name} className="text-xs">
                                    <div className="flex justify-between text-gray-700 mb-0.5 gap-2">
                                      <span className="truncate">{jt.name}</span>
                                      <span className="font-bold text-gray-900 shrink-0">
                                        {jt.count} งาน ({pct}%)
                                      </span>
                                    </div>
                                    <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                      <div
                                        style={{ width: `${pct}%` }}
                                        className="h-full bg-indigo-500 rounded-full"
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Customer Sites Breakdown */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs font-bold text-gray-700">
                              <span className="inline-flex items-center gap-1.5">
                                <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                                ไซต์ลูกค้าที่เข้าปฏิบัติงาน ({staff.uniqueSitesCount} แห่ง)
                              </span>
                              {staff.sitesBreakdown.length > 5 ? (
                                <button
                                  type="button"
                                  onClick={() => toggleExpandSites(staff.staffName)}
                                  className="text-blue-600 hover:underline font-semibold"
                                >
                                  {isSitesExpanded
                                    ? 'ย่อรายการ'
                                    : `ดูทั้งหมด (${staff.sitesBreakdown.length})`}
                                </button>
                              ) : null}
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {displayedSites.map((site) => (
                                <span
                                  key={site.name}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-gray-200 text-xs text-gray-700"
                                >
                                  <span className="truncate max-w-[210px]">{site.name}</span>
                                  <strong className="text-emerald-700">×{site.count}</strong>
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      ) : null}

                      {/* Footer Drill-down Action */}
                      <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-2">
                        <span className="text-xs text-gray-500">
                          {staff.latestJobDate
                            ? `ออกงานล่าสุด: ${staff.latestJobDate}`
                            : 'ไม่มีประวัติการออกงานในช่วงเวลานี้'}
                        </span>

                        <button
                          type="button"
                          disabled={staff.entries.length === 0}
                          onClick={() => setSelectedStaffName(staff.staffName)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-blue-600 text-white hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-400 shadow-sm transition-colors"
                        >
                          <span>ดูรายการใบงาน ({staff.entries.length})</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </>
      )}

      {/* Per-Staff Drill-Down Modal */}
      <StaffDetailModal
        staff={activeModalStaff}
        periodLabel={periodLabel}
        onClose={() => setSelectedStaffName(null)}
        onPreviewReport={(rep) => setPreviewReport(rep)}
      />

      {/* PDF Preview Modal */}
      {previewReport ? (
        <PreviewModal
          isOpen={!!previewReport}
          onClose={() => setPreviewReport(null)}
          data={previewReport}
        />
      ) : null}
    </main>
  );
}
