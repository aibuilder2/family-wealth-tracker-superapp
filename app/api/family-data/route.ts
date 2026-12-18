import { NextRequest, NextResponse } from 'next/server';
import { getServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Server-side Supabase proxy so Indian mobile ISPs that block *.supabase.co DNS
// still load and save 100% of data reliably through Vercel.
export async function GET() {
  try {
    const supabase = getServerSupabaseClient();

    const [
      membersRes,
      txRes,
      assetsRes,
      goalsRes,
      propsRes,
      tenantsRes,
      remindersRes,
      medRes,
    ] = await Promise.all([
      supabase.from('family_members').select('*'),
      supabase.from('transactions').select('*').order('txn_date', { ascending: false }),
      supabase.from('assets').select('*'),
      supabase.from('goals').select('*'),
      supabase.from('rental_properties').select('*'),
      supabase.from('rental_tenants').select('*'),
      supabase.from('reminders').select('*'),
      supabase.from('medical_records').select('*'),
    ]);

    return NextResponse.json(
      {
        success: true,
        family_members: membersRes.data || [],
        transactions: txRes.data || [],
        assets: assetsRes.data || [],
        goals: goalsRes.data || [],
        rental_properties: propsRes.data || [],
        rental_tenants: tenantsRes.data || [],
        reminders: remindersRes.data || [],
        medical_records: medRes.data || [],
      },
      {
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Supabase fetch error' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, payload, id } = body || {};
    const supabase = getServerSupabaseClient();

    switch (action) {
      case 'insert_transaction': {
        const { error } = await supabase.from('transactions').upsert(payload, { onConflict: 'id' });
        return NextResponse.json({ success: !error, error: error?.message });
      }
      case 'bulk_insert_transactions': {
        if (Array.isArray(payload) && payload.length > 0) {
          const { error } = await supabase.from('transactions').upsert(payload, { onConflict: 'id' });
          return NextResponse.json({ success: !error, error: error?.message });
        }
        return NextResponse.json({ success: true });
      }
      case 'update_transaction': {
        const { error } = await supabase.from('transactions').update(payload).eq('id', id);
        return NextResponse.json({ success: !error, error: error?.message });
      }
      case 'delete_transaction': {
        const { error } = await supabase.from('transactions').delete().eq('id', id);
        return NextResponse.json({ success: !error, error: error?.message });
      }
      case 'insert_goal': {
        const { error } = await supabase.from('goals').upsert(payload, { onConflict: 'id' });
        return NextResponse.json({ success: !error, error: error?.message });
      }
      case 'update_goal': {
        const { error } = await supabase.from('goals').update(payload).eq('id', id);
        return NextResponse.json({ success: !error, error: error?.message });
      }
      case 'delete_goal': {
        const { error } = await supabase.from('goals').delete().eq('id', id);
        return NextResponse.json({ success: !error, error: error?.message });
      }
      case 'insert_reminder': {
        const { error } = await supabase.from('reminders').upsert(payload, { onConflict: 'id' });
        return NextResponse.json({ success: !error, error: error?.message });
      }
      case 'insert_asset': {
        // Map client Asset fields to actual Supabase assets schema (name, owner_member_id)
        const dbAsset = {
          id: payload.id,
          family_id: payload.family_id,
          name: payload.name || payload.label || 'Asset',
          category: payload.category || 'fixed',
          type: payload.type || 'other',
          value: Number(payload.value || 0),
          owner_member_id: payload.member_id || payload.owner_member_id || null,
          notes: payload.notes || null,
        };
        const { error } = await supabase.from('assets').upsert(dbAsset, { onConflict: 'id' });
        return NextResponse.json({ success: !error, error: error?.message });
      }
      case 'update_asset': {
        const dbUpdates: Record<string, any> = {};
        if (payload.label !== undefined || payload.name !== undefined) {
          dbUpdates.name = payload.name || payload.label;
        }
        if (payload.value !== undefined) dbUpdates.value = Number(payload.value);
        if (payload.notes !== undefined) dbUpdates.notes = payload.notes;
        const { error } = await supabase.from('assets').update(dbUpdates).eq('id', id);
        return NextResponse.json({ success: !error, error: error?.message });
      }
      case 'insert_member': {
        const { error } = await supabase.from('family_members').upsert(payload, { onConflict: 'id' });
        return NextResponse.json({ success: !error, error: error?.message });
      }
      case 'update_member': {
        const { error } = await supabase.from('family_members').update(payload).eq('id', id);
        return NextResponse.json({ success: !error, error: error?.message });
      }
      case 'upsert_tenant': {
        const { error } = await supabase.from('rental_tenants').upsert(payload, { onConflict: 'id' });
        return NextResponse.json({ success: !error, error: error?.message });
      }
      default:
        return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
    }
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Proxy write error' },
      { status: 500 }
    );
  }
}
