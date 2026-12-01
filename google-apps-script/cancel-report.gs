/**
 * ============================================================================
 * ส่วนเสริมสำหรับ Google Apps Script (ระบบยกเลิกใบ Service Report)
 * ============================================================================
 * วิธีติดตั้งใน Google Sheets:
 * 1. เปิดไฟล์ Google Sheets ที่เก็บข้อมูล Service Report
 * 2. ไปที่เมนู Extensions (ส่วนขยาย) > Apps Script
 * 3. เพิ่มเงื่อนไข 2 บรรทัดด้านล่างนี้เข้าไปในฟังก์ชัน doGet(e) และ doPost(e) เดิมของคุณ:
 *
 *    --- ในฟังก์ชัน doGet(e) (วางไว้บรรทัดแรกสุดใน doGet) ---
 *    if (e && e.parameter && e.parameter.action === 'ping_cancel') {
 *      return ContentService.createTextOutput(JSON.stringify({ status: 'success', cancelSupported: true }))
 *        .setMimeType(ContentService.MimeType.JSON);
 *    }
 *
 *    --- ในฟังก์ชัน doPost(e) (วางไว้หลังบรรทัด const data = JSON.parse(e.postData.contents);) ---
 *    if (data.action === 'cancel') {
 *      return handleCancelReport(data);
 *    }
 *
 * 4. คัดลอกฟังก์ชัน handleCancelReport(data) ด้านล่างทั้งหมด ไปวางต่อท้ายไฟล์ Code.gs
 * 5. กด Save (ไอคอนแผ่นดิสก์) แล้วกดปุ่ม Deploy > Manage deployments >
 *    กดไอคอนดินสอ (Edit) > ช่อง Version เลือก "New version" > กด Deploy
 * ============================================================================
 */

function handleCancelReport(data) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Reports');
    if (!sheet) {
      return ContentService.createTextOutput(
        JSON.stringify({ status: 'error', message: 'ไม่พบชีต Reports ใน Google Sheets' })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    var values = sheet.getDataRange().getValues();
    if (values.length < 2) {
      return ContentService.createTextOutput(
        JSON.stringify({ status: 'error', message: 'ยังไม่มีข้อมูลรายงานในชีต Reports' })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    var headers = values[0].map(function (h) {
      return String(h || '').trim();
    });

    // ค้นหาคอลัมน์หลักจากชื่อหัวตาราง (รองรับทั้งภาษาอังกฤษและภาษาไทย)
    var findColIndex = function (patterns) {
      for (var c = 0; c < headers.length; c++) {
        for (var p = 0; p < patterns.length; p++) {
          if (patterns[p].test(headers[c])) return c;
        }
      }
      return -1;
    };

    var statusCol = findColIndex([/job\s*status/i, /^status$/i, /สถานะ/i]);
    var detailsCol = findColIndex([/action\s*details/i, /description/i, /details/i, /รายละเอียด/i]);

    // ค้นหาแถวที่มี Report ID ตรงกับที่ส่งมา (ค้นหาทุกคอลัมน์ในแถวเพื่อให้รองรับทุกโครงสร้างตาราง)
    var targetRowIndex = -1; // 0-based index in values[]
    var targetId = String(data.reportId || '').trim();

    for (var r = 1; r < values.length; r++) {
      for (var c = 0; c < Math.min(values[r].length, 5); c++) {
        if (String(values[r][c] || '').trim() === targetId) {
          targetRowIndex = r;
          break;
        }
      }
      if (targetRowIndex !== -1) break;
    }

    if (targetRowIndex === -1) {
      return ContentService.createTextOutput(
        JSON.stringify({ status: 'error', message: 'ไม่พบใบรายงานรหัส ' + targetId + ' ในระบบ' })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    var sheetRowNumber = targetRowIndex + 1; // 1-based row number in Sheet
    var rowValues = values[targetRowIndex];

    // กรณีหัวตารางไม่ได้ตั้งชื่อมาตรฐาน ให้ค้นหาคอลัมน์สถานะจากค่าเดิม
    if (statusCol === -1 && data.previousStatus) {
      for (var sc = 0; sc < rowValues.length; sc++) {
        if (String(rowValues[sc] || '').trim() === String(data.previousStatus).trim()) {
          statusCol = sc;
          break;
        }
      }
    }

    // ตรวจสอบว่าถูกยกเลิกไปแล้วหรือยัง
    if (statusCol !== -1 && String(rowValues[statusCol] || '').trim() === 'ยกเลิกรายงาน') {
      return ContentService.createTextOutput(
        JSON.stringify({ status: 'error', message: 'ใบรายงาน ' + targetId + ' ถูกยกเลิกไปแล้วก่อนหน้านี้' })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    var previousStatus = statusCol !== -1 ? String(rowValues[statusCol] || '') : (data.previousStatus || '-');

    // 1. อัปเดตคอลัมน์ Job Status เป็น "ยกเลิกรายงาน"
    if (statusCol !== -1) {
      sheet.getRange(sheetRowNumber, statusCol + 1).setValue('ยกเลิกรายงาน');
    }

    // 2. บันทึกรายละเอียดการยกเลิกต่อท้าย Action Details เพื่อให้หน้า History ดึงไปแสดงผลได้ทันทีโดยไม่กระทบคอลัมน์เดิม
    var cancelNote =
      '\n\n--- [ยกเลิกรายงาน] ---' +
      '\nผู้ยกเลิก: ' + (data.cancelledBy || '-') +
      '\nวันเวลายกเลิก: ' + (data.cancelledAt || '-') +
      '\nสถานะเดิม: ' + previousStatus +
      '\nเหตุผล: ' + (data.cancelReason || '-');

    if (detailsCol !== -1) {
      var origDetails = String(rowValues[detailsCol] || '');
      if (origDetails.indexOf('--- [ยกเลิกรายงาน] ---') === -1) {
        sheet.getRange(sheetRowNumber, detailsCol + 1).setValue(origDetails + cancelNote);
      }
    }

    // 3. สร้าง/อัปเดตคอลัมน์เก็บประวัติการยกเลิกแยกต่างหากที่ท้ายตารางเพื่อความสะดวกในการกรองข้อมูลใน Sheet
    var ensureHeaderCol = function (headerName) {
      var idx = headers.indexOf(headerName);
      if (idx === -1) {
        idx = headers.length;
        headers.push(headerName);
        sheet.getRange(1, idx + 1).setValue(headerName).setFontWeight('bold');
      }
      return idx;
    };

    var cancelledByCol = ensureHeaderCol('Cancelled By');
    var cancelReasonCol = ensureHeaderCol('Cancel Reason');
    var cancelledAtCol = ensureHeaderCol('Cancelled At');
    var prevStatusCol = ensureHeaderCol('Previous Status');

    sheet.getRange(sheetRowNumber, cancelledByCol + 1).setValue(data.cancelledBy || '-');
    sheet.getRange(sheetRowNumber, cancelReasonCol + 1).setValue(data.cancelReason || '-');
    sheet.getRange(sheetRowNumber, cancelledAtCol + 1).setValue(data.cancelledAt || '-');
    sheet.getRange(sheetRowNumber, prevStatusCol + 1).setValue(previousStatus);

    // ไฮไลต์สีพื้นหลังแถวที่ยกเลิกเป็นสีแดงอ่อนใน Google Sheets เพื่อสังเกตได้ง่าย
    sheet.getRange(sheetRowNumber, 1, 1, headers.length).setBackground('#fef2f2');

    return ContentService.createTextOutput(
      JSON.stringify({
        status: 'success',
        action: 'cancelled',
        reportId: targetId,
      })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ status: 'error', message: err.toString() })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
