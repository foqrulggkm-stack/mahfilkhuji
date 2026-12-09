import { DistrictData } from '../types/mahfil';
import { DHAKA_DIVISION_DISTRICTS } from './divisions/dhaka';
import { CHITTAGONG_DIVISION_DISTRICTS } from './divisions/chittagong';
import { RAJSHAHI_DIVISION_DISTRICTS } from './divisions/rajshahi';
import { RANGPUR_DIVISION_DISTRICTS } from './divisions/rangpur';
import { KHULNA_DIVISION_DISTRICTS } from './divisions/khulna';
import { SYLHET_DIVISION_DISTRICTS } from './divisions/sylhet';
import { MYMENSINGH_DIVISION_DISTRICTS } from './divisions/mymensingh';
import { BARISHAL_DIVISION_DISTRICTS } from './divisions/barishal';

/**
 * বাংলাদেশের ৮টি বিভাগের সকল ৬৪ জেলা, প্রতিটি জেলার সমস্ত উপজেলা ও ইউনিয়নের পূর্ণাঙ্গ ডাটাবেজ।
 */
export const ALL_BANGLADESH_DISTRICTS: DistrictData[] = [
  ...DHAKA_DIVISION_DISTRICTS,
  ...CHITTAGONG_DIVISION_DISTRICTS,
  ...RAJSHAHI_DIVISION_DISTRICTS,
  ...RANGPUR_DIVISION_DISTRICTS,
  ...KHULNA_DIVISION_DISTRICTS,
  ...SYLHET_DIVISION_DISTRICTS,
  ...MYMENSINGH_DIVISION_DISTRICTS,
  ...BARISHAL_DIVISION_DISTRICTS,
];

/**
 * ৬৪ জেলার নামের বর্ণানুক্রমিক তালিকা
 */
export function getDistrictNames(): string[] {
  return ALL_BANGLADESH_DISTRICTS.map((d) => d.name);
}

/**
 * নির্দিষ্ট জেলার সকল উপজেলার তালিকা
 */
export function getUpazilasByDistrict(districtName: string): string[] {
  if (!districtName) return [];
  const found = ALL_BANGLADESH_DISTRICTS.find(
    (d) => d.name.toLowerCase().trim() === districtName.toLowerCase().trim()
  );
  return found ? found.upazilas.map((u) => u.name) : [];
}

/**
 * নির্দিষ্ট উপজেলা ও জেলার সকল ইউনিয়নের তালিকা
 */
export function getUnionsByUpazila(districtName: string, upazilaName: string): string[] {
  if (!districtName || !upazilaName) return [];
  const district = ALL_BANGLADESH_DISTRICTS.find(
    (d) => d.name.toLowerCase().trim() === districtName.toLowerCase().trim()
  );
  if (!district) return [];

  const upazila = district.upazilas.find(
    (u) => u.name.toLowerCase().trim() === upazilaName.toLowerCase().trim()
  );

  return upazila && Array.isArray(upazila.unions) ? upazila.unions : [];
}

/**
 * জেলা কোন বিভাগের অন্তর্ভুক্ত তা জানা
 */
export function getDivisionByDistrict(districtName: string): string {
  const found = ALL_BANGLADESH_DISTRICTS.find(
    (d) => d.name.toLowerCase().trim() === districtName.toLowerCase().trim()
  );
  return found?.division || '';
}

/**
 * মোট জেলার সংখ্যা (৬৪)
 */
export function getTotalDistrictsCount(): number {
  return ALL_BANGLADESH_DISTRICTS.length;
}

/**
 * মোট উপজেলার সংখ্যা
 */
export function getTotalUpazilasCount(): number {
  return ALL_BANGLADESH_DISTRICTS.reduce((acc, d) => acc + d.upazilas.length, 0);
}

/**
 * মোট ইউনিয়ন, ওয়ার্ড ও পৌর এলাকার সংখ্যা (সকল ৪,৫৬৮+ সরকারি ইউনিয়নসহ)
 */
export function getTotalUnionsCount(): number {
  return ALL_BANGLADESH_DISTRICTS.reduce(
    (acc, d) => acc + d.upazilas.reduce((uAcc, u) => uAcc + u.unions.length, 0),
    0
  );
}
