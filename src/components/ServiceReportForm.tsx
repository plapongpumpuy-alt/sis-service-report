"use client";

import Swal from 'sweetalert2';
import React, { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { ServiceReportFormValues } from '@/types/service-report';
import LocationPicker from './ui/LocationPicker';
import Stepper from './ui/Stepper';
import SpeechTextArea from './ui/SpeechTextArea';
import PhotoCapture from './ui/PhotoCapture';
import SignaturePad from './ui/SignaturePad';
import dynamic from 'next/dynamic';
const PreviewModal = dynamic(() => import('./pdf/PreviewModal'), { ssr: false });
import SearchableSelect from './ui/SearchableSelect';
import { pdf } from '@react-pdf/renderer';
import { ReportDocument } from './pdf/ReportDocument';
import { Lock, Building2, CheckCircle2 } from 'lucide-react';
import { COMPANY_OPTIONS, DEFAULT_COMPANY_ID } from '@/lib/config';
const generateReportId = () => {
  const date = new Date().toISOString().split('T')[0].replace(/-/g, '');
  const random = Math.floor(1000 + Math.random() * 9000);
  return `SR-${date}-${random}`;
};

const getLocalDatetime = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return (new Date(now.getTime() - offset)).toISOString().slice(0, 16);
};

const calculateEndTimePlus15 = (timeStr?: string) => {
  if (timeStr && timeStr.includes(':')) {
    const [h, m] = timeStr.split(':').map(Number);
    if (!isNaN(h) && !isNaN(m)) {
      const totalMins = (h * 60 + m + 15) % (24 * 60);
      const endHours = String(Math.floor(totalMins / 60)).padStart(2, '0');
      const endMinutes = String(totalMins % 60).padStart(2, '0');
      return `${endHours}:${endMinutes}`;
    }
  }
  const now = new Date();
  const totalMins = (now.getHours() * 60 + now.getMinutes() + 15) % (24 * 60);
  const endHours = String(Math.floor(totalMins / 60)).padStart(2, '0');
  const endMinutes = String(totalMins % 60).padStart(2, '0');
  return `${endHours}:${endMinutes}`;
};

const getEndTimeDefault = () => {
  return calculateEndTimePlus15();
};

export default function ServiceReportForm() {
  const { control, handleSubmit, setValue, register, watch } = useForm<ServiceReportFormValues>({
    defaultValues: {
      company: DEFAULT_COMPANY_ID,
      reportId: '',
      dateTime: '',
      startTime: '',
      endTime: getEndTimeDefault(),
      workDuration: '',
      siteName: '',
      location: { latitude: null, longitude: null },
      workersCount: 1,
      leaderName: '',
      assistantNames: [],
      staffNames: [],
      jobType: 'Installation (งานติดตั้ง)',
      jobStatus: 'งานเสร็จเรียบร้อย',
      actionDetails: '',
      photos: [],
      technicianSignature: '',
      customerName: '',
      customerSignature: '',
    }
  });

  const [staffOptions, setStaffOptions] = useState<{fullName: string, nickname: string, email?: string}[]>([]);
  const [siteOptions, setSiteOptions] = useState<any[]>([]);
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);
  const [previewData, setPreviewData] = useState<ServiceReportFormValues | null>(null);
  const [isLoadingTime, setIsLoadingTime] = useState(true);
  const [isServerTime, setIsServerTime] = useState(false);

  useEffect(() => {
    // Initial fallback report ID
    setValue('reportId', generateReportId());
    
    // Fetch trusted internet / server time
    setIsLoadingTime(true);
    fetch('/api/time')
      .then(res => res.json())
      .then(data => {
        if (data.status === 'success' && data.datetime) {
          setValue('dateTime', data.datetime);
          if (data.timeString) {
            setValue('endTime', calculateEndTimePlus15(data.timeString));
          }
          if (data.dateString) {
            const random = Math.floor(1000 + Math.random() * 9000);
            setValue('reportId', `SR-${data.dateString}-${random}`);
          }
          setIsServerTime(true);
        } else {
          setValue('dateTime', getLocalDatetime());
        }
      })
      .catch(err => {
        console.error("Failed to load server time:", err);
        setValue('dateTime', getLocalDatetime());
      })
      .finally(() => setIsLoadingTime(false));

    // Fetch options from Google Sheets
    fetch('/api/options')
      .then(res => res.json())
      .then(data => {
        if (data.status === 'success') {
          setStaffOptions(data.technicians || []);
          setSiteOptions(data.customers || []);
        }
      })
      .catch(err => console.error("Failed to load options:", err))
      .finally(() => setIsLoadingOptions(false));
  }, [setValue]);

  const startTime = watch('startTime');
  const endTime = watch('endTime');

  useEffect(() => {
    if (startTime && endTime) {
      const [sH, sM] = startTime.split(':').map(Number);
      const [eH, eM] = endTime.split(':').map(Number);
      
      if (!isNaN(sH) && !isNaN(sM) && !isNaN(eH) && !isNaN(eM)) {
        let sMins = sH * 60 + sM;
        let eMins = eH * 60 + eM;
        
        if (eMins < sMins) eMins += 24 * 60; // Handle next day
        
        const diffMins = eMins - sMins;
        const hours = Math.floor(diffMins / 60);
        const mins = diffMins % 60;
        
        let durationStr = '';
        if (hours > 0) durationStr += `${hours} ชั่วโมง `;
        if (mins > 0 || hours === 0) durationStr += `${mins} นาที`;
        
        setValue('workDuration', durationStr.trim());
      }
    } else {
      setValue('workDuration', '');
    }
  }, [startTime, endTime, setValue]);

  const selectedSite = watch('siteName');
  useEffect(() => {
    const siteObj = siteOptions.find(s => (typeof s === 'string' ? s : s.name) === selectedSite);
    if (siteObj && typeof siteObj !== 'string' && siteObj.email) {
       setValue('toEmail', siteObj.email);
    } else {
       setValue('toEmail', '');
    }
  }, [selectedSite, siteOptions, setValue]);

  const selectedLeader = watch('leaderName');
  const selectedAssistants = watch('assistantNames') || [];
  useEffect(() => {
    let cleanAssistants = selectedAssistants;
    if (selectedLeader && selectedAssistants.includes(selectedLeader)) {
       cleanAssistants = selectedAssistants.filter(a => a !== selectedLeader);
       setValue('assistantNames', cleanAssistants);
    }
    
    const total = (selectedLeader ? 1 : 0) + cleanAssistants.length;
    setValue('workersCount', Math.max(1, total));
    
    const combined = [];
    if (selectedLeader) combined.push(selectedLeader);
    if (cleanAssistants.length > 0) combined.push(...cleanAssistants);
    setValue('staffNames', combined);
  }, [selectedLeader, selectedAssistants, setValue]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [customAssistant, setCustomAssistant] = useState('');

  const handleAddCustomAssistant = () => {
    const name = customAssistant.trim();
    if (!name) return;
    const current = watch('assistantNames') || [];
    if (!current.includes(name)) {
        setValue('assistantNames', [...current, name]);
    }
    setCustomAssistant('');
  };

  const onSubmit = async (data: ServiceReportFormValues) => {
    // Validation rules
    if (!data.startTime) return Swal.fire('ข้อมูลไม่ครบ', 'กรุณาระบุ "เวลาเริ่มงาน"', 'warning');
    if (!data.siteName) return Swal.fire('ข้อมูลไม่ครบ', 'กรุณาเลือก "รายชื่อลูกค้า / ไซต์งาน"', 'warning');
    if (!data.location.latitude) return Swal.fire('ข้อมูลไม่ครบ', 'กรุณากดดึงตำแหน่ง "พิกัด GPS"', 'warning');
    if (!data.leaderName) return Swal.fire('ข้อมูลไม่ครบ', 'กรุณาเลือก "หัวหน้างาน"', 'warning');
    if (!data.actionDetails.trim()) return Swal.fire('ข้อมูลไม่ครบ', 'กรุณากรอก "รายละเอียดการปฏิบัติงาน"', 'warning');
    if (data.photos.length === 0) return Swal.fire('ข้อมูลไม่ครบ', 'กรุณาถ่ายรูปหน้างานอย่างน้อย 1 รูป', 'warning');
    if (!data.technicianSignature) return Swal.fire('ข้อมูลไม่ครบ', 'กรุณาเซ็นชื่อ "ช่างผู้ปฏิบัติงาน"', 'warning');
    if (!data.customerSignature) return Swal.fire('ข้อมูลไม่ครบ', 'กรุณาเซ็นชื่อ "ลายเซ็นลูกค้า"', 'warning');

    try {
      setIsSubmitting(true);
      Swal.fire({
        title: 'กำลังบันทึกข้อมูลและสร้างรายงาน...',
        text: 'กรุณารอสักครู่',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading();
        }
      });
      
      const response = await fetch('/api/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      });
      
      const result = await response.json();
      
      if (result.status === 'success') {
        Swal.update({
          title: 'กำลังส่งอีเมล...',
          text: 'ระบบกำลังจัดส่ง PDF ไปยังอีเมลที่ระบุ'
        });

        // Collect staff emails
        const staffEmails = data.staffNames
          .map(name => staffOptions.find(s => s.fullName === name)?.email)
          .filter(email => email) as string[];
          
        let allRecipients: string[] = [
          'prapat09@gmail.com',
          'sisintegration005@gmail.com'
        ];
        
        if (staffEmails.length > 0) {
           allRecipients = [...allRecipients, ...staffEmails];
        }
        
        if (data.sendToCustomer && data.toEmail) {
           allRecipients.push(data.toEmail);
        }

        if (allRecipients.length > 0) {
           const blob = await pdf(<ReportDocument data={data} />).toBlob();
           const pdfBase64 = await new Promise<string>((resolve) => {
             const reader = new FileReader();
             reader.onloadend = () => resolve(reader.result as string);
             reader.readAsDataURL(blob);
           });
           
           const emailResponse = await fetch('/api/send-report', {
             method: 'POST',
             headers: { 'Content-Type': 'application/json' },
             body: JSON.stringify({
               toEmail: allRecipients.join(', '),
               ccEmails: data.ccEmails,
               reportData: data,
               pdfBase64
             })
           });
           
           const emailResult = await emailResponse.json();
           if (emailResult.status === 'success') {
              Swal.fire({
                title: 'สำเร็จ!',
                text: 'บันทึกข้อมูลและส่งอีเมลเรียบร้อยแล้ว ต้องการล้างฟอร์มหรือไม่?',
                icon: 'success',
                showCancelButton: true,
                confirmButtonText: 'ล้างข้อมูล (New Report)',
                cancelButtonText: 'ปิด'
              }).then((res) => {
                 if (res.isConfirmed) window.location.reload();
              });
           } else {
              Swal.fire('บันทึกสำเร็จ (แต่ส่งอีเมลไม่ผ่าน)', emailResult.message, 'warning');
           }
        } else {
           Swal.fire({
             title: 'สำเร็จ!',
             text: 'บันทึกข้อมูลลงระบบเรียบร้อย (ไม่มีการส่งอีเมลเนื่องจากไม่ได้ระบุผู้รับ)',
             icon: 'success',
             showCancelButton: true,
             confirmButtonText: 'ล้างข้อมูล (New Report)',
             cancelButtonText: 'ปิด'
           }).then((res) => {
              if (res.isConfirmed) window.location.reload();
           });
        }
      } else {
        Swal.fire('เกิดข้อผิดพลาดจากเซิร์ฟเวอร์', result.message, 'error');
      }
    } catch (error: any) {
      Swal.fire('ข้อผิดพลาด', 'ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้: ' + (error.message || String(error)), 'error');
      console.error(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="max-w-3xl mx-auto p-4 sm:p-6 space-y-8 pb-28">
      
      {/* 1. Header & Metadata */}
      <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-6">
        <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
          <div className="bg-blue-100 text-blue-600 w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm">1</div>
          <h2 className="font-bold text-lg text-gray-800">ข้อมูลทั่วไป</h2>
        </div>

        {/* Company Selector */}
        <div>
          <label className="text-gray-500 text-xs font-medium flex items-center gap-1.5 mb-2">
            <Building2 className="w-3.5 h-3.5 text-gray-400" />
            เลือกบริษัทผู้ออกรายงาน (หัวกระดาษ PDF)
          </label>
          <Controller
            name="company"
            control={control}
            render={({ field }) => (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {COMPANY_OPTIONS.map((comp) => {
                  const isSelected = (field.value || DEFAULT_COMPANY_ID) === comp.id;
                  const isGrowth = comp.id === 'sis-growth';
                  return (
                    <button
                      key={comp.id}
                      type="button"
                      onClick={() => field.onChange(comp.id)}
                      className={`relative text-left p-3.5 rounded-xl border-2 transition-all flex flex-col gap-2 ${
                        isSelected
                          ? isGrowth
                            ? 'border-emerald-500 bg-emerald-50/40 shadow-sm'
                            : 'border-blue-500 bg-blue-50/40 shadow-sm'
                          : 'border-gray-200 bg-white hover:border-gray-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className={`font-bold text-sm ${isSelected ? (isGrowth ? 'text-emerald-800' : 'text-blue-800') : 'text-gray-800'}`}>
                            {comp.shortName}
                          </p>
                          <p className="text-xs text-gray-500 mt-0.5 leading-snug">
                            {comp.nameTh}
                          </p>
                        </div>
                        {isSelected && (
                          <CheckCircle2 className={`w-5 h-5 shrink-0 ${isGrowth ? 'text-emerald-600' : 'text-blue-600'}`} />
                        )}
                      </div>
                      <div className="bg-white rounded-lg border border-gray-100 p-1.5 flex items-center justify-center h-12 overflow-hidden">
                        <img
                          src={comp.headerImage}
                          alt={comp.shortName}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          />
        </div>
        
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-50">
            <label className="text-gray-500 text-xs block mb-1">Report ID</label>
            <p className="font-bold text-gray-900 text-base">{watch('reportId')}</p>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-gray-500 text-xs font-medium">วันที่ / เวลา</label>
              {isLoadingTime ? (
                <span className="text-[10px] text-blue-600 animate-pulse font-normal">ดึงเวลามาตรฐาน...</span>
              ) : isServerTime ? (
                <span className="text-[10px] text-emerald-600 flex items-center gap-1 font-normal" title="ดึงเวลามาตรฐานจากเซิร์ฟเวอร์เรียบร้อย">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> เวลามาตรฐาน
                </span>
              ) : null}
            </div>
            <div className="relative cursor-not-allowed">
              <input 
                type="datetime-local" 
                readOnly 
                tabIndex={-1}
                {...register('dateTime')} 
                className="w-full border border-gray-200 rounded-lg p-3 bg-gray-100 text-gray-700 outline-none cursor-not-allowed select-none pointer-events-none font-medium pr-9" 
              />
              <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-gray-400">
                <Lock className="w-4 h-4 text-gray-400" />
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <label className="text-gray-500 text-xs block mb-1">เวลาเริ่มงาน</label>
            <input type="time" {...register('startTime')} className="w-full border border-gray-200 rounded-lg p-3 bg-gray-50 outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-gray-500 text-xs font-medium">เวลาเลิกงาน</label>
              <span className="text-[10px] text-gray-400 flex items-center gap-1 font-normal" title="ล็อคอัตโนมัติ (+15 นาที)">
                <Lock className="w-3 h-3 text-gray-400" /> ล็อค (+15 นาที)
              </span>
            </div>
            <div className="relative cursor-not-allowed">
              <input 
                type="time" 
                readOnly 
                tabIndex={-1}
                {...register('endTime')} 
                className="w-full border border-gray-200 rounded-lg p-3 bg-gray-100 text-gray-700 outline-none cursor-not-allowed select-none pointer-events-none font-medium pr-9" 
              />
              <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-gray-400">
                <Lock className="w-4 h-4 text-gray-400" />
              </div>
            </div>
          </div>
        </div>
        
        <div>
           <label className="text-gray-500 text-xs block mb-1">รวมเวลาปฏิบัติงาน</label>
           <input type="text" readOnly {...register('workDuration')} placeholder="คำนวณอัตโนมัติ..." className="w-full border border-gray-200 rounded-lg p-3 bg-gray-100 text-gray-700 outline-none font-medium text-center" />
        </div>
        
        <div>
          <label className="text-gray-500 text-xs block mb-1">ชื่อไซต์ / ลูกค้า</label>
          <Controller
            name="siteName"
            control={control}
            render={({ field }) => (
              <SearchableSelect 
                options={siteOptions.map(s => typeof s === 'string' ? s : s.name)}
                value={field.value}
                onChange={field.onChange}
                placeholder="พิมพ์เพื่อค้นหา หรือเลือกจากรายชื่อ..."
              />
            )}
          />
        </div>

        <Controller
          name="location"
          control={control}
          render={({ field }) => (
            <LocationPicker value={field.value} onChange={field.onChange} />
          )}
        />
      </section>

      {/* 2. Team Attendance */}
      <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-6">
        <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
          <div className="bg-blue-100 text-blue-600 w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm">2</div>
          <h2 className="font-bold text-lg text-gray-800">ปฏิบัติงาน</h2>
        </div>
        
        <Controller
          name="workersCount"
          control={control}
          render={({ field }) => (
            <Stepper label="จำนวนทีมงานรวม" value={field.value} onChange={field.onChange} />
          )}
        />

        <div className="bg-blue-50/30 p-4 rounded-xl border border-blue-50/50 space-y-5">
            <div>
              <label className="text-gray-700 font-medium text-sm block mb-2">หัวหน้างาน (ชื่อผู้ลงนามในรายงาน)</label>
              <Controller
                name="leaderName"
                control={control}
                render={({ field }) => (
                  <SearchableSelect 
                    options={staffOptions.map(s => s.fullName)}
                    value={field.value || ''}
                    onChange={field.onChange}
                    placeholder="ค้นหาหรือเลือกหัวหน้างาน..."
                  />
                )}
              />
            </div>

            <div>
              <label className="text-gray-700 font-medium text-sm block mb-3">เลือกรายชื่อช่างผู้ช่วย (Tags)</label>
              
              <div className="flex flex-wrap gap-2 mb-3">
                  {isLoadingOptions ? <p className="text-sm text-gray-500">กำลังโหลดรายชื่อ...</p> : 
                  staffOptions
                    .filter(s => s.fullName !== watch('leaderName'))
                    .map((staff, index) => {
                      const isSelected = watch('assistantNames')?.includes(staff.fullName) || false;
                      return (
                          <button
                              key={`${staff.fullName}-${index}`}
                              type="button"
                              onClick={() => {
                                  const current = watch('assistantNames') || [];
                                  if (isSelected) {
                                      setValue('assistantNames', current.filter(n => n !== staff.fullName));
                                  } else {
                                      setValue('assistantNames', [...current, staff.fullName]);
                                  }
                              }}
                              className={`px-4 py-2 rounded-full text-sm font-medium border transition-all ${
                                  isSelected ? 'bg-blue-600 border-blue-600 text-white shadow-md' : 'bg-white border-gray-200 text-gray-600 hover:border-blue-300'
                              }`}
                          >
                              {staff.fullName}
                          </button>
                      )
                  })}
                  
                  {/* แสดงรายชื่อแบบ Custom (ที่ไม่อยู่ใน staffOptions) */}
                  {watch('assistantNames')
                    ?.filter(name => !staffOptions.find(s => s.fullName === name))
                    .map(customName => (
                      <button
                          key={customName}
                          type="button"
                          onClick={() => {
                              const current = watch('assistantNames') || [];
                              setValue('assistantNames', current.filter(n => n !== customName));
                          }}
                          className="px-4 py-2 rounded-full text-sm font-medium border transition-all bg-blue-600 border-blue-600 text-white shadow-md flex items-center gap-1"
                      >
                          {customName}
                          <span className="ml-1 text-blue-200 hover:text-white">×</span>
                      </button>
                  ))}
              </div>

              {/* ช่องกรอกชื่อช่างผู้ช่วยเพิ่มเติม (รับเหมา) */}
              <div className="flex gap-2">
                  <input 
                     type="text" 
                     value={customAssistant}
                     onChange={(e) => setCustomAssistant(e.target.value)}
                     placeholder="พิมพ์ชื่อช่างผู้ช่วยอื่นๆ (เช่น ผู้รับเหมานอก) แล้วกดเพิ่ม"
                     className="flex-1 border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                     onKeyDown={(e) => {
                         if (e.key === 'Enter') {
                             e.preventDefault();
                             handleAddCustomAssistant();
                         }
                     }}
                  />
                  <button 
                     type="button"
                     onClick={handleAddCustomAssistant}
                     className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap"
                  >
                     + เพิ่มชื่อ
                  </button>
              </div>
            </div>
        </div>
      </section>

      {/* 3. Task & Action Summary */}
      <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-6">
        <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
          <div className="bg-blue-100 text-blue-600 w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm">3</div>
          <h2 className="font-bold text-lg text-gray-800">รายละเอียดงาน</h2>
        </div>
        
        <div>
               <label className="text-gray-700 font-medium text-sm block mb-3">สถานะงาน (Job Status)</label>
               <div className="flex flex-wrap gap-3">
                  {[
                    { label: 'งานเสร็จเรียบร้อย', color: 'green' },
                    { label: 'ต้องมีการติดตามผล', color: 'red' },
                    { label: 'รอการดำเนินการ', color: 'yellow' },
                    { label: 'อื่นๆ', color: 'gray' }
                  ].map((status) => {
                      const currentStatus = watch('jobStatus');
                      const isPreset = ['งานเสร็จเรียบร้อย', 'ต้องมีการติดตามผล', 'รอการดำเนินการ'].includes(currentStatus);
                      
                      let isSelected = false;
                      if (status.label === 'อื่นๆ') {
                        isSelected = !isPreset;
                      } else {
                        isSelected = currentStatus === status.label;
                      }

                      let colorClasses = 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50';
                      if (isSelected) {
                        if (status.color === 'green') colorClasses = 'bg-green-50 border-green-500 text-green-700 ring-1 ring-green-500';
                        if (status.color === 'red') colorClasses = 'bg-red-50 border-red-500 text-red-700 ring-1 ring-red-500';
                        if (status.color === 'yellow') colorClasses = 'bg-yellow-50 border-yellow-500 text-yellow-700 ring-1 ring-yellow-500';
                        if (status.color === 'gray') colorClasses = 'bg-gray-50 border-gray-500 text-gray-700 ring-1 ring-gray-500';
                      }

                      return (
                          <button
                              key={status.label}
                              type="button"
                              onClick={() => {
                                if (status.label === 'อื่นๆ') {
                                  setValue('jobStatus', 'ระบุ...');
                                } else {
                                  setValue('jobStatus', status.label);
                                }
                              }}
                              className={`px-4 py-2 rounded-full text-sm font-medium border transition-all ${colorClasses}`}
                          >
                              {status.label}
                          </button>
                      )
                  })}
               </div>

               {!['งานเสร็จเรียบร้อย', 'ต้องมีการติดตามผล', 'รอการดำเนินการ'].includes(watch('jobStatus')) && (
                 <div className="mt-3">
                    <input 
                      type="text"
                      placeholder="โปรดระบุสถานะงาน..."
                      value={watch('jobStatus') === 'ระบุ...' ? '' : watch('jobStatus')}
                      onChange={(e) => setValue('jobStatus', e.target.value)}
                      className="w-full border border-gray-200 rounded-lg p-3 outline-none focus:ring-2 focus:ring-gray-500"
                      autoFocus
                    />
                 </div>
               )}
          </div>
        
        <div>
             <label className="text-gray-700 font-medium text-sm block mb-3">ประเภทงาน (Job Type)</label>
             <div className="grid grid-cols-2 gap-3">
                {[
                  'Installation (งานติดตั้ง)',
                  'Program (งานโปรแกรม)',
                  'Preventive (บำรุงรักษา)',
                  'Billing (วางบิล)',
                  'Calibration (สอบเทียบ)',
                  'Repair (ซ่อมแซม)',
                  'Service Contract (สัญญาบริการ)',
                  'Warranty (อยู่ในรับประกัน)',
                  'Electric Wiring',
                  'Training',
                  'Maintenance',
                  'Account',
                  'Urgent'
                ].map((type) => {
                    const isSelected = watch('jobType') === type;
                    return (
                        <button
                            key={type}
                            type="button"
                            onClick={() => setValue('jobType', type as any)}
                            className={`p-3 rounded-xl text-sm font-medium border text-left transition-all ${
                                isSelected ? 'bg-blue-50 border-blue-500 text-blue-700 ring-1 ring-blue-500' : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                            }`}
                        >
                            {type}
                        </button>
                    )
                })}
             </div>
        </div>

        <Controller
          name="actionDetails"
          control={control}
          render={({ field }) => (
            <SpeechTextArea value={field.value} onChange={field.onChange} />
          )}
        />
      </section>

      {/* 4. Media Capture */}
      <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-6">
        <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
          <div className="bg-blue-100 text-blue-600 w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm">4</div>
          <h2 className="font-bold text-lg text-gray-800">รูปภาพประกอบ</h2>
        </div>
        <Controller
          name="photos"
          control={control}
          render={({ field }) => (
            <PhotoCapture photos={field.value} onChange={field.onChange} />
          )}
        />
      </section>

      {/* 5. Signatures */}
      <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-6">
        <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
          <div className="bg-blue-100 text-blue-600 w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm">5</div>
          <h2 className="font-bold text-lg text-gray-800">ลายเซ็น</h2>
        </div>
        
        <Controller
          name="technicianSignature"
          control={control}
          render={({ field }) => (
            <SignaturePad label="ลายเซ็นช่างผู้ปฏิบัติงาน" value={field.value} onChange={field.onChange} />
          )}
        />

        <div className="pt-4 border-t border-gray-100 space-y-4">
            <div>
                <label className="text-gray-700 font-medium text-sm block mb-1">ชื่อลูกค้า (ตัวบรรจง)</label>
                <input type="text" placeholder="ระบุชื่อลูกค้า..." {...register('customerName')} className="w-full border border-gray-200 rounded-lg p-3 outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <Controller
            name="customerSignature"
            control={control}
            render={({ field }) => (
                <SignaturePad label="ลายเซ็นลูกค้า" value={field.value} onChange={field.onChange} />
            )}
            />
        </div>
      </section>

      {/* 6. Email Dispatch */}
      <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-6">
        <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
          <div className="bg-blue-100 text-blue-600 w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm">6</div>
          <h2 className="font-bold text-lg text-gray-800">ส่งอีเมลรายงาน</h2>
        </div>
        
                  <div className="space-y-4">
            <div className="bg-blue-50 p-4 rounded-lg">
              <p className="text-sm font-medium text-blue-800 mb-2">ผู้รับหลัก (ส่งอัตโนมัติทุกครั้ง)</p>
              <div className="flex flex-wrap gap-2 mb-4">
                <span className="px-2 py-1 bg-white rounded text-xs text-blue-700 border border-blue-200">
                  prapat09@gmail.com
                </span>
                <span className="px-2 py-1 bg-white rounded text-xs text-blue-700 border border-blue-200">
                  sisintegration005@gmail.com
                </span>
              </div>

              <p className="text-sm font-medium text-blue-800 mb-2">อีเมลพนักงานในทีม (ส่งอัตโนมัติ)</p>
              <div className="flex flex-wrap gap-2">
              {watch('staffNames').length === 0 && <span className="text-xs text-gray-500">ยังไม่ได้เลือกพนักงาน</span>}
              {watch('staffNames').map(name => {
                 const staff = staffOptions.find(s => s.fullName === name);
                 const email = staff?.email || 'ไม่พบอีเมลในระบบ';
                 return (
                   <span key={name} className="px-2 py-1 bg-white rounded text-xs text-blue-700 border border-blue-200">
                     {name} ({email})
                   </span>
                 );
              })}
            </div>
          </div>

          <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
             <label className="flex items-center gap-2 cursor-pointer mb-3">
               <input type="checkbox" {...register('sendToCustomer')} className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500" />
               <span className="text-sm font-medium text-gray-700">ส่งรายงานให้ลูกค้าด้วย</span>
             </label>
             <div className={`transition-all ${watch('sendToCustomer') ? 'opacity-100' : 'opacity-50 pointer-events-none'}`}>
                 <label className="text-gray-600 text-xs block mb-1">อีเมลลูกค้า (ดึงอัตโนมัติจากไซต์งานที่เลือก)</label>
                 <input type="email" placeholder="customer@example.com" {...register('toEmail')} className="w-full border border-gray-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-blue-500 bg-white" />
                 <p className="text-xs text-gray-500 mt-1">สามารถพิมพ์แก้ไขอีเมลใหม่ได้</p>
             </div>
          </div>

          <div>
            <label className="text-gray-700 font-medium text-sm block mb-1">สำเนาอีเมล (CC - คั่นด้วยลูกน้ำ)</label>
            <input type="text" placeholder="manager@example.com, admin@example.com" {...register('ccEmails')} className="w-full border border-gray-200 rounded-lg p-3 outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
        </div>
      </section>

      {/* Submit Buttons (Fixed Bottom) */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-white border-t border-gray-200 flex gap-3 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] z-20">
        <button 
          type="button" 
          onClick={() => setPreviewData(watch())}
          className="flex-[0.4] bg-gray-100 text-gray-700 py-3.5 rounded-xl font-semibold shadow-sm active:bg-gray-200"
        >
          Preview
        </button>
        <button 
          type="submit" 
          disabled={isSubmitting}
          className="flex-1 bg-blue-600 text-white py-3.5 rounded-xl font-bold shadow-md shadow-blue-200 active:bg-blue-700 disabled:bg-blue-400 flex items-center justify-center gap-2"
        >
          {isSubmitting ? (
            <>
              <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              กำลังส่งข้อมูล...
            </>
          ) : 'Save & Send'}
        </button>
      </div>

      {/* Preview Modal */}
      {previewData && (
        <PreviewModal 
          isOpen={!!previewData} 
          onClose={() => setPreviewData(null)} 
          data={previewData} 
        />
      )}

    </form>
  );
}

