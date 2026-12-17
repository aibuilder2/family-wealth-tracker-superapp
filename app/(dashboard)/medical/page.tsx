'use client';

import React, { useState } from 'react';
import { useFamilyStore } from '@/lib/store/familyStore';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { MedicalRecordCard } from '@/components/medical/MedicalRecordCard';
import { HospitalEpisodesModule } from '@/components/business-modules/hospital-episodes/HospitalEpisodesModule';
import { ShieldAlert, HeartPulse, Droplet } from 'lucide-react';

export default function MedicalPage() {
  const { medicalRecords } = useFamilyStore();
  const [activeSection, setActiveSection] = useState<'hub' | 'emergency'>('hub');

  return (
    <div className="space-y-4">
      <ScreenHeader
        title="Medical & Hospital Health Hub"
        subtitle="अस्पताल भर्ती बिल, दिनांकवार रिपोर्ट, नियमित दवा, जाँच व इमरजेंसी ब्लड ग्रुप"
      />

      {/* Section Switcher */}
      <div className="px-4">
        <div className="grid grid-cols-2 p-1 bg-paper-dim/50 rounded-2xl border border-paper-dim text-xs font-bold gap-1">
          <button
            type="button"
            onClick={() => setActiveSection('hub')}
            className={`py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeSection === 'hub'
                ? 'bg-navy text-gold shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <HeartPulse size={15} />
            <span>🏥 अस्पताल, रिपोर्ट व नियमित दवा-जाँच</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('emergency')}
            className={`py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeSection === 'emergency'
                ? 'bg-navy text-gold shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Droplet size={15} />
            <span>🩸 इमरजेंसी ब्लड ग्रुप कार्ड ({medicalRecords.length})</span>
          </button>
        </div>
      </div>

      {activeSection === 'hub' ? (
        <div className="px-4 pb-6">
          <HospitalEpisodesModule />
        </div>
      ) : (
        <div className="space-y-3 pb-6">
          <div className="px-4">
            <div className="p-3 bg-coral/10 border border-coral/20 rounded-xl flex items-start gap-2 text-xs text-coral">
              <ShieldAlert size={16} className="shrink-0 mt-0.5" />
              <span>
                Emergency data: परिवार का कोई भी सदस्य किसी की भी ज़रूरी दवाई और ब्लड ग्रुप यहाँ से देख सकता है।
              </span>
            </div>
          </div>

          <div className="px-4 space-y-3">
            {medicalRecords.length === 0 ? (
              <div className="text-center py-8 text-xs text-ink-muted bg-paper rounded-2xl border border-paper-dim">
                कोई इमरजेंसी रिकॉर्ड दर्ज नहीं है।
              </div>
            ) : (
              medicalRecords.map((rec) => (
                <MedicalRecordCard key={rec.id} record={rec} />
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
