"use client";

import React, { useState, useEffect } from 'react';
import Swal from 'sweetalert2';
import { pdf } from '@react-pdf/renderer';
import { AlertTriangle, X, Ban } from 'lucide-react';
import { ServiceReportFormValues } from '@/types/service-report';
import SearchableSelect from './ui/SearchableSelect';
import { ReportDocument } from './pdf/ReportDocument';
import { CANCELLED_STATUS, CANCEL_TAG_HEADER } from '@/lib/cancelHelper';

interface StaffOption {
  fullName: string;
  nickname: string;
  email?: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  report: ServiceReportFormValues | null;
  onCancelledSuccess: (updatedReport: ServiceReportFormValues) => void;
}

const PRESET_REASONS = [
  'ออกใบรายงานซ้ำ',
  'เลือกชื่อลูกค้า / ไซต์งานผิด',
  'กรอกรายละเอียดการปฏิบัติงานผิด',
  'แนบรูปภาพหรือลายเซ็นผิดใบงาน',
  'ลูกค้าแจ้งเลื่อน / ยกเลิกหน้างาน',
];

export default function CancelReportModal({
  isOpen,
  onClose,
  report,
  onCancelledSuccess,
}: Props) {
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [isLoadingStaff, setIsLoadingStaff] = useState(false);
  const [cancelledBy, setCancelledBy] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCancelReason('');
    // Pre-select report's leader or first staff member for convenience
    const defaultStaff = report?.leaderName || report?.staffNames?.[0] || '';
    setCancelledBy(defaultStaff);

    if (staffOptions.length === 0) {
      setIsLoadingStaff(true);
      fetch('/api/options')
        .then((res) => res.json())
        .then((data) => {
          if (data.status === 'success') {
            setStaffOptions(data.technicians || []);
          }
        })
        .catch((err) => console.error('Failed to load staff options:', err))
        .finally(() => setIsLoadingStaff(false));
    }
  }, [isOpen, report, staffOptions.length]);

  if (!isOpen || !report) return null;

  const allStaffNames = Array.from(
    new Set([
      ...(report.staffNames || []),
      ...staffOptions.map((s) => s.fullName),
    ].filter(Boolean))
  );

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!cancelledBy.trim()) {
      Swal.fire('ข้อมูลไม่ครบ', 'กรุณาเลือกชื่อ "ผู้ดำเนินการยกเลิก"', 'warning');
      return;
    }
    if (!cancelReason.trim()) {
      Swal.fire('ข้อมูลไม่ครบ', 'กรุณาระบุ "เหตุผลการยกเลิกรายงาน"', 'warning');
      return;
    }

    const confirmRes = await Swal.fire({
      title: `ยืนยันยกเลิกใบงาน ${report.reportId}?`,
      html: `<div style="text-align:left;font-size:14px;line-height:1.6;">
        <b>ลูกค้า:</b> ${report.siteName || '-'}<br/>
        <b>ผู้ยกเลิก:</b> ${cancelledBy.trim()}<br/>
        <b>เหตุผล:</b> ${cancelReason.trim()}<br/><br/>
        <span style="color:#dc2626;">* เมื่อยกเลิกแล้ว สถานะใบงานจะเปลี่ยนเป็น "ยกเลิกรายงาน" ประทับตรา CANCELLED ในเอกสาร และส่งอีเมลแจ้งเตือนผู้บริหารทันที</span>
      </div>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'ยืนยันยกเลิกใบรายงาน',
      cancelButtonText: 'ย้อนกลับ',
    });

    if (!confirmRes.isConfirmed) return;

    try {
      setIsSubmitting(true);
      Swal.fire({
        title: 'กำลังยกเลิกใบรายงาน...',
        text: 'ระบบกำลังอัปเดตสถานะใน Google Sheets และส่งอีเมลแจ้งเตือน',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading();
        },
      });

      // Fetch authoritative server time first so the PDF stamp matches server timestamp
      let cancelledAt = new Date().toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' });
      try {
        const timeRes = await fetch('/api/time');
        const timeJson = await timeRes.json();
        if (timeJson.status === 'success' && timeJson.datetime) {
          cancelledAt = new Date(timeJson.datetime).toLocaleString('th-TH');
        }
      } catch {
        // Fallback to local Bangkok formatting
      }

      const previousStatus = report.jobStatus || '-';
      const updatedReportForPdf: ServiceReportFormValues = {
        ...report,
        jobStatus: CANCELLED_STATUS,
        cancelledBy: cancelledBy.trim(),
        cancelReason: cancelReason.trim(),
        cancelledAt,
        previousStatus,
      };

      let pdfBase64 = '';
      try {
        const blob = await pdf(<ReportDocument data={updatedReportForPdf} />).toBlob();
        pdfBase64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(blob);
        });
      } catch (pdfErr) {
        console.warn('Could not pre-generate cancelled PDF attachment:', pdfErr);
      }

      const involvedNames = Array.from(
        new Set([...(report.staffNames || []), cancelledBy.trim()])
      );
      const staffEmails = involvedNames
        .map((name) => staffOptions.find((s) => s.fullName === name)?.email)
        .filter(Boolean) as string[];

      const response = await fetch('/api/cancel-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportData: report,
          cancelledBy: cancelledBy.trim(),
          cancelReason: cancelReason.trim(),
          cancelledAt,
          staffEmails,
          pdfBase64,
        }),
      });

      const result = await response.json();

      if (result.code === 'NEED_GAS_UPDATE') {
        await Swal.fire({
          title: 'ต้องอัปเดต Google Apps Script 1 ครั้ง',
          html: `<div style="text-align:left;font-size:13.5px;line-height:1.65;">
            ระบบป้องกันไม่ให้ข้อมูลเดิมใน Google Sheets เสียหาย เนื่องจากสคริปต์ปลายทางยังไม่ได้เพิ่มฟังก์ชันยกเลิกครับ<br/><br/>
            <b>วิธีติดตั้ง (ทำครั้งเดียว):</b>
            <ol style="margin-top:6px;padding-left:18px;">
              <li>เปิดไฟล์โค้ด <code>google-apps-script/cancel-report.gs</code> ในโปรเจกต์</li>
              <li>คัดลอกไปวางใน Google Sheets &gt; <b>Extensions &gt; Apps Script</b></li>
              <li>กด <b>Deploy &gt; Manage deployments &gt; Edit (รูปดินสอ) &gt; New version &gt; Deploy</b></li>
            </ol>
          </div>`,
          icon: 'info',
          confirmButtonText: 'รับทราบ',
        });
        return;
      }

      if (result.status !== 'success') {
        Swal.fire('ไม่สามารถยกเลิกได้', result.message || 'เกิดข้อผิดพลาด', 'error');
        return;
      }

      const finalCancelledAt = result.cancelledAt || cancelledAt;
      const cancelFooter =
        `\n\n${CANCEL_TAG_HEADER}` +
        `\nผู้ยกเลิก: ${cancelledBy.trim()}` +
        `\nวันเวลายกเลิก: ${finalCancelledAt}` +
        `\nสถานะเดิม: ${previousStatus}` +
        `\nเหตุผล: ${cancelReason.trim()}`;

      const finalUpdatedReport: ServiceReportFormValues = {
        ...report,
        jobStatus: CANCELLED_STATUS,
        cancelledBy: cancelledBy.trim(),
        cancelReason: cancelReason.trim(),
        cancelledAt: finalCancelledAt,
        previousStatus,
        actionDetails: (report.actionDetails || '').includes(CANCEL_TAG_HEADER)
          ? report.actionDetails
          : `${report.actionDetails || ''}${cancelFooter}`,
      };

      onCancelledSuccess(finalUpdatedReport);
      onClose();

      const emailMsg =
        result.emailStatus === 'sent'
          ? 'บันทึกสถานะยกเลิกลง Google Sheets และส่งอีเมลแจ้งผู้บริหารเรียบร้อยแล้ว'
          : result.emailStatus === 'failed'
          ? `บันทึกสถานะยกเลิกสำเร็จ (แต่ส่งอีเมลแจ้งเตือนไม่ผ่าน: ${result.emailError})`
          : 'บันทึกสถานะยกเลิกลงระบบเรียบร้อยแล้ว';

      Swal.fire({
        title: 'ยกเลิกใบรายงานสำเร็จ!',
        text: emailMsg,
        icon: 'success',
        confirmButtonColor: '#2563eb',
      });
    } catch (error: any) {
      console.error(error);
      Swal.fire(
        'เกิดข้อผิดพลาด',
        'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้: ' + (error.message || String(error)),
        'error'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden border border-red-100 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-gradient-to-r from-red-600 to-rose-600 text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5" />
            <h3 className="font-bold text-lg">ยกเลิกใบรายงาน (Cancel Report)</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 rounded-full text-red-100 hover:text-white hover:bg-red-500/40 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleConfirmCancel} className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Report Summary Box */}
          <div className="bg-red-50/70 border border-red-100 rounded-xl p-4 space-y-1.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-bold text-base text-red-700">{report.reportId}</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-white border border-red-200 text-gray-700 font-medium">
                สถานะเดิม: {report.jobStatus || '-'}
              </span>
            </div>
            <p className="text-gray-700">
              <span className="font-semibold">ลูกค้า / ไซต์งาน:</span> {report.siteName || '-'}
            </p>
            <p className="text-gray-600 text-xs">
              <span className="font-semibold">วันที่ออกใบงาน:</span>{' '}
              {report.dateTime ? new Date(report.dateTime).toLocaleString('th-TH') : '-'}
            </p>
            {report.staffNames && report.staffNames.length > 0 && (
              <p className="text-gray-600 text-xs">
                <span className="font-semibold">ช่างผู้ปฏิบัติงาน:</span>{' '}
                {report.staffNames.join(', ')}
              </p>
            )}
          </div>

          {/* 1. Cancelled By */}
          <div>
            <label className="text-gray-800 font-semibold text-sm block mb-1.5">
              1. ชื่อผู้ดำเนินการยกเลิก <span className="text-red-500">*</span>
            </label>

            {report.staffNames && report.staffNames.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {report.staffNames.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setCancelledBy(name)}
                    className={`text-xs px-3 py-1.5 rounded-full border font-medium transition-all ${
                      cancelledBy === name
                        ? 'bg-red-600 text-white border-red-600 shadow-sm'
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:border-red-300'
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}

            <SearchableSelect
              options={allStaffNames}
              value={cancelledBy}
              onChange={setCancelledBy}
              placeholder={
                isLoadingStaff ? 'กำลังโหลดรายชื่อพนักงาน...' : 'ค้นหาหรือเลือกชื่อผู้ยกเลิก...'
              }
            />
          </div>

          {/* 2. Cancel Reason */}
          <div>
            <label className="text-gray-800 font-semibold text-sm block mb-1.5">
              2. เหตุผลการยกเลิกรายงาน <span className="text-red-500">*</span>
            </label>

            <div className="flex flex-wrap gap-1.5 mb-2.5">
              {PRESET_REASONS.map((preset) => {
                const isSelected = cancelReason === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCancelReason(preset)}
                    className={`text-xs px-3 py-1.5 rounded-full border transition-all ${
                      isSelected
                        ? 'bg-red-50 border-red-500 text-red-700 font-medium ring-1 ring-red-500'
                        : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>

            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="แตะเลือกเหตุผลด้านบน หรือพิมพ์รายละเอียดเพิ่มเติม..."
              className="w-full border border-gray-300 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          {/* Footer Buttons */}
          <div className="flex gap-3 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 py-3 rounded-xl bg-gray-100 text-gray-700 font-semibold text-sm hover:bg-gray-200 transition-colors"
            >
              ปิดหน้าต่าง
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-[1.4] py-3 rounded-xl bg-red-600 text-white font-bold text-sm hover:bg-red-700 disabled:bg-red-400 transition-colors flex items-center justify-center gap-2 shadow-md shadow-red-100"
            >
              <Ban className="w-4 h-4" />
              {isSubmitting ? 'กำลังดำเนินการ...' : 'ยืนยันยกเลิกรายงาน'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
