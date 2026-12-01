"use client";

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Ban, FileText } from 'lucide-react';
import { ServiceReportFormValues } from '@/types/service-report';
import {
  CANCELLED_STATUS,
  formatHistoryReport,
  isReportCancelled,
  parseCancelMetadata,
} from '@/lib/cancelHelper';

const PreviewModal = dynamic(() => import('@/components/pdf/PreviewModal'), { ssr: false });
const CancelReportModal = dynamic(() => import('@/components/CancelReportModal'), { ssr: false });

const getStatusBadgeColor = (status: string) => {
  if (status === CANCELLED_STATUS) return 'bg-red-600 text-white font-semibold';
  if (status === 'งานเสร็จเรียบร้อย') return 'bg-green-100 text-green-700';
  if (status === 'รอการดำเนินการ') return 'bg-yellow-100 text-yellow-700';
  if (status === 'ต้องมีการติดตามผล') return 'bg-red-100 text-red-700';
  return 'bg-gray-100 text-gray-700';
};

type FilterTab = 'all' | 'active' | 'cancelled';

export default function HistoryPage() {
  const [history, setHistory] = useState<ServiceReportFormValues[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [selectedReport, setSelectedReport] = useState<ServiceReportFormValues | null>(null);
  const [cancellingReport, setCancellingReport] = useState<ServiceReportFormValues | null>(null);

  useEffect(() => {
    fetch('/api/history')
      .then((res) => res.json())
      .then((data) => {
        if (data.status === 'success') {
          const formattedHistory = (data.data || []).map(formatHistoryReport);
          setHistory(formattedHistory);
        }
      })
      .catch((err) => console.error('Failed to load history:', err))
      .finally(() => setIsLoading(false));
  }, []);

  const handleCancelledSuccess = (updatedReport: ServiceReportFormValues) => {
    setHistory((prev) =>
      prev.map((item) =>
        item.reportId === updatedReport.reportId ? updatedReport : item
      )
    );
    if (selectedReport?.reportId === updatedReport.reportId) {
      setSelectedReport(updatedReport);
    }
  };

  const activeCount = history.filter((r) => !isReportCancelled(r)).length;
  const cancelledCount = history.filter((r) => isReportCancelled(r)).length;

  const filteredHistory = history.filter((report) => {
    const cancelled = isReportCancelled(report);
    if (filterTab === 'active' && cancelled) return false;
    if (filterTab === 'cancelled' && !cancelled) return false;

    const query = searchQuery.toLowerCase();
    if (!query) return true;
    return (
      (report.reportId || '').toLowerCase().includes(query) ||
      (report.siteName || '').toLowerCase().includes(query) ||
      (report.jobType || '').toLowerCase().includes(query) ||
      (report.jobStatus || '').toLowerCase().includes(query) ||
      (report.staffNames || []).join(' ').toLowerCase().includes(query)
    );
  });

  return (
    <main className="min-h-screen p-4 max-w-3xl mx-auto space-y-4">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-2">
        <h2 className="font-bold text-xl text-blue-700">ประวัติการทำงาน</h2>
        <input
          type="text"
          placeholder="ค้นหา Report ID, ชื่อลูกค้า, ชื่อช่าง..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="px-4 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 w-full sm:w-64"
        />
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-2 pb-2">
        <button
          type="button"
          onClick={() => setFilterTab('all')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all ${
            filterTab === 'all'
              ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
              : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'
          }`}
        >
          ทั้งหมด ({history.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterTab('active')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all ${
            filterTab === 'active'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
              : 'bg-white text-gray-600 border-gray-200 hover:border-emerald-300'
          }`}
        >
          ใบงานปกติ ({activeCount})
        </button>
        <button
          type="button"
          onClick={() => setFilterTab('cancelled')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all ${
            filterTab === 'cancelled'
              ? 'bg-red-600 text-white border-red-600 shadow-sm'
              : 'bg-white text-gray-600 border-gray-200 hover:border-red-300'
          }`}
        >
          ยกเลิกแล้ว ({cancelledCount})
        </button>
      </div>

      {isLoading ? (
        <p className="text-center text-gray-500 py-10">กำลังโหลดข้อมูล...</p>
      ) : filteredHistory.length === 0 ? (
        <p className="text-center text-gray-500 py-10">
          {searchQuery ? 'ไม่พบข้อมูลที่ค้นหา' : 'ยังไม่มีข้อมูลรายงาน'}
        </p>
      ) : (
        <div className="space-y-4">
          {filteredHistory.map((report, idx) => {
            const cancelMeta = parseCancelMetadata(report);
            return (
              <div
                key={report.reportId || idx}
                className={`p-5 rounded-2xl shadow-sm border cursor-pointer hover:shadow-md transition-all ${
                  cancelMeta.isCancelled
                    ? 'bg-red-50/40 border-red-200'
                    : 'bg-white border-gray-100'
                }`}
                onClick={() => setSelectedReport(report)}
              >
                <div className="flex justify-between items-start gap-2 mb-3">
                  <div>
                    <h3
                      className={`font-bold text-lg ${
                        cancelMeta.isCancelled
                          ? 'text-red-700 line-through'
                          : 'text-gray-900'
                      }`}
                    >
                      {report.reportId}
                    </h3>
                    <p className="text-sm text-gray-500">
                      {new Date(report.dateTime).toLocaleString('th-TH')}
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap ${getStatusBadgeColor(
                      cancelMeta.isCancelled ? CANCELLED_STATUS : report.jobStatus || ''
                    )}`}
                  >
                    {cancelMeta.isCancelled ? CANCELLED_STATUS : report.jobStatus}
                  </span>
                </div>

                <div className="text-sm text-gray-600 mb-1.5">
                  <span className="font-semibold text-gray-700">ลูกค้า:</span>{' '}
                  {report.siteName || '-'}
                </div>
                <div className="text-sm text-gray-600 mb-2">
                  <span className="font-semibold text-gray-700">ประเภทงาน:</span>{' '}
                  {report.jobType || '-'}
                </div>

                {cancelMeta.isCancelled && (
                  <div className="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-1">
                    <div>
                      <span className="font-bold">ผู้ยกเลิก:</span>{' '}
                      {cancelMeta.cancelledBy || '-'}{' '}
                      {cancelMeta.cancelledAt ? `(${cancelMeta.cancelledAt})` : ''}
                    </div>
                    <div>
                      <span className="font-bold">เหตุผล:</span>{' '}
                      {cancelMeta.cancelReason || '-'}
                    </div>
                  </div>
                )}

                <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600">
                    <FileText className="w-3.5 h-3.5" />
                    แตะเพื่อเปิดดู / ดาวน์โหลด PDF
                  </span>

                  {!cancelMeta.isCancelled && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCancellingReport(report);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 bg-red-50 border border-red-200 hover:bg-red-600 hover:text-white transition-colors"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      ยกเลิกใบงาน
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selectedReport && (
        <PreviewModal
          isOpen={!!selectedReport}
          onClose={() => setSelectedReport(null)}
          data={selectedReport}
          onRequestCancel={(rep) => {
            setSelectedReport(null);
            setCancellingReport(rep);
          }}
        />
      )}

      <CancelReportModal
        isOpen={!!cancellingReport}
        onClose={() => setCancellingReport(null)}
        report={cancellingReport}
        onCancelledSuccess={handleCancelledSuccess}
      />
    </main>
  );
}
