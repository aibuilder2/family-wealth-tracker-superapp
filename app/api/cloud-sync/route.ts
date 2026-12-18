import { NextRequest, NextResponse } from 'next/server';
import { getServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const FAMILY_ID = 'fam-d9c05204-02ae-4aed-9637-a13391f4c02a';

function makeSyncId(user: string) {
  const clean = (user || 'ankush.bani@gmail.com').trim().toLowerCase();
  return `cloud-sync::${clean}`;
}

export async function GET(req: NextRequest) {
  try {
    const user = req.nextUrl.searchParams.get('user') || 'ankush.bani@gmail.com';
    const syncId = makeSyncId(user);
    const supabase = getServerSupabaseClient();

    // Fetch exact user snapshot + fallback any system_cloud_sync snapshot
    const [exactRes, allSyncRes, txCountRes, memberCountRes] = await Promise.all([
      supabase.from('vault_documents').select('*').eq('id', syncId).maybeSingle(),
      supabase
        .from('vault_documents')
        .select('id, title, file_url, notes, created_at')
        .eq('category', 'system_cloud_sync')
        .order('created_at', { ascending: false })
        .limit(5),
      supabase.from('transactions').select('id', { count: 'exact', head: true }),
      supabase.from('family_members').select('id', { count: 'exact', head: true }),
    ]);

    let record = exactRes.data;
    if (!record && allSyncRes.data && allSyncRes.data.length > 0) {
      // If user's exact email didn't match yet (e.g. aibuilder vs ankush.bani), pick the richest snapshot
      record = allSyncRes.data.reduce((best: any, cur: any) => {
        const bestLen = (best?.notes || '').length;
        const curLen = (cur?.notes || '').length;
        return curLen > bestLen ? cur : best;
      }, allSyncRes.data[0]);
    }

    let snapshot: any = null;
    if (record && record.notes) {
      try {
        snapshot = JSON.parse(record.notes);
      } catch (e) {
        snapshot = null;
      }
    }

    return NextResponse.json(
      {
        success: true,
        found: !!snapshot,
        syncId: record?.id || syncId,
        updatedAt: record?.file_url || record?.created_at || null,
        snapshot,
        cloudStats: {
          transactionsCount: txCountRes.count || 0,
          membersCount: memberCountRes.count || 0,
          snapshotKeysCount: snapshot?.localStorageData ? Object.keys(snapshot.localStorageData).length : 0,
        },
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Cloud sync fetch failed' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { user, snapshot } = body || {};
    if (!snapshot || !snapshot.localStorageData) {
      return NextResponse.json({ success: false, error: 'Missing snapshot payload' }, { status: 400 });
    }

    const activeUser = (user || snapshot.activeUser || 'ankush.bani@gmail.com').trim().toLowerCase();
    const syncId = makeSyncId(activeUser);
    const supabase = getServerSupabaseClient();
    const nowIso = new Date().toISOString();

    // Never overwrite a richer cloud snapshot unless force === true
    const incomingKeyCount = Object.keys(snapshot.localStorageData || {}).length;
    const payloadToStore = {
      ...snapshot,
      syncedAt: nowIso,
      activeUser,
    };
    const serializedPayload = JSON.stringify(payloadToStore);

    if (!body.force) {
      const existing = await supabase.from('vault_documents').select('notes').eq('id', syncId).maybeSingle();
      if (existing.data?.notes) {
        try {
          const prev = JSON.parse(existing.data.notes);
          const prevCount = Object.keys(prev?.localStorageData || {}).length;
          if (
            prevCount > incomingKeyCount ||
            existing.data.notes.length > serializedPayload.length + 300
          ) {
            return NextResponse.json({
              success: true,
              skippedOverwrite: true,
              message: 'Existing richer cloud snapshot preserved',
            });
          }
        } catch (e) {}
      }
    }

    const { error } = await supabase.from('vault_documents').upsert(
      {
        id: syncId,
        family_id: FAMILY_ID,
        title: `Cloud Sync (${activeUser})`,
        category: 'system_cloud_sync',
        file_url: nowIso,
        is_sensitive: true,
        notes: serializedPayload,
      },
      { onConflict: 'id' }
    );

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    // Also sync fwa_transactions directly into Supabase transactions table if present
    try {
      const ls = snapshot.localStorageData as Record<string, string>;
      for (const [k, raw] of Object.entries(ls)) {
        if ((k === 'fwa_transactions' || k.endsWith('__fwa_transactions')) && raw) {
          const txs = JSON.parse(raw);
          if (Array.isArray(txs) && txs.length > 0) {
            const rows = txs
              .filter((t: any) => t?.id && Number(t?.amount) > 0)
              .slice(0, 200)
              .map((t: any) => ({
                id: String(t.id),
                family_id: t.family_id || FAMILY_ID,
                member_id: t.member_id || 'm-ankush',
                type: t.type || 'expense',
                amount: Number(t.amount),
                category: t.category || 'General',
                mode: t.mode === 'offline' ? 'offline' : 'online',
                scope: t.scope === 'bahar' ? 'bahar' : 'ghar',
                note: t.note || t.category || '',
                udhar_person: t.udhar_person || null,
                is_settled: Boolean(t.is_settled),
                txn_date: t.txn_date || nowIso.split('T')[0],
              }));
            if (rows.length > 0) {
              await supabase.from('transactions').upsert(rows, { onConflict: 'id' });
            }
          }
        }
      }
    } catch (txErr) {
      // Non-fatal: full snapshot is already safely stored in vault_documents
    }

    return NextResponse.json({
      success: true,
      syncId,
      updatedAt: nowIso,
      keysSynced: incomingKeyCount,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Cloud sync write failed' },
      { status: 500 }
    );
  }
}
