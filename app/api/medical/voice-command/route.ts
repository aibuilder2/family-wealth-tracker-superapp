import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      transcript,
      todayIso,
      memberNames = [],
      caregiverNames = [],
      medicineNames = [],
      episodeTitles = [],
    } = body || {};

    if (!transcript || typeof transcript !== 'string' || !transcript.trim()) {
      return NextResponse.json({ success: false, error: 'कृपया कुछ बोलें या लिखें।' }, { status: 400 });
    }

    const geminiApiKey = process.env.GEMINI_API_KEY || process.env.NEXT_PUBLIC_GEMINI_API_KEY;
    const openaiApiKey = process.env.OPENAI_API_KEY;
    const openaiModel = process.env.OPENAI_MODEL || 'gpt-4o-mini';

    if (!geminiApiKey && !openaiApiKey) {
      return NextResponse.json({ success: false, useLocalFallback: true });
    }

    const prompt = `You are a smart Hindi/Hinglish medical voice command parser for an Indian Family Health SuperApp.
Today's date (IST) is ${todayIso || new Date().toISOString().split('T')[0]}.
Known family members: ${JSON.stringify(memberNames)}
Known caregivers/compounders/nurses: ${JSON.stringify(caregiverNames)}
Known active medicines: ${JSON.stringify(medicineNames)}
Known hospital episodes: ${JSON.stringify(episodeTitles)}

User spoke: "${transcript.trim()}"

Classify into ONE best action and extract fields cleanly in strictly valid JSON:
Actions:
1. "add_medicine": user wants to add a medicine & alarm/reminder (e.g. "मम्मी के लिए सुबह शाम पैरासिटामोल 10 गोली खाने के बाद जोड़ो").
2. "mark_medicine": user says someone already took a medicine slot or wants to mute/skip a dose today (e.g. "माँ ने सुबह की दवाई खा ली", "दोपहर का अलार्म बंद कर दो").
3. "adjust_stock": user wants to change remaining pill count (e.g. "1 गोली गिर गई कम कर दो", "2 गोली जोड़ दो").
4. "caregiver_entry": compounder/nurse/attendant wage, visit, extra medicine/supplies brought, or payment made (e.g. "राजू कम्पाउंडर 500 रुपये दिहाड़ी", "नर्स ने 250 रुपये पट्टी सिरिंज लाए", "राजू को 1000 रुपये दिए").
5. "caregiver_attendance": marking compounder/nurse attendance for a day (e.g. "राजू कम्पाउंडर आज नहीं आया छुट्टी लगाओ", "नर्स आज आई हाजिरी लगाओ", "कम्पाउंडर आधा दिन आया").
6. "caregiver_status": pausing on temporary hold or closing compounder/nurse service (e.g. "नर्स का काम क्लोज कर दो", "कम्पाउंडर को होल्ड पर डालो").
7. "doctor_consult": visited or consulted another doctor / outside clinic, showed reports, or second opinion (e.g. "डॉक्टर वर्मा को रिपोर्ट दिखाई 600 रुपये फीस 5 दिन बाद फॉलोअप").
8. "followup_reminder": scheduling a follow-up doctor checkup date/time & reminder (e.g. "30 तारीख को सुबह 11 बजे चेकअप रिमाइंडर लगाओ").
9. "hospital_bill": adding a hospital bill, medical test cost, or disease report (e.g. "1200 रुपये खून जांच का बिल जोड़ो").
10. "discharge_episode": closing/discharging an ongoing hospital treatment (e.g. "डिलीवरी वाला इलाज डिस्चार्ज कर दो").

Return JSON matching:
{
  "action": "add_medicine" | "mark_medicine" | "adjust_stock" | "caregiver_entry" | "caregiver_attendance" | "caregiver_status" | "doctor_consult" | "followup_reminder" | "hospital_bill" | "discharge_episode",
  "summaryHindi": "1 short Hindi sentence summarizing what will be saved",
  "memberName": "matched member name from list if mentioned, else empty string",
  "title": "medicine name / bill title / test name / visit title / episode title",
  "amount": 0,
  "date": "YYYY-MM-DD (resolve आज/कल/X दिन बाद relative to ${todayIso})",
  "time": "HH:MM (24-hour, if mentioned, else empty string)",
  "mealRelation": "before_meal" | "after_meal" | "anytime",
  "scheduleSlots": ["morning", "afternoon", "night"],
  "totalPills": 10,
  "stockDelta": -1,
  "markStatus": "taken" | "skipped",
  "caregiverName": "compounder/nurse name if mentioned",
  "caregiverEntryKind": "wage_visit" | "extra_item" | "payment_made",
  "attendanceStatus": "present" | "half_day" | "absent" | "hold",
  "caregiverStatus": "active" | "hold" | "closed",
  "doctorName": "doctor name if mentioned",
  "hospitalOrClinic": "hospital or clinic if mentioned",
  "followUpDate": "YYYY-MM-DD if next checkup/follow-up mentioned, else empty string",
  "followUpTime": "HH:MM if follow-up time mentioned, else 10:30",
  "purposeOrNotes": "reason, disease, reports shown, or doctor advice"
}`;

    if (geminiApiKey) {
      for (const modelName of ['gemini-2.5-flash', 'gemini-flash-latest']) {
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${geminiApiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                  responseMimeType: 'application/json',
                  temperature: 0.1,
                },
              }),
            }
          );
          if (!res.ok) continue;
          const gemJson = await res.json();
          const rawText = gemJson?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const cleaned = rawText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
          const parsed = JSON.parse(cleaned);
          return NextResponse.json({ success: true, model: modelName, data: parsed });
        } catch {}
      }
    }

    if (openaiApiKey) {
      try {
        const oaRes = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${openaiApiKey}`,
          },
          body: JSON.stringify({
            model: openaiModel,
            response_format: { type: 'json_object' },
            messages: [{ role: 'user', content: prompt }],
          }),
        });
        if (oaRes.ok) {
          const oaJson = await oaRes.json();
          const raw = oaJson.choices?.[0]?.message?.content || '{}';
          return NextResponse.json({ success: true, model: openaiModel, data: JSON.parse(raw) });
        }
      } catch {}
    }

    return NextResponse.json({ success: false, useLocalFallback: true });
  } catch {
    return NextResponse.json({ success: false, useLocalFallback: true });
  }
}
