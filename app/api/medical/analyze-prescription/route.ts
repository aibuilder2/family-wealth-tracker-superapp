import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function extractBase64AndMime(dataUrlOrUrl: string): { mimeType: string; base64Data: string } | null {
  if (!dataUrlOrUrl.startsWith('data:')) return null;
  const commaIdx = dataUrlOrUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const meta = dataUrlOrUrl.slice(5, commaIdx);
  const mimeType = meta.split(';')[0] || 'image/jpeg';
  const base64Data = dataUrlOrUrl.slice(commaIdx + 1);
  return { mimeType, base64Data };
}

async function resolveImageAsInlinePart(imageInput: string): Promise<{ mimeType: string; data: string } | null> {
  const parsed = extractBase64AndMime(imageInput);
  if (parsed) {
    return { mimeType: parsed.mimeType, data: parsed.base64Data };
  }
  if (imageInput.startsWith('https://')) {
    const res = await fetch(imageInput);
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || 'image/jpeg';
    const arrBuf = await res.arrayBuffer();
    const b64 = Buffer.from(arrBuf).toString('base64');
    return { mimeType: contentType.split(';')[0], data: b64 };
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { imageDataUrl, mode = 'prescription' } = body || {};

    if (!imageDataUrl || typeof imageDataUrl !== 'string') {
      return NextResponse.json({ success: false, error: 'कृपया पहले पर्चे या रिपोर्ट की फ़ोटो चुनें।' }, { status: 400 });
    }

    const openaiApiKey = process.env.OPENAI_API_KEY;
    const openaiModel = process.env.OPENAI_MODEL || 'gpt-4o-mini';
    const geminiApiKey = process.env.GEMINI_API_KEY || process.env.NEXT_PUBLIC_GEMINI_API_KEY;

    if (!geminiApiKey && !openaiApiKey) {
      return NextResponse.json({ success: false, error: 'AI API key उपलब्ध नहीं है — कृपया मैनुअल भरें।' }, { status: 500 });
    }

    const inlinePart = await resolveImageAsInlinePart(imageDataUrl);
    if (!inlinePart) {
      return NextResponse.json({ success: false, error: 'फ़ोटो डेटा पढ़ा नहीं जा सका।' }, { status: 400 });
    }

    let prompt = '';
    if (mode === 'report') {
      prompt = `You are a medical lab & disease report reader assistant for an Indian family app.
Analyze this lab report or doctor disease sheet and extract the main findings cleanly in Hindi/English.
Return strictly valid JSON:
{
  "diseaseName": "किस बीमारी या समस्या से जुड़ी रिपोर्ट है (e.g. शुगर / थायरॉयड / डेंगू / सामान्य जाँच)",
  "testName": "मुख्य जांच का नाम (e.g. CBC / HbA1c / Thyroid / X-Ray)",
  "resultValue": "मुख्य परिणाम मान (e.g. 6.4% या Positive/Normal)",
  "normalRange": "सामान्य रेंज यदि लिखी हो (e.g. 4.0-5.6%)",
  "statusFlag": "normal" | "borderline" | "attention",
  "labName": "लैब या अस्पताल का नाम",
  "date": "YYYY-MM-DD (if visible, else empty string)",
  "summaryHindi": "1-2 वाक्य में सरल हिंदी निष्कर्ष"
}`;
    } else if (mode === 'bill') {
      prompt = `Read this Indian hospital or pharmacy bill image and extract details.
Return strictly valid JSON:
{
  "title": "बिल का संक्षिप्त शीर्षक हिंदी/अंग्रेजी में (e.g. अपोलो फार्मेसी दवाइयाँ / ब्लड टेस्ट बिल)",
  "amount": 0,
  "date": "YYYY-MM-DD (if visible, else empty string)",
  "notes": "मुख्य आइटम संक्षेप में"
}`;
    } else {
      prompt = `You are an expert Indian medical prescription (डॉक्टर का पर्चा) reader.
Read the handwritten or printed doctor's prescription carefully and extract EVERY medicine (even if 10-15 items) cleanly in Hindi + English so a family can set meal-based alarms.
Use Indian prescription conventions: OD = 1 time (morning), BD = 2 times (morning + night), TDS = 3 times (morning + afternoon + night), QID = 3+1 custom, HS = night, SOS = conditional/later, AC / खाली पेट = before_meal, PC / खाने के बाद = after_meal.
If any medicine says "after X days", "when needed", "SOS", "on fever/pain", "after completing another course", mark startTiming = "later" and write the reason in startCondition in simple Hindi.
Return strictly valid JSON:
{
  "doctorName": "डॉक्टर का नाम (if visible)",
  "purpose": "मुख्य बीमारी या कारण (e.g. बुखार व संक्रमण / डिलीवरी रिकवरी / शुगर)",
  "medicines": [
    {
      "medicineName": "दवाई का नाम व पावर (e.g. Augmentin 625)",
      "doseQty": "1 गोली" | "आधी गोली" | "1 कैप्सूल" | "10ml",
      "mealRelation": "before_meal" | "after_meal" | "anytime",
      "scheduleSlots": ["morning", "afternoon", "night"],
      "purpose": "इस गोली का कारण हिंदी में (e.g. इंफेक्शन ठीक करने के लिए)",
      "reasonDetail": "सरल हिंदी निर्देश (e.g. 5 दिन तक पूरा कोर्स लें)",
      "totalPills": 10,
      "startTiming": "immediate" | "later",
      "startCondition": "यदि बाद में या ज़रूरत पर शुरू करनी हो (e.g. बुखार होने पर / 5 दिन बाद), वरना खाली string"
    }
  ]
}`;
    }

    const modelsToTry = ['gemini-2.5-flash', 'gemini-flash-latest'];
    let lastError = 'AI सेवा व्यस्त है';
    let isQuotaDepleted = false;

    if (geminiApiKey) {
      for (const modelName of modelsToTry) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${geminiApiKey}`;
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { text: prompt },
                    { inlineData: { mimeType: inlinePart.mimeType, data: inlinePart.data } },
                  ],
                },
              ],
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.2,
              },
            }),
          });

          if (!res.ok) {
            const errTxt = await res.text();
            lastError = errTxt;
            if (res.status === 402 || errTxt.includes('prepayment credits') || errTxt.includes('RESOURCE_EXHAUSTED')) {
              isQuotaDepleted = true;
              break;
            }
            continue;
          }

          const gemJson = await res.json();
          const rawText = gemJson?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const cleaned = rawText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
          const parsed = JSON.parse(cleaned);
          return NextResponse.json({ success: true, model: modelName, data: parsed });
        } catch (e: any) {
          lastError = e?.message || 'Parse error';
        }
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
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'text', text: prompt },
                  {
                    type: 'image_url',
                    image_url: { url: `data:${inlinePart.mimeType};base64,${inlinePart.data}` },
                  },
                ],
              },
            ],
          }),
        });
        if (oaRes.ok) {
          const oaJson = await oaRes.json();
          const raw = oaJson.choices?.[0]?.message?.content || '{}';
          return NextResponse.json({ success: true, model: openaiModel, data: JSON.parse(raw) });
        }
      } catch {}
    }

    if (isQuotaDepleted) {
      return NextResponse.json(
        {
          success: false,
          code: 'QUOTA_DEPLETED',
          error:
            'Google AI Studio (Gemini) का प्रीपेमेंट क्रेडिट समाप्त हो गया है। नया फ्री API Key/क्रेडिट डालें या अभी मैनुअल फ़ॉर्म भरें (मैनुअल एंट्री 100% चालू है)।',
        },
        { status: 402 }
      );
    }

    return NextResponse.json(
      { success: false, error: 'AI पर्चे को पढ़ नहीं पाया — कृपया मैनुअल रूप से भरें।' },
      { status: 502 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'AI analyze error' },
      { status: 500 }
    );
  }
}
