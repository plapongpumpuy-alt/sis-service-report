import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { GOOGLE_SCRIPT_URL, DEFAULT_MANAGEMENT_EMAILS } from '@/lib/config';
import { CANCELLED_STATUS } from '@/lib/cancelHelper';

function getBangkokTimestamp(): string {
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(new Date());
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      reportData,
      cancelledBy,
      cancelReason,
      cancelledAt: clientCancelledAt,
      staffEmails = [],
      pdfBase64,
    } = body;

    const reportId = reportData?.reportId?.trim();
    if (!reportId) {
      return NextResponse.json(
        { status: 'error', message: 'ไม่พบรหัสใบรายงาน (Report ID)' },
        { status: 400 }
      );
    }
    if (!cancelledBy?.trim()) {
      return NextResponse.json(
        { status: 'error', message: 'กรุณาระบุชื่อผู้ยกเลิกรายงาน' },
        { status: 400 }
      );
    }
    if (!cancelReason?.trim()) {
      return NextResponse.json(
        { status: 'error', message: 'กรุณาระบุเหตุผลการยกเลิกรายงาน' },
        { status: 400 }
      );
    }

    const cancelledAt = clientCancelledAt || getBangkokTimestamp();
    const previousStatus = reportData?.jobStatus || '-';

    // 1. Check whether deployed Google Apps Script supports cancel action
    // Using GET first ensures we NEVER accidentally append a blank row to an un-updated doPost()
    const pingRes = await fetch(`${GOOGLE_SCRIPT_URL}?action=ping_cancel`, {
      method: 'GET',
      headers: { 'Cache-Control': 'no-cache' },
      cache: 'no-store',
    });

    const pingText = await pingRes.text();
    let pingJson: any = null;
    try {
      pingJson = JSON.parse(pingText);
    } catch {
      throw new Error(
        'Google Apps Script ตอบกลับไม่ใช่ JSON กรุณาตรวจสอบสิทธิ์ Web App (Who has access: Anyone)'
      );
    }

    if (!pingJson?.cancelSupported) {
      return NextResponse.json(
        {
          status: 'error',
          code: 'NEED_GAS_UPDATE',
          message:
            'Google Apps Script ปลายทางยังไม่ได้อัปเดตฟังก์ชันยกเลิกรายงาน กรุณานำโค้ดจากไฟล์ google-apps-script/cancel-report.gs ไปเพิ่มใน Google Sheets > Extensions > Apps Script แล้วกด Deploy > Manage deployments > Edit > New version',
        },
        { status: 422 }
      );
    }

    // 2. Execute cancellation in Google Sheets
    const gasRes = await fetch(GOOGLE_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'cancel',
        reportId,
        cancelledBy: cancelledBy.trim(),
        cancelReason: cancelReason.trim(),
        cancelledAt,
        previousStatus,
      }),
    });

    const gasText = await gasRes.text();
    let gasResult: any;
    try {
      gasResult = JSON.parse(gasText);
    } catch {
      throw new Error('ไม่สามารถอ่านผลลัพธ์จาก Google Apps Script ได้');
    }

    if (gasResult.status !== 'success') {
      return NextResponse.json(
        {
          status: 'error',
          message: gasResult.message || 'ไม่สามารถอัปเดตสถานะยกเลิกใน Google Sheets ได้',
        },
        { status: 400 }
      );
    }

    // 3. Send automatic email notification to management + team
    let emailStatus: 'sent' | 'skipped' | 'failed' = 'skipped';
    let emailError = '';

    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      try {
        const transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT) || 587,
          secure: process.env.SMTP_SECURE === 'true',
          auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          },
        });

        const recipients = Array.from(
          new Set(
            [...DEFAULT_MANAGEMENT_EMAILS, ...(Array.isArray(staffEmails) ? staffEmails : [])]
              .map((e) => String(e || '').trim())
              .filter(Boolean)
          )
        );

        const siteName = reportData?.siteName || '-';
        const origDateStr = reportData?.dateTime
          ? new Date(reportData.dateTime).toLocaleDateString('th-TH')
          : '-';

        const subject = `[ยกเลิกใบรายงาน / CANCELLED] ${reportId} - ${siteName}`;

        const htmlBody = `
          <div style="font-family: Arial, sans-serif; color: #333; max-width: 620px; margin: 0 auto; padding: 20px; border: 2px solid #fecaca; border-radius: 10px; background-color: #fffafb;">
            <div style="background-color: #dc2626; color: #ffffff; padding: 12px 16px; border-radius: 8px; margin-bottom: 16px;">
              <h2 style="margin: 0; font-size: 18px;">แจ้งยกเลิกใบรายงานการให้บริการ (Service Report Cancelled)</h2>
            </div>

            <p style="margin-top: 0;">เรียน ทีมผู้บริหารและผู้เกี่ยวข้อง,</p>
            <p>มีการดำเนินการ <strong>${CANCELLED_STATUS}</strong> ในระบบ SIS Service Report โดยมีรายละเอียดดังนี้:</p>

            <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background: #ffffff; border: 1px solid #fee2e2; border-radius: 6px;">
              <tr>
                <td style="padding: 10px; border-bottom: 1px solid #f3f4f6; font-weight: bold; width: 38%;">Report ID:</td>
                <td style="padding: 10px; border-bottom: 1px solid #f3f4f6; font-weight: bold; color: #dc2626;">${reportId}</td>
              </tr>
              <tr>
                <td style="padding: 10px; border-bottom: 1px solid #f3f4f6; font-weight: bold;">ลูกค้า / ไซต์งาน:</td>
                <td style="padding: 10px; border-bottom: 1px solid #f3f4f6;">${siteName}</td>
              </tr>
              <tr>
                <td style="padding: 10px; border-bottom: 1px solid #f3f4f6; font-weight: bold;">วันที่ออกใบงานเดิม:</td>
                <td style="padding: 10px; border-bottom: 1px solid #f3f4f6;">${origDateStr}</td>
              </tr>
              <tr>
                <td style="padding: 10px; border-bottom: 1px solid #f3f4f6; font-weight: bold;">ทีมช่างผู้ปฏิบัติงาน:</td>
                <td style="padding: 10px; border-bottom: 1px solid #f3f4f6;">${(reportData?.staffNames || []).join(', ') || '-'}</td>
              </tr>
              <tr>
                <td style="padding: 10px; border-bottom: 1px solid #f3f4f6; font-weight: bold;">สถานะก่อนยกเลิก:</td>
                <td style="padding: 10px; border-bottom: 1px solid #f3f4f6;">${previousStatus}</td>
              </tr>
              <tr style="background-color: #fef2f2;">
                <td style="padding: 10px; border-bottom: 1px solid #fee2e2; font-weight: bold; color: #991b1b;">ผู้ดำเนินการยกเลิก:</td>
                <td style="padding: 10px; border-bottom: 1px solid #fee2e2; color: #991b1b; font-weight: bold;">${cancelledBy.trim()}</td>
              </tr>
              <tr style="background-color: #fef2f2;">
                <td style="padding: 10px; border-bottom: 1px solid #fee2e2; font-weight: bold; color: #991b1b;">วันเวลาที่ยกเลิก:</td>
                <td style="padding: 10px; border-bottom: 1px solid #fee2e2; color: #991b1b;">${cancelledAt}</td>
              </tr>
              <tr style="background-color: #fef2f2;">
                <td style="padding: 10px; font-weight: bold; color: #991b1b;">เหตุผลการยกเลิก:</td>
                <td style="padding: 10px; color: #991b1b;">${cancelReason.trim()}</td>
              </tr>
            </table>

            <p style="font-size: 13px; color: #6b7280; margin-bottom: 0;">เอกสารใบรายงานที่ประทับตรา CANCELLED ได้แนบมากับอีเมลฉบับนี้เพื่อใช้เป็นหลักฐานอ้างอิงแล้ว</p>
          </div>
        `;

        const mailOptions: nodemailer.SendMailOptions = {
          from: process.env.SMTP_USER,
          to: recipients.join(', '),
          subject,
          html: htmlBody,
        };

        if (pdfBase64) {
          const b64Str = pdfBase64.includes('base64,')
            ? pdfBase64.split('base64,')[1]
            : pdfBase64;
          mailOptions.attachments = [
            {
              filename: `${reportId}_CANCELLED.pdf`,
              content: Buffer.from(b64Str, 'base64'),
              contentType: 'application/pdf',
            },
          ];
        }

        await transporter.sendMail(mailOptions);
        emailStatus = 'sent';
      } catch (err: any) {
        console.error('Cancel notification email error:', err);
        emailStatus = 'failed';
        emailError = err.message || 'ส่งอีเมลแจ้งเตือนไม่สำเร็จ';
      }
    }

    return NextResponse.json({
      status: 'success',
      reportId,
      cancelledAt,
      cancelledBy: cancelledBy.trim(),
      cancelReason: cancelReason.trim(),
      previousStatus,
      emailStatus,
      emailError,
    });
  } catch (error: any) {
    console.error('API Cancel Report Error:', error);
    return NextResponse.json(
      { status: 'error', message: error.message || 'เกิดข้อผิดพลาดในการยกเลิกรายงาน' },
      { status: 500 }
    );
  }
}

export const maxDuration = 60;
