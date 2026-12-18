import { redirect } from 'next/navigation';

import { supabase } from '@/lib/supabase';

export async function POST() {
  const db = await supabase();
  await db.auth.signOut();
  redirect('/sign-in');
}
