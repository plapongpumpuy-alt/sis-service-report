"use client";

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Ban, Eye, Search, AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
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
  if (status === CANCELLED_STATUS) return 'bg-red-600 text-white';
  if (status === 'งานเสร็จเรียบร้อย') return 'bg-green-100 text-green-700';
  if (status === 'รอการดำเนินการ') return 'bg-yellow-100 text-yellow-700';
  if (status === 'ต้องมีการติดตามผล') return 'bg-red-100 text-red-700';
  return 'bg-gray-100 text-gray-700';
};

export default function CancelReportPage() {
  const [reports, setReports] = useState<ServiceReportFormValues[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'cancellable' | 'cancelled'>('cancellable');
  const [isLoading, setIsLoading] = useState(true);
  const [previewReport, setPreviewReport] = useState<ServiceReportFormValues | null>(null);
  const [cancellingReport, setCancellingReport] = useState<ServiceReportFormValues | null>(null);

  const loadReports = () => {
    setIsLoading(true);
    fetch('/api/history')
      .then((res) => res.json())
      .then((data) => {
        if (data.status === 'success') {
          setReports((data.data || []).map(formatHistoryReport));
        }
      })
      .catch((err) => console.error('Failed to load reports:', err))
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    loadReports();
  }, []);

  const handleCancelledSuccess = (updatedReport: ServiceReportFormValues) => {
    setReports((prev) =>
      prev.map((item) =>
        item.reportId === updatedReport.reportId ? updatedReport : item
      )
    );
    if (previewReport?.reportId === updatedReport.reportId) {
      setPreviewReport(updatedReport);
    }
  };

  const cancellableReports = reports.filter((r) => !isReportCancelled(r));
  const cancelledReports = reports.filter((r) => isReportCancelled(r));

  const baseList = activeTab === 'cancellable' ? cancellableReports : cancelledReports;

  const filteredList = baseList.filter((report) => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return true;
    return (
      (report.reportId || '').toLowerCase().includes(query) ||
      (report.siteName || '').toLowerCase().includes(query) ||
      (report.jobType || '').toLowerCase().includes(query) ||
      (report.jobStatus || '').toLowerCase().includes(query) ||
      (report.staffNames || []).join(' ').toLowerCase().includes(query) ||
      (report.cancelledBy || '').toLowerCase().includes(query) ||
      (report.cancelReason || '').toLowerCase().includes(query)
    );
  });

  return (
    <main className="min-h-screen p-4 sm:p-6 max-w-3xl mx-auto space-y-5">
      {/* Page Title & Info Banner */}
      <section className="bg-gradient-to-r from-red-600 to-rose-500 text-white p-5 rounded-2xl shadow-md space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Ban className="w-6 h-6" />
            <h2 className="font-extrabold text-xl">เมนูยกเลิกใบรายงาน (Cancel Report)</h2>
          </div>
          <button
            type="button"
            onClick={loadReports}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold transition-colors"
            title="รีเฟรชรายการ"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            รีเฟรช
          </button>
        </div>
        <p className="text-red-50 text-xs sm:text-sm leading-relaxed">
          ค้นหาและเลือกใบ Service Report ที่ต้องการยกเลิก ระบบจะเปลี่ยนสถานะเป็น{' '}
          <span className="font-bold underline">&ldquo;ยกเลิกรายงาน&rdquo;</span>{' '}
          ประทับตรา CANCELLED ลงในเอกสาร PDF และส่งอีเมลแจ้งผู้บริหารอัตโนมัติโดยยังคงเก็บประวัติไว้ตรวจสอบย้อนหลัง
        </p>
      </section>

      {/* Tabs + Search */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('cancellable')}
            className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all ${
              activeTab === 'cancellable'
                ? 'bg-red-600 text-white shadow-sm'
                : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>ใบงานที่ยกเลิกได้ ({cancellableReports.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cancelled')}
            className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all ${
              activeTab === 'cancelled'
                ? 'bg-slate-800 text-white shadow-sm'
                : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
            }`}
          >
            <AlertCircle className="w-4 h-4" />
            <span>ประวัติใบงานที่ยกเลิกแล้ว ({cancelledReports.length})</span>
          </button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="พิมพ์ค้นหา รหัสใบงาน (SR-...), ชื่อลูกค้า, ชื่อช่าง..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-red-500 bg-gray-50 focus:bg-white"
          />
        </div>
      </div>

      {/* Report List */}
      {isLoading ? (
        <div className="text-center py-14 text-gray-500 font-medium">
          กำลังดึงข้อมูลใบรายงานจากระบบ...
        </div>
      ) : filteredList.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center text-gray-500">
          {searchQuery
            ? 'ไม่พบใบรายงานที่ตรงกับคำค้นหา'
            : activeTab === 'cancellable'
            ? 'ไม่มีใบรายงานที่สามารถยกเลิกได้ในขณะนี้'
            : 'ยังไม่มีประวัติใบรายงานที่ถูกยกเลิก'}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredList.map((report, idx) => {
            const cancelMeta = parseCancelMetadata(report);
            return (
              <div
                key={report.reportId || idx}
                className={`p-5 rounded-2xl shadow-sm border transition-all ${
                  cancelMeta.isCancelled
                    ? 'bg-red-50/40 border-red-200'
                    : 'bg-white border-gray-100 hover:border-red-200'
                }`}
              >
                {/* Card Top */}
                <div className="flex justify-between items-start gap-2 mb-3">
                  <div>
                    <h3
                      className={`font-bold text-lg ${
                        cancelMeta.isCancelled ? 'text-red-700 line-through' : 'text-gray-900'
                      }`}
                    >
                      {report.reportId}
                    </h3>
                    <p className="text-xs sm:text-sm text-gray-500">
                      วันที่ออกใบงาน: {new Date(report.dateTime).toLocaleString('th-TH')}
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${getStatusBadgeColor(
                      cancelMeta.isCancelled ? CANCELLED_STATUS : report.jobStatus || ''
                    )}`}
                  >
                    {cancelMeta.isCancelled ? CANCELLED_STATUS : report.jobStatus}
                  </span>
                </div>

                {/* Details */}
                <div className="space-y-1 text-sm text-gray-700 mb-3">
                  <div>
                    <span className="font-semibold text-gray-800">ลูกค้า / ไซต์งาน:</span>{' '}
                    {report.siteName || '-'}
                  </div>
                  <div>
                    <span className="font-semibold text-gray-800">ประเภทงาน:</span>{' '}
                    {report.jobType || '-'}
                  </div>
                  <div>
                    <span className="font-semibold text-gray-800">ทีมช่าง:</span>{' '}
                    {(report.staffNames || []).join(', ') || '-'}
                  </div>
                </div>

                {/* Cancellation Audit Box (for cancelled tab) */}
                {cancelMeta.isCancelled && (
                  <div className="mb-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-900 space-y-1">
                    <div>
                      <span className="font-bold">ผู้ดำเนินการยกเลิก:</span>{' '}
                      {cancelMeta.cancelledBy || '-'}
                    </div>
                    <div>
                      <span className="font-bold">วันเวลาที่ยกเลิก:</span>{' '}
                      {cancelMeta.cancelledAt || '-'}
                    </div>
                    {cancelMeta.previousStatus && (
                      <div>
                        <span className="font-bold">สถานะก่อนยกเลิก:</span>{' '}
                        {cancelMeta.previousStatus}
                      </div>
                    )}
                    <div>
                      <span className="font-bold">เหตุผลการยกเลิก:</span>{' '}
                      {cancelMeta.cancelReason || '-'}
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPreviewReport(report)}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors"
                  >
                    <Eye className="w-4 h-4" />
                    {cancelMeta.isCancelled ? 'ดู PDF (ประทับตรายกเลิก)' : 'ตรวจสอบใบงาน (PDF)'}
                  </button>

                  {!cancelMeta.isCancelled && (
                    <button
                      type="button"
                      onClick={() => setCancellingReport(report)}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-red-600 text-white hover:bg-red-700 shadow-sm shadow-red-100 transition-colors"
                    >
                      <Ban className="w-4 h-4" />
                      ยกเลิกใบรายงานนี้
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* PDF Preview Modal */}
      {previewReport && (
        <PreviewModal
          isOpen={!!previewReport}
          onClose={() => setPreviewReport(null)}
          data={previewReport}
          onRequestCancel={(rep) => {
            setPreviewReport(null);
            setCancellingReport(rep);
          }}
        />
      )}

      {/* Cancel Confirmation Modal */}
      <CancelReportModal
        isOpen={!!cancellingReport}
        onClose={() => setCancellingReport(null)}
        report={cancellingReport}
        onCancelledSuccess={handleCancelledSuccess}
      />
    </main>
  );
}
