'use client';

import React, { useState } from 'react';
import {
  Pill, TestTube2, Plus, Eye, Trash2, CheckCircle2, Clock, Edit3, X,
  User, Calendar, AlertCircle
} from 'lucide-react';
import { Mono } from '@/components/ui/Mono';
import { Member } from '@/types';
import { StoredMediaAttachment } from '@/lib/utils/mediaStorage';
import {
  RegularMedicine,
  MemberRoutineTest,
  PaidByType,
  SettlementStatus,
} from './hospitalTypes';
import { AttachmentPicker } from './MedicalAttachmentControls';

interface MemberHealthPanelsProps {
  mode: 'medicines' | 'routine_tests';
  members: Member[];
  selectedMemberName: string; // 'ALL' or specific member.name
  medicines: RegularMedicine[];
  routineTests: MemberRoutineTest[];
  onSaveMedicine: (med: RegularMedicine) => void;
  onToggleMedicineStatus: (id: string) => void;
  onDeleteMedicine: (id: string) => void;
  onSaveRoutineTest: (test: MemberRoutineTest) => void;
  onSettleRoutineTest: (testId: string) => void;
  onDeleteRoutineTest: (id: string) => void;
  onPreviewAttachment: (att: StoredMediaAttachment) => void;
}

export function MemberHealthPanels({
  mode,
  members,
  selectedMemberName,
  medicines,
  routineTests,
  onSaveMedicine,
  onToggleMedicineStatus,
  onDeleteMedicine,
  onSaveRoutineTest,
  onSettleRoutineTest,
  onDeleteRoutineTest,
  onPreviewAttachment,
}: MemberHealthPanelsProps) {
  // Medicine Modal State
  const [isMedModalOpen, setIsMedModalOpen] = useState(false);
  const [editingMedId, setEditingMedId] = useState<string | null>(null);
  const [medMemberName, setMedMemberName] = useState(
    selectedMemberName !== 'ALL' ? selectedMemberName : (members[0]?.name || 'सदस्य')
  );
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('');
  const [medPurpose, setMedPurpose] = useState('');
  const [medDoctor, setMedDoctor] = useState('');
  const [medStartDate, setMedStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [medNotes, setMedNotes] = useState('');
  const [medAttachment, setMedAttachment] = useState<StoredMediaAttachment | undefined>(undefined);

  // Routine Test Modal State
  const [isTestModalOpen, setIsTestModalOpen] = useState(false);
  const [testMemberName, setTestMemberName] = useState(
    selectedMemberName !== 'ALL' ? selectedMemberName : (members[0]?.name || 'सदस्य')
  );
  const [testName, setTestName] = useState('');
  const [testDate, setTestDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [testResult, setTestResult] = useState('');
  const [testRange, setTestRange] = useState('');
  const [testStatusFlag, setTestStatusFlag] = useState<MemberRoutineTest['statusFlag']>('normal');
  const [testLab, setTestLab] = useState('');
  const [testAmount, setTestAmount] = useState<number | ''>('');
  const [testPaidBySelection, setTestPaidBySelection] = useState<string>('CENTRAL_FUND');
  const [testOtherPayerName, setTestOtherPayerName] = useState('');
  const [testSettlementStatus, setTestSettlementStatus] = useState<SettlementStatus>('settled');
  const [testBillAtt, setTestBillAtt] = useState<StoredMediaAttachment | undefined>(undefined);
  const [testReportAtt, setTestReportAtt] = useState<StoredMediaAttachment | undefined>(undefined);

  const visibleMedicines = medicines.filter((m) =>
    selectedMemberName === 'ALL' ? true : m.memberName === selectedMemberName
  );
  const visibleTests = routineTests
    .filter((t) => (selectedMemberName === 'ALL' ? true : t.memberName === selectedMemberName))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date));

  const openAddMedicine = (existing?: RegularMedicine) => {
    if (existing) {
      setEditingMedId(existing.id);
      setMedMemberName(existing.memberName);
      setMedName(existing.medicineName);
      setMedDosage(existing.dosageTiming);
      setMedPurpose(existing.purpose);
      setMedDoctor(existing.prescribedBy || '');
      setMedStartDate(existing.startDate);
      setMedNotes(existing.notes || '');
      setMedAttachment(existing.prescriptionAttachment);
    } else {
      setEditingMedId(null);
      setMedMemberName(selectedMemberName !== 'ALL' ? selectedMemberName : (members[0]?.name || 'सदस्य'));
      setMedName('');
      setMedDosage('');
      setMedPurpose('');
      setMedDoctor('');
      setMedStartDate(new Date().toISOString().split('T')[0]);
      setMedNotes('');
      setMedAttachment(undefined);
    }
    setIsMedModalOpen(true);
  };

  const submitMedicine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!medName.trim()) return;
    const memberObj = members.find((m) => m.name === medMemberName);
    const existing = editingMedId ? medicines.find((m) => m.id === editingMedId) : undefined;
    onSaveMedicine({
      id: editingMedId || `med-${Date.now()}`,
      memberId: memberObj?.id,
      memberName: medMemberName,
      medicineName: medName.trim(),
      dosageTiming: medDosage.trim() || 'रोजाना डॉक्टर के अनुसार',
      purpose: medPurpose.trim() || 'नियमित स्वास्थ्य',
      prescribedBy: medDoctor.trim() || undefined,
      startDate: medStartDate,
      status: existing?.status || 'active',
      notes: medNotes.trim() || undefined,
      prescriptionAttachment: medAttachment,
    });
    setIsMedModalOpen(false);
  };

  const openAddRoutineTest = () => {
    setTestMemberName(selectedMemberName !== 'ALL' ? selectedMemberName : (members[0]?.name || 'सदस्य'));
    setTestName('');
    setTestDate(new Date().toISOString().split('T')[0]);
    setTestResult('');
    setTestRange('');
    setTestStatusFlag('normal');
    setTestLab('');
    setTestAmount('');
    setTestPaidBySelection('CENTRAL_FUND');
    setTestOtherPayerName('');
    setTestSettlementStatus('settled');
    setTestBillAtt(undefined);
    setTestReportAtt(undefined);
    setIsTestModalOpen(true);
  };

  const handlePayerSelectChange = (val: string) => {
    setTestPaidBySelection(val);
    if (val === 'CENTRAL_FUND' || val === 'INSURANCE') {
      setTestSettlementStatus('settled');
    } else {
      setTestSettlementStatus('pending');
    }
  };

  const submitRoutineTest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!testName.trim()) return;

    const memberObj = members.find((m) => m.name === testMemberName);
    let paidByType: PaidByType = 'central_fund';
    let paidById: string | undefined;
    let paidByName = 'परिवार केंद्रीय कोष';

    if (testPaidBySelection === 'INSURANCE') {
      paidByType = 'insurance_cashless';
      paidByName = 'बीमा कंपनी (Cashless)';
    } else if (testPaidBySelection === 'OTHER') {
      paidByType = 'other_person';
      paidByName = testOtherPayerName.trim() || 'अन्य व्यक्ति';
    } else if (testPaidBySelection !== 'CENTRAL_FUND') {
      const payerMember = members.find((m) => m.id === testPaidBySelection);
      paidByType = 'member';
      paidById = payerMember?.id;
      paidByName = payerMember?.name || 'परिवार सदस्य';
    }

    onSaveRoutineTest({
      id: `rt-${Date.now()}`,
      memberId: memberObj?.id,
      memberName: testMemberName,
      testName: testName.trim(),
      date: testDate,
      resultValue: testResult.trim() || 'रिपोर्ट संलग्न',
      normalRange: testRange.trim() || undefined,
      statusFlag: testStatusFlag,
      labName: testLab.trim() || undefined,
      amount: Number(testAmount || 0),
      paidByType,
      paidById,
      paidByName,
      settlementStatus: testSettlementStatus,
      reportAttachment: testReportAtt,
      billAttachment: testBillAtt,
    });
    setIsTestModalOpen(false);
  };

  if (mode === 'medicines') {
    return (
      <div className="space-y-3">
        <div className="bg-paper border border-paper-dim rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-ink flex items-center gap-1.5">
                <Pill size={16} className="text-emerald-600" />
                <span>
                  नियमित / रोजाना चलने वाली दवाइयाँ ({visibleMedicines.length})
                </span>
              </h3>
              <p className="text-[11px] text-ink-muted">
                BP, शुगर, थायरॉयड या इलाज के बाद रोज चलने वाली दवाइयाँ व डॉक्टर पर्चा यहाँ सुरक्षित रखें
              </p>
            </div>
            <button
              type="button"
              onClick={() => openAddMedicine()}
              className="px-3 py-1.5 bg-gold text-navy text-xs font-bold rounded-xl flex items-center gap-1 hover:bg-gold-light cursor-pointer shadow-xs"
            >
              <Plus size={14} /> नई नियमित दवाई जोड़ें
            </button>
          </div>

          {visibleMedicines.length === 0 ? (
            <div className="text-center py-8 text-xs text-ink-muted bg-paper-dim/20 rounded-xl border border-dashed border-paper-dim">
              {selectedMemberName === 'ALL'
                ? 'अभी किसी सदस्य की नियमित दवाई दर्ज नहीं है।'
                : `${selectedMemberName} के लिए कोई नियमित दवाई दर्ज नहीं है।`}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {visibleMedicines.map((med) => (
                <div
                  key={med.id}
                  className={`p-3 rounded-xl border space-y-2 transition-all ${
                    med.status === 'active'
                      ? 'bg-paper border-emerald-500/30 shadow-2xs'
                      : 'bg-paper-dim/30 border-paper-dim opacity-70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-navy/10 text-ink flex items-center gap-1">
                          <User size={10} /> {med.memberName}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            med.status === 'active'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-paper-dim text-ink-muted'
                          }`}
                        >
                          {med.status === 'active' ? '🟢 चालू है' : '⏸️ बंद की गई'}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-ink mt-1">{med.medicineName}</h4>
                      <p className="text-xs font-semibold text-gold-dark">{med.dosageTiming}</p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openAddMedicine(med)}
                        className="p-1.5 rounded-lg bg-paper-dim/60 hover:bg-paper-dim text-ink-muted hover:text-ink cursor-pointer"
                        title="संपादित करें"
                      >
                        <Edit3 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`"${med.medicineName}" को हटाना चाहते हैं?`)) onDeleteMedicine(med.id);
                        }}
                        className="p-1.5 rounded-lg bg-paper-dim/60 hover:bg-coral/20 text-ink-muted hover:text-coral cursor-pointer"
                        title="हटाएं"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  <div className="text-[11px] text-ink-muted flex flex-wrap gap-x-3 gap-y-1">
                    <span>🎯 बीमारी/उद्देश्य: <strong className="text-ink">{med.purpose}</strong></span>
                    {med.prescribedBy && <span>🩺 डॉक्टर: <strong>{med.prescribedBy}</strong></span>}
                    <span>📅 शुरू: {med.startDate}</span>
                  </div>

                  {med.notes && (
                    <p className="text-[11px] text-ink-muted bg-paper-dim/30 p-2 rounded-lg">{med.notes}</p>
                  )}

                  <div className="flex items-center justify-between pt-1.5 border-t border-paper-dim/50">
                    <button
                      type="button"
                      onClick={() => onToggleMedicineStatus(med.id)}
                      className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      {med.status === 'active' ? 'बंद (Stopped) मार्क करें' : 'फिर से चालू करें'}
                    </button>

                    {med.prescriptionAttachment && (
                      <button
                        type="button"
                        onClick={() => onPreviewAttachment(med.prescriptionAttachment!)}
                        className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-700 dark:text-blue-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer hover:bg-blue-500/20"
                      >
                        <Eye size={12} /> पर्चा / प्रिस्क्रिप्शन देखें
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Add / Edit Regular Medicine Modal */}
        {isMedModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-dark/60 backdrop-blur-sm">
            <div className="w-full max-w-md bg-paper rounded-2xl shadow-xl p-5 border border-paper-dim space-y-3 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-ink">
                  {editingMedId ? 'नियमित दवाई बदलें' : '💊 नई नियमित दवाई जोड़ें'}
                </h3>
                <button type="button" onClick={() => setIsMedModalOpen(false)} className="text-ink-muted hover:text-ink cursor-pointer">
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={submitMedicine} className="space-y-3 text-xs">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">परिवार सदस्य</label>
                  <select
                    value={medMemberName}
                    onChange={(e) => setMedMemberName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name} {m.relationship ? `(${m.relationship})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-ink-muted font-bold mb-1">दवाई का नाम व पावर</label>
                  <input
                    type="text"
                    required
                    placeholder="उदा. Telma 40 / Metformin 500mg / Thyronorm 50mcg"
                    value={medName}
                    onChange={(e) => setMedName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-ink-muted font-bold mb-1">खुराक व समय</label>
                    <input
                      type="text"
                      placeholder="उदा. 1 गोली सुबह खाली पेट"
                      value={medDosage}
                      onChange={(e) => setMedDosage(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                    />
                  </div>
                  <div>
                    <label className="block text-ink-muted font-bold mb-1">रोग / कारण</label>
                    <input
                      type="text"
                      placeholder="उदा. BP / शुगर / घुटने"
                      value={medPurpose}
                      onChange={(e) => setMedPurpose(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-ink-muted font-bold mb-1">डॉक्टर का नाम</label>
                    <input
                      type="text"
                      placeholder="उदा. डॉ. वर्मा"
                      value={medDoctor}
                      onChange={(e) => setMedDoctor(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                    />
                  </div>
                  <div>
                    <label className="block text-ink-muted font-bold mb-1">शुरू दिनांक</label>
                    <input
                      type="date"
                      value={medStartDate}
                      onChange={(e) => setMedStartDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-ink-muted font-bold mb-1">विशेष नोट्स (वैकल्पिक)</label>
                  <input
                    type="text"
                    placeholder="खाने से पहले / चक्कर आने पर रोकें..."
                    value={medNotes}
                    onChange={(e) => setMedNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>

                <AttachmentPicker
                  label="📄 डॉक्टर का पर्चा / दवाई बॉक्स फ़ोटो (कैमरा / गैलरी / PDF)"
                  attachment={medAttachment}
                  onChange={setMedAttachment}
                  onPreview={onPreviewAttachment}
                />

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsMedModalOpen(false)}
                    className="flex-1 py-2 rounded-xl bg-paper-dim text-ink font-semibold cursor-pointer"
                  >
                    रद्द करें
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 rounded-xl bg-gold text-navy font-bold hover:bg-gold-light cursor-pointer"
                  >
                    सुरक्षित करें
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ROUTINE / LATEST TESTS MODE
  return (
    <div className="space-y-3">
      <div className="bg-paper border border-paper-dim rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-ink flex items-center gap-1.5">
              <TestTube2 size={16} className="text-blue-600" />
              <span>ताज़ा व नियमित जाँच रिपोर्ट्स — OPD / बिना भर्ती ({visibleTests.length})</span>
            </h3>
            <p className="text-[11px] text-ink-muted">
              अस्पताल में भर्ती हुए बिना कराए गए शुगर, थायरॉयड, CBC, ECG व रूटीन टेस्ट की तारीखवार रिपोर्ट, बिल व भुगतानकर्ता
            </p>
          </div>
          <button
            type="button"
            onClick={openAddRoutineTest}
            className="px-3 py-1.5 bg-gold text-navy text-xs font-bold rounded-xl flex items-center gap-1 hover:bg-gold-light cursor-pointer shadow-xs"
          >
            <Plus size={14} /> नई जाँच / टेस्ट जोड़ें
          </button>
        </div>

        {visibleTests.length === 0 ? (
          <div className="text-center py-8 text-xs text-ink-muted bg-paper-dim/20 rounded-xl border border-dashed border-paper-dim">
            कोई रूटीन टेस्ट या ताज़ा रिपोर्ट दर्ज नहीं है। ऊपर दिए बटन से जाँच व उसकी रिपोर्ट सेव करें।
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleTests.map((t) => (
              <div
                key={t.id}
                className="p-3 rounded-xl bg-paper border border-paper-dim space-y-2 hover:border-blue-500/30 transition-all"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-navy/10 text-ink flex items-center gap-1">
                        <User size={10} /> {t.memberName}
                      </span>
                      <span className="text-[10px] font-mono text-ink-muted flex items-center gap-1">
                        <Calendar size={10} /> {t.date}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          t.statusFlag === 'normal'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : t.statusFlag === 'borderline'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {t.statusFlag === 'normal'
                          ? '🟢 नॉर्मल'
                          : t.statusFlag === 'borderline'
                          ? '🟡 बॉर्डरलाइन'
                          : '🔴 ध्यान दें'}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-ink mt-1">{t.testName}</h4>
                    <p className="text-xs text-ink">
                      परिणाम: <strong className="font-mono text-blue-700 dark:text-blue-300">{t.resultValue}</strong>
                      {t.normalRange && <span className="text-[11px] text-ink-muted"> (सामान्य: {t.normalRange})</span>}
                    </p>
                    {t.labName && <p className="text-[11px] text-ink-muted">लैब: {t.labName}</p>}
                  </div>

                  <div className="text-right space-y-1">
                    {t.amount > 0 && (
                      <>
                        <Mono className="text-sm font-bold text-coral block">₹{t.amount.toLocaleString('en-IN')}</Mono>
                        <span className="text-[10px] text-ink-muted block">
                          भुगतान: <strong>{t.paidByName || 'परिवार कोष'}</strong>
                        </span>
                        {t.settlementStatus === 'pending' ? (
                          <button
                            type="button"
                            onClick={() => onSettleRoutineTest(t.id)}
                            className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 hover:bg-amber-500/30 cursor-pointer"
                          >
                            ⏳ बकाया — क्लियर करें ✓
                          </button>
                        ) : (
                          <span className="text-[10px] font-bold text-emerald-600 inline-flex items-center gap-0.5">
                            <CheckCircle2 size={10} /> चुकता
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Attached Files + Delete */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-paper-dim/50">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {t.reportAttachment && (
                      <button
                        type="button"
                        onClick={() => onPreviewAttachment(t.reportAttachment!)}
                        className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-700 dark:text-blue-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer hover:bg-blue-500/20"
                      >
                        <Eye size={12} /> जांच रिपोर्ट देखें
                      </button>
                    )}
                    {t.billAttachment && (
                      <button
                        type="button"
                        onClick={() => onPreviewAttachment(t.billAttachment!)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer hover:bg-emerald-500/20"
                      >
                        <Eye size={12} /> बिल रसीद देखें
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`"${t.testName}" को हटाना चाहते हैं?`)) onDeleteRoutineTest(t.id);
                    }}
                    className="p-1 rounded-lg text-ink-muted hover:text-coral hover:bg-coral/10 cursor-pointer"
                    title="हटाएं"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Routine Test Modal */}
      {isTestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-dark/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-paper rounded-2xl shadow-xl p-5 border border-paper-dim space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">🧪 ताज़ा जाँच / रूटीन टेस्ट जोड़ें</h3>
              <button type="button" onClick={() => setIsTestModalOpen(false)} className="text-ink-muted hover:text-ink cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={submitRoutineTest} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">मरीज़ (सदस्य)</label>
                  <select
                    value={testMemberName}
                    onChange={(e) => setTestMemberName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.name}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">जाँच दिनांक</label>
                  <input
                    type="date"
                    required
                    value={testDate}
                    onChange={(e) => setTestDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
              </div>

              <div>
                <label className="block text-ink-muted font-bold mb-1">जाँच का नाम</label>
                <input
                  type="text"
                  required
                  placeholder="उदा. HbA1c, Thyroid TSH, Complete Blood Count, KFT"
                  value={testName}
                  onChange={(e) => setTestName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">मुख्य वैल्यू / रिजल्ट</label>
                  <input
                    type="text"
                    placeholder="उदा. 6.4%"
                    value={testResult}
                    onChange={(e) => setTestResult(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">सामान्य रेंज</label>
                  <input
                    type="text"
                    placeholder="4.0 - 5.6%"
                    value={testRange}
                    onChange={(e) => setTestRange(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">स्थिति</label>
                  <select
                    value={testStatusFlag}
                    onChange={(e) => setTestStatusFlag(e.target.value as any)}
                    className="w-full px-2 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  >
                    <option value="normal">🟢 नॉर्मल</option>
                    <option value="borderline">🟡 बॉर्डरलाइन</option>
                    <option value="attention">🔴 ध्यान दें</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">लैब / पैथोलॉजी का नाम</label>
                  <input
                    type="text"
                    placeholder="उदा. डॉ. लाल पैथलैब्स"
                    value={testLab}
                    onChange={(e) => setTestLab(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">जाँच खर्च (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={testAmount}
                    onChange={(e) => setTestAmount(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold"
                  />
                </div>
              </div>

              {/* Paid By */}
              {Number(testAmount || 0) > 0 && (
                <div className="p-2.5 rounded-xl bg-paper-dim/20 border border-paper-dim space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-ink-muted font-bold mb-1">किसने भुगतान किया?</label>
                      <select
                        value={testPaidBySelection}
                        onChange={(e) => handlePayerSelectChange(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-semibold"
                      >
                        <option value="CENTRAL_FUND">परिवार केंद्रीय कोष</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>{m.name} (जेब से दिया)</option>
                        ))}
                        <option value="INSURANCE">बीमा (Cashless)</option>
                        <option value="OTHER">अन्य व्यक्ति / मित्र</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-ink-muted font-bold mb-1">भुगतान स्थिति</label>
                      <select
                        value={testSettlementStatus}
                        onChange={(e) => setTestSettlementStatus(e.target.value as SettlementStatus)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-semibold"
                      >
                        <option value="settled">✅ क्लियर / चुकता</option>
                        <option value="pending">⏳ बाद में लौटाना बाकी</option>
                      </select>
                    </div>
                  </div>
                  {testPaidBySelection === 'OTHER' && (
                    <input
                      type="text"
                      placeholder="किस व्यक्ति ने पैसे दिए उनका नाम लिखें"
                      value={testOtherPayerName}
                      onChange={(e) => setTestOtherPayerName(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim"
                    />
                  )}
                </div>
              )}

              <AttachmentPicker
                label="🔬 जांच रिपोर्ट अपलोड करें (कैमरा / गैलरी / PDF)"
                attachment={testReportAtt}
                onChange={setTestReportAtt}
                onPreview={onPreviewAttachment}
              />

              <AttachmentPicker
                label="🧾 बिल / रसीद अपलोड करें (वैकल्पिक)"
                attachment={testBillAtt}
                onChange={setTestBillAtt}
                onPreview={onPreviewAttachment}
              />

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsTestModalOpen(false)}
                  className="flex-1 py-2 rounded-xl bg-paper-dim text-ink font-semibold cursor-pointer"
                >
                  रद्द करें
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-gold text-navy font-bold hover:bg-gold-light cursor-pointer"
                >
                  जाँच सुरक्षित करें
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
