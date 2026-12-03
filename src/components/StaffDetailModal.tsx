"use client";

import React, { useState } from 'react';
import {
  X,
  Download,
  FileText,
  Crown,
  UserCheck,
  Clock,
  Building2,
  Search,
  Ban,
} from 'lucide-react';
import { ServiceReportFormValues } from '@/types/service-report';
import { CANCELLED_STATUS } from '@/lib/cancelHelper';
import {
  StaffPerformanceSummary,
  exportDetailedStaffJobsCsv,
  formatMinutesThai,
} from '@/lib/summaryHelper';

interface Props {
  staff: StaffPerformanceSummary | null;
  periodLabel: string;
  onClose: () => void;
  onPreviewReport: (report: ServiceReportFormValues) => void;
}

type RoleTab = 'active' | 'leader' | 'assistant' | 'cancelled';

const getStatusBadgeColor = (status: string, isCancelled: boolean) => {
  if (isCancelled || status === CANCELLED_STATUS) return 'bg-red-600 text-white';
  if (status === 'งานเสร็จเรียบร้อย') return 'bg-green-100 text-green-700';
  if (status === 'รอการดำเนินการ') return 'bg-yellow-100 text-yellow-700';
  if (status === 'ต้องมีการติดตามผล') return 'bg-red-100 text-red-700';
  return 'bg-gray-100 text-gray-700';
};

export default function StaffDetailModal({
  staff,
  periodLabel,
  onClose,
  onPreviewReport,
}: Props) {
  const [roleTab, setRoleTab] = useState<RoleTab>('active');
  const [searchQuery, setSearchQuery] = useState('');

  if (!staff) return null;

  const filteredEntries = staff.entries.filter((entry) => {
    if (roleTab === 'active' && entry.isCancelled) return false;
    if (roleTab === 'leader' && (entry.isCancelled || entry.role !== 'leader')) return false;
    if (roleTab === 'assistant' && (entry.isCancelled || entry.role !== 'assistant')) return false;
    if (roleTab === 'cancelled' && !entry.isCancelled) return false;

    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    const r = entry.report;
    return (
      (r.reportId || '').toLowerCase().includes(q) ||
      (r.siteName || '').toLowerCase().includes(q) ||
      (r.jobType || '').toLowerCase().includes(q) ||
      (r.jobStatus || '').toLowerCase().includes(q) ||
      (r.actionDetails || '').toLowerCase().includes(q)
    );
  });

  const handleExportPersonCsv = () => {
    const safeName = staff.staffName.replace(/\s+/g, '_');
    exportDetailedStaffJobsCsv([staff], periodLabel, `SIS_Jobs_${safeName}`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-5 backdrop-blur-sm">
      <div className="bg-white w-full max-w-3xl max-h-[90vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col border border-blue-100">
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-blue-700 to-indigo-600 text-white px-5 py-4 flex items-start sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-extrabold text-lg sm:text-xl">{staff.staffName}</h3>
              {staff.nickname ? (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-white/20 font-semibold">
                  ({staff.nickname})
                </span>
              ) : null}
            </div>
            <p className="text-blue-100 text-xs mt-0.5">
              ช่วงเวลา: {periodLabel} • นับผลงาน {staff.totalJobs} ใบงาน ({formatMinutesThai(staff.totalMinutes)})
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportPersonCsv}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-sm transition-colors"
              title="ดาวน์โหลดรายการใบงานของคนนี้เป็น CSV/Excel"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export CSV</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full text-blue-100 hover:text-white hover:bg-white/15 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Summary Mini Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3.5 bg-slate-50 border-b border-gray-200 text-xs">
          <div className="bg-white p-2.5 rounded-xl border border-gray-100 flex items-center gap-2">
            <Crown className="w-4 h-4 text-blue-600 shrink-0" />
            <div>
              <div className="text-gray-500">หัวหน้างาน</div>
              <div className="font-bold text-gray-900 text-sm">{staff.leaderJobs} งาน</div>
            </div>
          </div>
          <div className="bg-white p-2.5 rounded-xl border border-gray-100 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-sky-600 shrink-0" />
            <div>
              <div className="text-gray-500">ผู้ช่วย</div>
              <div className="font-bold text-gray-900 text-sm">{staff.assistantJobs} งาน</div>
            </div>
          </div>
          <div className="bg-white p-2.5 rounded-xl border border-gray-100 flex items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-600 shrink-0" />
            <div>
              <div className="text-gray-500">เวลารวม</div>
              <div className="font-bold text-gray-900 text-sm">{formatMinutesThai(staff.totalMinutes)}</div>
            </div>
          </div>
          <div className="bg-white p-2.5 rounded-xl border border-gray-100 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <div>
              <div className="text-gray-500">ไซต์ลูกค้า</div>
              <div className="font-bold text-gray-900 text-sm">{staff.uniqueSitesCount} แห่ง</div>
            </div>
          </div>
        </div>

        {/* Filter Tabs + Search */}
        <div className="p-3.5 border-b border-gray-100 space-y-2.5 bg-white">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setRoleTab('active')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                roleTab === 'active'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
              }`}
            >
              ใบงานที่นับผลงาน ({staff.totalJobs})
            </button>
            <button
              type="button"
              onClick={() => setRoleTab('leader')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                roleTab === 'leader'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
              }`}
            >
              เฉพาะหัวหน้างาน ({staff.leaderJobs})
            </button>
            <button
              type="button"
              onClick={() => setRoleTab('assistant')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                roleTab === 'assistant'
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
              }`}
            >
              เฉพาะผู้ช่วย ({staff.assistantJobs})
            </button>
            {staff.cancelledJobs > 0 ? (
              <button
                type="button"
                onClick={() => setRoleTab('cancelled')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all flex items-center gap-1 ${
                  roleTab === 'cancelled'
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                }`}
              >
                <Ban className="w-3 h-3" />
                ใบที่ยกเลิก ({staff.cancelledJobs})
              </button>
            ) : null}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหารหัสใบงาน, ชื่อลูกค้า, ประเภทงาน..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-gray-200 rounded-xl bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Scrollable Entries List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/60">
          {filteredEntries.length === 0 ? (
            <div className="text-center py-12 text-gray-500 text-sm">
              ไม่พบรายการใบงานในหมวดที่เลือก
            </div>
          ) : (
            filteredEntries.map((entry) => {
              const r = entry.report;
              const dateDisplay = r.dateTime
                ? new Date(r.dateTime).toLocaleString('th-TH')
                : entry.dateKey || '-';

              return (
                <div
                  key={entry.key}
                  className={`p-4 rounded-xl border bg-white shadow-sm transition-all ${
                    entry.isCancelled ? 'border-red-200 bg-red-50/30' : 'border-gray-100 hover:border-blue-200'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-bold text-sm sm:text-base ${
                          entry.isCancelled ? 'text-red-700 line-through' : 'text-gray-900'
                        }`}
                      >
                        {r.reportId || '-'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                          entry.role === 'leader'
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-sky-100 text-sky-700'
                        }`}
                      >
                        {entry.role === 'leader' ? 'หัวหน้างาน' : 'ผู้ช่วย'}
                      </span>
                      {entry.durationMinutes > 0 ? (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-50 text-indigo-700">
                          ⏱ {formatMinutesThai(entry.durationMinutes)}
                        </span>
                      ) : null}
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${getStatusBadgeColor(
                        r.jobStatus || '',
                        entry.isCancelled
                      )}`}
                    >
                      {entry.isCancelled ? CANCELLED_STATUS : r.jobStatus || '-'}
                    </span>
                  </div>

                  <div className="text-xs sm:text-sm text-gray-700 space-y-1">
                    <div>
                      <span className="font-semibold text-gray-800">ลูกค้า / ไซต์งาน:</span>{' '}
                      {r.siteName || '-'}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
                      <span>
                        <strong className="text-gray-700">ประเภทงาน:</strong> {r.jobType || '-'}
                      </span>
                      <span>
                        <strong className="text-gray-700">วันเวลา:</strong> {dateDisplay}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-gray-500 truncate">
                      ทีมช่าง: {(r.staffNames || []).join(', ') || '-'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onPreviewReport(r)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white transition-colors shrink-0"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      เปิดดู PDF
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-white border-t border-gray-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold text-sm transition-colors"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
