// ==========================================
// การตั้งค่า Folder ID สำหรับเก็บรูปภาพและลายเซ็น
// ==========================================
var FOLDER_ID = '1Wd-kDlN8t_cEdhy3Wp8Dg3-Wbbs_64Ld'; 

// ==========================================
// 1. doGet - จัดการดึงข้อมูล (Ping, Options และ History)
// ==========================================
function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : '';

  // 1.1 ตรวจสอบความพร้อมของฟังก์ชันยกเลิกรายงาน
  if (action === 'ping_cancel') {
    return ContentService.createTextOutput(JSON.stringify({
      status: 'success',
      cancelSupported: true
    })).setMimeType(ContentService.MimeType.JSON);
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // 1.2 ดึงประวัติใบรายงานทั้งหมด
  if (action === 'history') {
    var sheet = ss.getSheetByName('Reports');
    if (!sheet) {
       return ContentService.createTextOutput(JSON.stringify({ status: 'success', data: [] })).setMimeType(ContentService.MimeType.JSON);
    }
    
    var data = sheet.getDataRange().getValues();
    var history = [];
    
    // วนลูปย้อนกลับ (จากล่างขึ้นบน เพื่อให้ล่าสุดขึ้นก่อน) เริ่มที่ data.length - 1 ไปจนถึง 1 (ข้าม Header แถว 0)
    for (var i = data.length - 1; i >= 1; i--) {
      var row = data[i];
      if (!row[1]) continue; // ถ้า Report ID (Col B) ว่าง ให้ข้าม
      
      var locObj = { 
        latitude: row[7] ? parseFloat(row[7]) : null,   // Col H
        longitude: row[8] ? parseFloat(row[8]) : null   // Col I
      };
      
      var staffArr = (row[12] || "").toString().split(",").map(function(s){ return s.trim(); }).filter(function(s){ return s; }); // Col M
      var photosArr = (row[14] || "").toString().split(",").map(function(s){ return s.trim(); }).filter(function(s){ return s; }); // Col O
      
      history.push({
        reportId: row[1],                  // Col B
        dateTime: row[2],                  // Col C
        startTime: row[3],                 // Col D
        endTime: row[4],                   // Col E
        workDuration: row[5],              // Col F
        siteName: row[6],                  // Col G
        location: locObj,                  // Col H, I
        jobType: row[9],                   // Col J
        jobStatus: row[10],                // Col K
        workersCount: row[11],             // Col L
        staffNames: staffArr,              // Col M
        actionDetails: row[13],            // Col N
        photos: photosArr,                 // Col O
        technicianSignature: row[15],      // Col P
        customerName: row[16],             // Col Q
        customerSignature: row[17],        // Col R
        cancelledBy: row[18] || "",        // Col S: ผู้ยกเลิก
        cancelReason: row[19] || "",       // Col T: เหตุผลการยกเลิก
        cancelledAt: row[20] || "",        // Col U: วันเวลาที่ยกเลิก
        previousStatus: row[21] || ""      // Col V: สถานะก่อนยกเลิก
      });
    }
    
    return ContentService.createTextOutput(JSON.stringify({
      status: 'success',
      data: history
    })).setMimeType(ContentService.MimeType.JSON);
    
  } else {
    // ---- 1.3 กรณีโหลดรายชื่อพนักงานและลูกค้า (Options) ----
    var staffSheet = ss.getSheetByName('ชื่อชีตพนักงานของคุณ');
    var technicians = [];
    if (staffSheet) {
      var staffData = staffSheet.getDataRange().getValues();
      for (var i = 1; i < staffData.length; i++) {
        if (staffData[i][0]) {
          technicians.push({
            fullName: staffData[i][0],
            nickname: staffData[i][1],
            email: staffData[i][3] // Col D
          });
        }
      }
    }
    
    var customerSheet = ss.getSheetByName('ชื่อชีตลูกค้าของคุณ');
    var customers = [];
    if (customerSheet) {
      var custData = customerSheet.getDataRange().getValues();
      for (var i = 1; i < custData.length; i++) {
        if (custData[i][0]) {
          customers.push({
            name: custData[i][1] + ' (' + custData[i][0] + ')',
            email: custData[i][5] // Col F
          });
        }
      }
    }
    
    return ContentService.createTextOutput(JSON.stringify({
      status: 'success',
      technicians: technicians,
      customers: customers
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

// ==========================================
// 2. doPost - รับข้อมูลฟอร์มสร้างรายงานใหม่ หรือ ยกเลิกรายงานเดิม
// ==========================================
function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);

    // กรณีสั่งยกเลิกรายงานที่ทำไปแล้ว
    if (data && data.action === 'cancel') {
      return handleCancelReport(data);
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Reports');
    
    var folder = DriveApp.getFolderById(FOLDER_ID);
    var reportId = data.reportId || "SR-" + new Date().getTime();
    
    function saveFile(base64Data, filename) {
      if (!base64Data) return "";
      var type = base64Data.split(';')[0].replace('data:', '');
      var base64Str = base64Data.split(',')[1];
      if (!base64Str) return "";
      
      var blob = Utilities.newBlob(Utilities.base64Decode(base64Str), type, filename);
      var file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      return file.getUrl(); 
    }
    
    var techSigUrl = saveFile(data.technicianSignature, reportId + "_TechSig.png");
    var custSigUrl = saveFile(data.customerSignature, reportId + "_CustSig.png");
    
    var photoUrls = [];
    if (data.photos && data.photos.length > 0) {
      for (var i = 0; i < data.photos.length; i++) {
        var url = saveFile(data.photos[i], reportId + "_Photo_" + (i+1) + ".jpg");
        if(url) photoUrls.push(url);
      }
    }
    
    var lat = data.location && data.location.latitude ? data.location.latitude : "";
    var lng = data.location && data.location.longitude ? data.location.longitude : "";
    var staffNamesStr = data.staffNames ? data.staffNames.join(", ") : "";
    var photosStr = photoUrls.join(", ");
    
    // แมปข้อมูลให้ตรงกับ Column A ถึง R ในชีตเป๊ะๆ
    var rowData = [
      new Date(),            // Col A: Timestamp
      reportId,              // Col B: Report ID
      data.dateTime,         // Col C: Date/Time
      data.startTime,        // Col D: Start Time
      data.endTime,          // Col E: End Time
      data.workDuration,     // Col F: Duration
      data.siteName,         // Col G: Site/Customer
      lat,                   // Col H: Latitude
      lng,                   // Col I: Longitude
      data.jobType,          // Col J: Job Type
      data.jobStatus,        // Col K: Status
      data.workersCount,     // Col L: Workers
      staffNamesStr,         // Col M: Staff Names
      data.actionDetails,    // Col N: Action Details
      photosStr,             // Col O: Photos (URLs)
      techSigUrl,            // Col P: Tech Signature
      data.customerName,     // Col Q: Customer Name
      custSigUrl             // Col R: Customer Signature
    ];
    
    sheet.appendRow(rowData);
    
    return ContentService.createTextOutput(JSON.stringify({ 
      status: "success", 
      message: "Data saved successfully" 
    })).setMimeType(ContentService.MimeType.JSON);
    
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ 
      status: "error", 
      message: error.toString() 
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

// ==========================================
// 3. handleCancelReport - ยกเลิกใบรายงานเดิมในชีต Reports
// ==========================================
function handleCancelReport(data) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Reports');
    if (!sheet) {
      return ContentService.createTextOutput(JSON.stringify({
        status: 'error',
        message: 'ไม่พบชีต Reports ใน Google Sheets'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    var values = sheet.getDataRange().getValues();
    if (values.length < 2) {
      return ContentService.createTextOutput(JSON.stringify({
        status: 'error',
        message: 'ยังไม่มีข้อมูลรายงานในชีต Reports'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    var targetId = String(data.reportId || '').trim();
    var targetRowIndex = -1; // 0-based index

    // ค้นหาแถวจาก Col B (index 1 = Report ID)
    for (var i = 1; i < values.length; i++) {
      if (String(values[i][1] || '').trim() === targetId) {
        targetRowIndex = i;
        break;
      }
    }

    if (targetRowIndex === -1) {
      return ContentService.createTextOutput(JSON.stringify({
        status: 'error',
        message: 'ไม่พบใบรายงานรหัส ' + targetId + ' ในระบบ'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    var sheetRowNumber = targetRowIndex + 1; // 1-based row number in Google Sheets
    var row = values[targetRowIndex];
    var currentStatus = String(row[10] || '').trim(); // Col K = Status

    if (currentStatus === 'ยกเลิกรายงาน') {
      return ContentService.createTextOutput(JSON.stringify({
        status: 'error',
        message: 'ใบรายงาน ' + targetId + ' ถูกยกเลิกไปแล้วก่อนหน้านี้'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    var previousStatus = currentStatus || (data.previousStatus || '-');

    // ตั้งชื่อหัวตาราง Col S - Col V (แถวที่ 1, คอลัมน์ 19-22) อัตโนมัติถ้ายังว่าง
    var headerRow = values[0];
    if (!headerRow[18]) sheet.getRange(1, 19).setValue('Cancelled By').setFontWeight('bold');
    if (!headerRow[19]) sheet.getRange(1, 20).setValue('Cancel Reason').setFontWeight('bold');
    if (!headerRow[20]) sheet.getRange(1, 21).setValue('Cancelled At').setFontWeight('bold');
    if (!headerRow[21]) sheet.getRange(1, 22).setValue('Previous Status').setFontWeight('bold');

    // 1. เปลี่ยนสถานะใน Col K (คอลัมน์ 11) เป็น "ยกเลิกรายงาน"
    sheet.getRange(sheetRowNumber, 11).setValue('ยกเลิกรายงาน');

    // 2. บันทึกหมายเหตุการยกเลิกต่อท้าย Col N (คอลัมน์ 14 = Action Details)
    var origDetails = String(row[13] || '');
    if (origDetails.indexOf('--- [ยกเลิกรายงาน] ---') === -1) {
      var cancelNote =
        '\n\n--- [ยกเลิกรายงาน] ---' +
        '\nผู้ยกเลิก: ' + (data.cancelledBy || '-') +
        '\nวันเวลายกเลิก: ' + (data.cancelledAt || '-') +
        '\nสถานะเดิม: ' + previousStatus +
        '\nเหตุผล: ' + (data.cancelReason || '-');
      sheet.getRange(sheetRowNumber, 14).setValue(origDetails + cancelNote);
    }

    // 3. บันทึกข้อมูลการยกเลิกลง Col S - Col V (คอลัมน์ 19-22)
    sheet.getRange(sheetRowNumber, 19, 1, 4).setValues([[
      data.cancelledBy || '-',
      data.cancelReason || '-',
      data.cancelledAt || '-',
      previousStatus
    ]]);

    // 4. ไฮไลต์สีพื้นหลังแถวที่ยกเลิกเป็นสีแดงอ่อน (Col A - Col V)
    sheet.getRange(sheetRowNumber, 1, 1, 22).setBackground('#fef2f2');

    return ContentService.createTextOutput(JSON.stringify({
      status: 'success',
      action: 'cancelled',
      reportId: targetId
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: 'error',
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doOptions(e) {
  var headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400"
  };
  return ContentService.createTextOutput("").setHeaders(headers);
}
