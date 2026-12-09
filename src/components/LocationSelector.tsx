import { useState, useRef, useEffect } from 'react';
import { ChevronDown, MapPin, Search, X } from 'lucide-react';
import {
  getDistrictNames,
  getUnionsByUpazila,
  getUpazilasByDistrict,
  getTotalDistrictsCount,
  getTotalUpazilasCount,
  getTotalUnionsCount,
} from '../data/locations';
import { toBengaliDigits } from '../utils/bengali';

interface LocationSelectorProps {
  district: string;
  upazila: string;
  union: string;
  onDistrictChange: (district: string) => void;
  onUpazilaChange: (upazila: string) => void;
  onUnionChange: (union: string) => void;
  mode: 'filter' | 'form';
  districtError?: string;
  upazilaError?: string;
  idPrefix?: string;
}

export function LocationSelector({
  district,
  upazila,
  union,
  onDistrictChange,
  onUpazilaChange,
  onUnionChange,
  mode,
  districtError,
  upazilaError,
  idPrefix = 'loc',
}: LocationSelectorProps) {
  const [districtQuery, setDistrictQuery] = useState(district || '');
  const [districtOpen, setDistrictOpen] = useState(false);

  const [upazilaQuery, setUpazilaQuery] = useState(upazila || '');
  const [upazilaOpen, setUpazilaOpen] = useState(false);

  const [unionQuery, setUnionQuery] = useState(union || '');
  const [unionOpen, setUnionOpen] = useState(false);

  const districtRef = useRef<HTMLDivElement>(null);
  const upazilaRef = useRef<HTMLDivElement>(null);
  const unionRef = useRef<HTMLDivElement>(null);

  const districts = getDistrictNames();
  const upazilas = district ? getUpazilasByDistrict(district) : [];
  const unions = district && upazila ? getUnionsByUpazila(district, upazila) : [];
  const totalDistrictsCount = getTotalDistrictsCount();
  const totalUpazilasCount = getTotalUpazilasCount();
  const totalUnionsCount = getTotalUnionsCount();

  useEffect(() => {
    setDistrictQuery(district || '');
  }, [district]);

  useEffect(() => {
    setUpazilaQuery(upazila || '');
  }, [upazila]);

  useEffect(() => {
    setUnionQuery(union || '');
  }, [union]);

  // Click outside listener for dropdowns
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (districtRef.current && !districtRef.current.contains(e.target as Node)) {
        setDistrictOpen(false);
      }
      if (upazilaRef.current && !upazilaRef.current.contains(e.target as Node)) {
        setUpazilaOpen(false);
      }
      if (unionRef.current && !unionRef.current.contains(e.target as Node)) {
        setUnionOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredDistricts = districts.filter((d) =>
    d.toLowerCase().includes((districtQuery || '').toLowerCase().trim())
  );

  const filteredUpazilas = upazilas.filter((u) =>
    u.toLowerCase().includes((upazilaQuery || '').toLowerCase().trim())
  );

  const filteredUnions = unions.filter((un) =>
    un.toLowerCase().includes((unionQuery || '').toLowerCase().trim())
  );

  const inputBaseClass =
    'w-full rounded-lg border bg-white px-3.5 py-2.5 pr-9 text-sm text-[#1C1917] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36] disabled:cursor-not-allowed disabled:bg-[#F3EFE6] disabled:text-[#78716C] min-h-[44px]';

  return (
    <div className="space-y-2">
      {/* Visual Badge showing complete 64 districts coverage */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
        <div className="flex items-center gap-1.5 font-medium text-[#114B36]">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="tabular-nums">
            বাংলাদেশের সকল {toBengaliDigits(totalDistrictsCount)} জেলা, {toBengaliDigits(totalUpazilasCount)} উপজেলা ও {toBengaliDigits(totalUnionsCount)}টি ইউনিয়ন/এলাকা অন্তর্ভুক্ত
          </span>
        </div>
        {district && upazilas.length > 0 && (
          <span className="tabular-nums text-[#8A6D3B]">
            {upazila && unions.length > 0
              ? `${upazila} এলাকায় ${toBengaliDigits(unions.length)}টি ইউনিয়ন/এলাকা`
              : `${district} জেলায় ${toBengaliDigits(upazilas.length)}টি উপজেলা/থানা`}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {/* ধাপ ১: জেলা (Searchable Dropdown) */}
        <div className="relative" ref={districtRef}>
          <label
            htmlFor={`${idPrefix}-district-search`}
            className="mb-1.5 block text-sm font-medium text-[#292524]"
          >
            ধাপ ১: জেলা {mode === 'form' && <span className="text-[#991B1B]">*</span>}
          </label>
          <div className="relative">
            <input
              id={`${idPrefix}-district-search`}
              type="text"
              autoComplete="off"
              value={districtOpen ? districtQuery : district || ''}
              onFocus={() => {
                setDistrictOpen(true);
                setDistrictQuery('');
              }}
              onChange={(e) => {
                const val = e.target.value;
                setDistrictQuery(val);
                setDistrictOpen(true);
                if (!val) {
                  onDistrictChange('');
                  onUpazilaChange('');
                  onUnionChange('');
                }
              }}
              placeholder={
                mode === 'filter'
                  ? `সকল জেলা (${toBengaliDigits(totalDistrictsCount)}টি জেলা)`
                  : 'জেলা নির্বাচন বা সার্চ করুন'
              }
              className={`${inputBaseClass} ${
                districtError ? 'border-[#991B1B]' : 'border-[#D6D0C4] hover:border-[#A8A092]'
              }`}
            />
            {district && (
              <button
                type="button"
                onClick={() => {
                  onDistrictChange('');
                  onUpazilaChange('');
                  onUnionChange('');
                  setDistrictQuery('');
                }}
                className="absolute right-8 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#78716C] transition-all duration-200 hover:bg-[#F3EFE6] hover:text-[#1C1917] active:scale-95"
                aria-label="জেলা পরিষ্কার করুন"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
              aria-hidden="true"
            />
          </div>
          {districtOpen && (
            <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-2xl border border-[#DFD8C8] bg-white shadow-xl">
              <div
                onClick={() => {
                  onDistrictChange('');
                  onUpazilaChange('');
                  onUnionChange('');
                  setDistrictQuery('');
                  setDistrictOpen(false);
                }}
                className="cursor-pointer border-b border-[#F0ECE2] px-3.5 py-2.5 text-xs font-semibold text-[#114B36] hover:bg-[#F3EFE6]"
              >
                {mode === 'filter'
                  ? `সকল জেলা দেখান (${toBengaliDigits(totalDistrictsCount)}টি জেলা)`
                  : '-- জেলা নির্বাচন করুন --'}
              </div>
              {filteredDistricts.length === 0 ? (
                <div className="px-3.5 py-3 text-xs text-[#78716C]">
                  "{districtQuery}" নামে কোনো জেলা পাওয়া যায়নি
                </div>
              ) : (
                filteredDistricts.map((item) => (
                  <div
                    key={item}
                    onClick={() => {
                      onDistrictChange(item);
                      onUpazilaChange('');
                      onUnionChange('');
                      setDistrictQuery(item);
                      setDistrictOpen(false);
                    }}
                    className={`cursor-pointer px-3.5 py-2 text-sm transition-colors ${
                      district === item
                        ? 'bg-[#114B36]/10 font-semibold text-[#114B36]'
                        : 'text-[#1C1917] hover:bg-[#F3EFE6]'
                    }`}
                  >
                    {item}
                  </div>
                ))
              )}
            </div>
          )}
          {districtError && (
            <p className="mt-1 text-xs font-medium text-[#991B1B]" role="alert">
              {districtError}
            </p>
          )}
        </div>

        {/* ধাপ ২: উপজেলা / থানা (Searchable Dropdown) */}
        <div className="relative" ref={upazilaRef}>
          <label
            htmlFor={`${idPrefix}-upazila-search`}
            className="mb-1.5 block text-sm font-medium text-[#292524]"
          >
            ধাপ ২: উপজেলা / থানা {mode === 'form' && <span className="text-[#991B1B]">*</span>}
          </label>
          <div className="relative">
            <input
              id={`${idPrefix}-upazila-search`}
              type="text"
              autoComplete="off"
              disabled={!district}
              value={upazilaOpen ? upazilaQuery : upazila || ''}
              onFocus={() => {
                setUpazilaOpen(true);
                setUpazilaQuery('');
              }}
              onChange={(e) => {
                const val = e.target.value;
                setUpazilaQuery(val);
                setUpazilaOpen(true);
                if (!val) {
                  onUpazilaChange('');
                  onUnionChange('');
                }
              }}
              placeholder={
                !district
                  ? 'প্রথমে জেলা নির্বাচন করুন'
                  : mode === 'filter'
                    ? `সকল উপজেলা (${toBengaliDigits(upazilas.length)}টি)`
                    : `${district} এর উপজেলা বেছে নিন`
              }
              className={`${inputBaseClass} ${
                upazilaError ? 'border-[#991B1B]' : 'border-[#D6D0C4] hover:border-[#A8A092]'
              }`}
            />
            {upazila && (
              <button
                type="button"
                onClick={() => {
                  onUpazilaChange('');
                  onUnionChange('');
                  setUpazilaQuery('');
                }}
                className="absolute right-8 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#78716C] transition-all duration-200 hover:bg-[#F3EFE6] hover:text-[#1C1917] active:scale-95"
                aria-label="উপজেলা পরিষ্কার করুন"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
              aria-hidden="true"
            />
          </div>
          {upazilaOpen && district && (
            <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-2xl border border-[#DFD8C8] bg-white shadow-xl">
              <div
                onClick={() => {
                  onUpazilaChange('');
                  onUnionChange('');
                  setUpazilaQuery('');
                  setUpazilaOpen(false);
                }}
                className="cursor-pointer border-b border-[#F0ECE2] px-3.5 py-2.5 text-xs font-semibold text-[#114B36] hover:bg-[#F3EFE6]"
              >
                {mode === 'filter'
                  ? `পুরো ${district} জেলা (${toBengaliDigits(upazilas.length)}টি উপজেলা)`
                  : '-- উপজেলা নির্বাচন করুন --'}
              </div>
              {filteredUpazilas.length === 0 ? (
                <div className="px-3.5 py-3 text-xs text-[#78716C]">
                  "{upazilaQuery}" নামে কোনো উপজেলা পাওয়া যায়নি
                </div>
              ) : (
                filteredUpazilas.map((item) => (
                  <div
                    key={item}
                    onClick={() => {
                      onUpazilaChange(item);
                      onUnionChange('');
                      setUpazilaQuery(item);
                      setUpazilaOpen(false);
                    }}
                    className={`cursor-pointer px-3.5 py-2 text-sm transition-colors ${
                      upazila === item
                        ? 'bg-[#114B36]/10 font-semibold text-[#114B36]'
                        : 'text-[#1C1917] hover:bg-[#F3EFE6]'
                    }`}
                  >
                    {item}
                  </div>
                ))
              )}
            </div>
          )}
          {upazilaError && (
            <p className="mt-1 text-xs font-medium text-[#991B1B]" role="alert">
              {upazilaError}
            </p>
          )}
        </div>

        {/* ধাপ ৩: ইউনিয়ন (ঐচ্ছিক ও স্বয়ংক্রিয় পপুলেশন) */}
        <div className="relative" ref={unionRef}>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor={`${idPrefix}-union-search`}
              className="block text-sm font-medium text-[#292524]"
            >
              ধাপ ৩: ইউনিয়ন
            </label>
            <span className="text-xs font-normal text-[#78716C]">ঐচ্ছিক</span>
          </div>
          <div className="relative">
            <input
              id={`${idPrefix}-union-search`}
              type="text"
              autoComplete="off"
              disabled={!upazila}
              value={unionOpen ? unionQuery : union || ''}
              onFocus={() => {
                setUnionOpen(true);
                setUnionQuery('');
              }}
              onChange={(e) => {
                const val = e.target.value;
                setUnionQuery(val);
                setUnionOpen(true);
                onUnionChange(val);
              }}
              placeholder={
                !upazila
                  ? 'প্রথমে উপজেলা নির্বাচন করুন'
                  : unions.length > 0
                    ? `ইউনিয়ন বা পৌরসভা (${toBengaliDigits(unions.length)}টি)`
                    : 'নিজস্ব ইউনিয়ন লিখুন'
              }
              className={`${inputBaseClass} border-[#D6D0C4] hover:border-[#A8A092]`}
            />
            {union && (
              <button
                type="button"
                onClick={() => {
                  onUnionChange('');
                  setUnionQuery('');
                }}
                className="absolute right-8 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#78716C] transition-all duration-200 hover:bg-[#F3EFE6] hover:text-[#1C1917] active:scale-95"
                aria-label="ইউনিয়ন পরিষ্কার করুন"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
              aria-hidden="true"
            />
          </div>
          {unionOpen && upazila && (
            <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-2xl border border-[#DFD8C8] bg-white shadow-xl">
              <div
                onClick={() => {
                  onUnionChange('');
                  setUnionQuery('');
                  setUnionOpen(false);
                }}
                className="cursor-pointer border-b border-[#F0ECE2] px-3.5 py-2.5 text-xs font-semibold text-[#114B36] hover:bg-[#F3EFE6]"
              >
                {mode === 'filter'
                  ? `পুরো ${upazila} (সকল ইউনিয়ন)`
                  : '-- নির্দিষ্ট ইউনিয়ন নেই / পুরো এলাকা --'}
              </div>
              {filteredUnions.map((item) => (
                <div
                  key={item}
                  onClick={() => {
                    onUnionChange(item);
                    setUnionQuery(item);
                    setUnionOpen(false);
                  }}
                  className={`cursor-pointer px-3.5 py-2 text-sm transition-colors ${
                    union === item
                      ? 'bg-[#114B36]/10 font-semibold text-[#114B36]'
                      : 'text-[#1C1917] hover:bg-[#F3EFE6]'
                  }`}
                >
                  {item}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
