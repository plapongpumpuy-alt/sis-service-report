export const GOOGLE_SCRIPT_URL =
  process.env.GOOGLE_SCRIPT_URL ||
  'https://script.google.com/macros/s/AKfycbwFPV3I-z4zGlJrl2bFoKAFSSWLaK4a2GhADC05GY_vA7kscQb2Sy5v1Z6-lFXNS1mY/exec';

export const DEFAULT_MANAGEMENT_EMAILS = [
  'prapat09@gmail.com',
  'sisintegration005@gmail.com',
];

export interface CompanyOption {
  id: 'sis-integration' | 'sis-growth';
  nameTh: string;
  nameEn: string;
  shortName: string;
  headerImage: string;
  headerWidth: number;
}

export const COMPANY_OPTIONS: CompanyOption[] = [
  {
    id: 'sis-integration',
    nameTh: 'บริษัท เอสไอเอส อินติเกรชั่น จำกัด (สำนักงานใหญ่)',
    nameEn: 'SIS Integration Co., Ltd.',
    shortName: 'SIS Integration',
    headerImage: '/company-header.png',
    headerWidth: 200,
  },
  {
    id: 'sis-growth',
    nameTh: 'บริษัท เอสไอเอส โกรท จำกัด (สำนักงานใหญ่)',
    nameEn: 'SIS Growth Co., Ltd.',
    shortName: 'SIS Growth',
    headerImage: '/company-header-growth.jpg',
    headerWidth: 260,
  },
];

export const DEFAULT_COMPANY_ID: CompanyOption['id'] = 'sis-integration';

export function getCompanyOption(companyId?: string): CompanyOption {
  if (!companyId) return COMPANY_OPTIONS[0];
  const normalized = companyId.trim().toLowerCase();
  return (
    COMPANY_OPTIONS.find(
      (c) =>
        c.id === normalized ||
        c.shortName.toLowerCase() === normalized ||
        c.nameEn.toLowerCase() === normalized ||
        c.nameTh === companyId.trim()
    ) || COMPANY_OPTIONS[0]
  );
}
