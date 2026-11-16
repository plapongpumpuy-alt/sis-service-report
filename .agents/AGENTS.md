# Project SIS App Service Report - Context Documentation

## Project Overview
This project is a mobile-first "Field Service Report Web App" built for internal technicians to report on-site jobs efficiently with minimal typing.

## Tech Stack
- **Frontend Framework:** Next.js 14.2 (App Router)
- **Language:** TypeScript
- **Styling:** Tailwind CSS
- **Icons:** lucide-react
- **Form Management:** React Hook Form
- **Signatures:** react-signature-canvas
- **Backend/Database:** Google Apps Script (saving data to Google Sheets & images to Google Drive)

## Key File Structures
```text
src/
├── app/
│   ├── api/submit/route.ts      # API Route รับข้อมูลจากหน้าฟอร์ม ส่งต่อไปยัง Google Apps Script
│   ├── globals.css              # Global styles (Tailwind imports)
│   ├── layout.tsx               # Root Layout
│   └── page.tsx                 # หน้าหลักของแอป
├── components/
│   ├── ServiceReportForm.tsx    # ตัวฟอร์มหลัก (State Management ควบคุมด้วย React Hook Form)
│   └── ui/                      
│       ├── LocationPicker.tsx   # คอมโพเนนต์ดึงพิกัด GPS (Geolocation API)
│       ├── Stepper.tsx          # ปุ่มปรับจำนวนช่าง 
│       ├── SpeechTextArea.tsx   # กล่องข้อความสั่งงานด้วยเสียง (Web Speech API)
│       ├── PhotoCapture.tsx     # ระบบถ่ายรูปและแปลงเป็น Base64 Data URL
│       └── SignaturePad.tsx     # กระดานรับลายเซ็น (react-signature-canvas)
├── types/
│   └── service-report.ts        # TypeScript interfaces สำหรับโครงสร้างข้อมูล
```

## Important Rules & Business Logic
1. **Photo Uploads:** Images captured via `PhotoCapture.tsx` MUST be converted to base64 Data URLs using `FileReader` before submission. Blob URLs are not valid for server transmission.
2. **Timezone:** Timestamps must be generated using the local client timezone (UTC+7 for Thailand), not raw `toISOString()` which defaults to UTC.
3. **Google API Connection:** Data is submitted via `POST /api/submit`, which forwards the request to a deployed Google Apps Script Web App. The GAS must be deployed with "Execute as: Me" and "Who has access: Anyone". 
   - **Google Drive Folder ID (for images/signatures):** `1Wd-kDlN8t_cEdhy3Wp8Dg3-Wbbs_64Ld`
   - **Google Sheets Tabs:**
     - Data is saved to tab: `Reports`
     - Staff list is pulled from tab: `ชื่อชีตพนักงานของคุณ` (Col A=Full Name, Col B=Nickname)
     - Customer list is pulled from tab: `ชื่อชีตลูกค้าของคุณ` (Col A)
4. **App Versioning:** Version tracking is maintained based on the timestamp of significant updates (e.g., `v.YYYY.MM.DD.HHMM`).

## Design Decisions
- **React Hook Form** was chosen to manage the state of the complex form without causing the entire page to re-render.
- **Google Apps Script** was chosen as a lightweight backend to avoid the complexity of setting up Google Cloud Service Accounts for simple internal usage.
- **Image Proxy API (`/api/image-proxy`):** Google Drive's shareable URLs (`uc?export=view`) block cross-origin requests (CORS). To allow `@react-pdf/renderer` to draw the images on the client side, we built a Next.js proxy route to fetch the image buffer from the server and return it cleanly to the frontend.

## Recent Updates (v.2026.09.03.0950)
1. **Time Calculation:** "เวลาเลิกงาน" defaults to Current Time + 15 mins and is set to `readOnly`.
2. **PDF Layout:** Created a prominent "Work Summary" block at the bottom of the PDF. The block is color-coded automatically based on `Job Status` (Green=Completed, Yellow=Pending, Red=Follow-up).
3. **Staff Names:** Switched the UI tags to display Full Names (Column A) instead of Nicknames.
4. **Customer List:** Updated GAS `doGet` to combine Company Name (Col B) and Customer Name (Col A) into `Company (Customer)` format.
5. **History Page:** Built `src/app/history/page.tsx` to pull past records from the `Reports` sheet. Added real-time search filtering.
6. **CORS Fix:** Implemented `/api/image-proxy` to allow Google Drive images to load inside the PDF preview on the History page.
7. **Form Validation:** The submit button now strictly requires `startTime, siteName, location, staffNames, actionDetails, photos, technicianSignature, customerSignature`. Only "Customer Name (Print)" is optional.
8. **UI Overhaul:** Enhanced `ServiceReportForm.tsx` with gradients, section numbers, drop shadows, and modern Tailwind components for an app-like feel.
9. **Email Dispatch:** Added backend API route `/api/send-report` using `nodemailer` to automatically send the generated PDF to the customer when the "toEmail" field is provided in the form. PDF is generated on the client side via `@react-pdf/renderer` and passed as a Base64 string to the backend.

## Recent Updates (v.2026.09.03.1500)
1. **Cloud Deployment (Vercel):** The project is now deployed on Vercel. CI/CD workflow is established via GitHub Desktop (plapongpumpuy-alt/sis-service-report). Any git push origin main will automatically trigger a new Vercel build.
2. **Client-side Image Compression:** Updated PhotoCapture.tsx to automatically scale down uploaded photos (max 1200x1200px) and compress them to JPEG format (60% quality) using HTML Canvas. This prevents the 413 Payload Too Large error from Vercel's strict 4.5MB serverless function body size limit.
3. **Vercel Timeout Fix (504 Gateway Timeout):** Added export const maxDuration = 60; to both /api/submit/route.ts and /api/send-report/route.ts. The Google Apps Script processing takes around 13-15 seconds, which exceeded the default 10-second timeout of Vercel's Hobby tier. This fix extends the allowed duration to the maximum 60 seconds.
4. **Improved Error Handling:** Updated ServiceReportForm.tsx to display the actual error message inside the SweetAlert2 popup when a server/network error occurs during submission, making debugging easier.
5. **PDF Rendering Fix:** Resolved a TypeScript error (TS2345) in pdfHelper.ts where @react-pdf/renderer v4.x expected a valid React element rather than an empty array.
6. **Form Options Refactor:** Updated the Job Type and Job Status options.
   - **Job Type:** Changed to match exactly 13 specific roles (e.g. Installation, Preventive, Repair, etc.).
   - **Job Status:** Translated to Thai with specific colors ("งานเสร็จเรียบร้อย" (Green), "ต้องมีการติดตามผล" (Red), "รอการดำเนินการ" (Yellow)).
   - Added an "อื่นๆ" (Other) option for Job Status which toggles a text input allowing custom status, preserving dynamic PDF coloring (Gray for custom statuses).

## Recent Updates (v.2026.09.04.1015)
1. **PWA Support (Add to Home Screen):** Created src/app/manifest.ts to enable Progressive Web App capabilities. When installed on Android/iOS, the app now launches in "standalone" mode (fullscreen, no browser URL bar) and uses company-header.png as the app icon.
2. **Team Attendance Refactor:** 
   - Split the generic "Tags" into two distinct fields: **Team Leader** (หัวหน้างาน) and **Assistants** (ช่างผู้ช่วย).
   - The selected Team Leader is automatically prioritized and placed in the signature block (ReportDocument.tsx).
   - Implemented logic to auto-sync the total workersCount and prevent the Team Leader from being accidentally selected again in the Assistants tags.
3. **PDF Localization:** Changed the hardcoded "Technician" signature label to Thai "ผู้ปฏิบัติงาน".
4. **Reverse Geocoding:** Updated LocationPicker.tsx to automatically fetch the human-readable address (via OpenStreetMap's Nominatim API) after obtaining coordinates. The address is displayed in the form UI and appended beneath the coordinates in the generated PDF.

## Recent Updates (v.2026.09.18.0645)
1. **External Contractors:** Added support to enter and tag custom external contractor names into the Assistants list alongside internal employees.
2. **Branding & Assets:** Updated application icons (favicon, apple-icon, manifest) and embedded official SIS logo watermark onto the generated PDF report.
3. **Default Email CC:** Hardcoded management emails as permanent CC recipients in `/api/send-report`.
4. **Status Colors Synchronized:** Updated history page status badges to match the Thai status colors ("งานเสร็จเรียบร้อย", "ต้องมีการติดตามผล", "รอการดำเนินการ").
5. **Mobile & Android PDF Preview:** Implemented PDF preview using `react-pdf` with custom PDF.js worker to resolve rendering issues on mobile/Android browsers; fixed preview flickering loops and Vercel build compatibility.
6. **Form Input Adjustments:** Streamlined time input handling in `ServiceReportForm.tsx`.

## Recent Updates (v.2026.10.08.1705)
1. **Server/Internet Time API (`/api/time`):** Created a backend route to retrieve authoritative standard time (Asia/Bangkok timezone) using `timeapi.io` with instant fallback to server NTP-synchronized time, bypassing local device clock tampering.
2. **Locked Report Date/Time Field:** Configured the "วันที่ / เวลา" input in `ServiceReportForm.tsx` to be strictly read-only (`readOnly`, `pointer-events-none`, `cursor-not-allowed`, with a visual Lock icon and real-time "เวลามาตรฐาน" status badge).
3. **Synchronized Report ID Date:** Aligned the date prefix of `reportId` (SR-YYYYMMDD-XXXX) to the verified server date.

## Recent Updates (v.2026.11.16.0845)
1. **Strictly Locked Finish Time (เวลาเลิกงาน):** Resolved an issue where HTML5 `<input type="time" readOnly>` still opened native clock pickers or allowed keyboard/touch edits on mobile and desktop browsers. Configured `pointer-events-none`, `tabIndex={-1}`, `select-none`, `cursor-not-allowed`, and a visual `Lock` icon to completely prevent tampering.
2. **Server-Synchronized Auto +15 Minutes:** Enhanced `endTime` calculation to automatically sync with authoritative server time fetched from `/api/time` on form load, computing exact time +15 minutes without timezone discrepancies or relying on device clock settings.
