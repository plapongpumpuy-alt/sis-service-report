import { ServiceReportFormValues } from '@/types/service-report';

export const CANCELLED_STATUS = 'ยกเลิกรายงาน';
export const CANCEL_TAG_HEADER = '--- [ยกเลิกรายงาน] ---';

export function isReportCancelled(report?: Partial<ServiceReportFormValues> | null): boolean {
  if (!report) return false;
  const status = (report.jobStatus || '').trim();
  return (
    status === CANCELLED_STATUS ||
    status === 'ยกเลิก' ||
    status.toLowerCase() === 'cancelled' ||
    status.toLowerCase() === 'canceled' ||
    Boolean(report.cancelledAt) ||
    Boolean((report.actionDetails || '').includes(CANCEL_TAG_HEADER))
  );
}

export interface ParsedCancelMetadata {
  isCancelled: boolean;
  cancelledBy: string;
  cancelReason: string;
  cancelledAt: string;
  previousStatus: string;
  cleanActionDetails: string;
}

export function parseCancelMetadata(
  report?: Partial<ServiceReportFormValues> | null
): ParsedCancelMetadata {
  if (!report) {
    return {
      isCancelled: false,
      cancelledBy: '',
      cancelReason: '',
      cancelledAt: '',
      previousStatus: '',
      cleanActionDetails: '',
    };
  }

  const rawDetails = report.actionDetails || '';
  let cleanActionDetails = rawDetails;
  let parsedBy = report.cancelledBy || '';
  let parsedReason = report.cancelReason || '';
  let parsedAt = report.cancelledAt || '';
  let parsedPrevStatus = report.previousStatus || '';

  const markerIndex = rawDetails.indexOf(CANCEL_TAG_HEADER);
  if (markerIndex !== -1) {
    cleanActionDetails = rawDetails.slice(0, markerIndex).trimEnd();
    const cancelBlock = rawDetails.slice(markerIndex + CANCEL_TAG_HEADER.length).trim();
    const lines = cancelBlock.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('ผู้ยกเลิก:') && !parsedBy) {
        parsedBy = trimmed.replace('ผู้ยกเลิก:', '').trim();
      } else if (trimmed.startsWith('วันเวลายกเลิก:') && !parsedAt) {
        parsedAt = trimmed.replace('วันเวลายกเลิก:', '').trim();
      } else if (trimmed.startsWith('สถานะเดิม:') && !parsedPrevStatus) {
        parsedPrevStatus = trimmed.replace('สถานะเดิม:', '').trim();
      } else if (trimmed.startsWith('เหตุผล:') && !parsedReason) {
        parsedReason = trimmed.replace('เหตุผล:', '').trim();
      }
    }
  }

  return {
    isCancelled: isReportCancelled(report),
    cancelledBy: parsedBy,
    cancelReason: parsedReason,
    cancelledAt: parsedAt,
    previousStatus: parsedPrevStatus,
    cleanActionDetails,
  };
}

export function convertDriveUrl(url: string): string {
  if (!url) return url;
  if (url.startsWith('/api/image-proxy?')) return url;
  const match = url.match(/file\/d\/(.*?)\/view/);
  let directUrl = url;
  if (match) {
    directUrl = `https://drive.google.com/uc?export=view&id=${match[1]}`;
  }
  if (directUrl.startsWith('http')) {
    return `/api/image-proxy?url=${encodeURIComponent(directUrl)}`;
  }
  return directUrl;
}

export function formatHistoryReport(report: any): ServiceReportFormValues {
  const parsed = parseCancelMetadata(report);
  return {
    ...report,
    jobStatus: parsed.isCancelled ? CANCELLED_STATUS : report.jobStatus,
    cancelledBy: parsed.cancelledBy || report.cancelledBy,
    cancelReason: parsed.cancelReason || report.cancelReason,
    cancelledAt: parsed.cancelledAt || report.cancelledAt,
    previousStatus: parsed.previousStatus || report.previousStatus,
    photos: (report.photos || []).map(convertDriveUrl),
    technicianSignature: convertDriveUrl(report.technicianSignature),
    customerSignature: convertDriveUrl(report.customerSignature),
  };
}
