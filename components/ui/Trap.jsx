'use client';
import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';

export default function Trap() {
  useEffect(() => { supabase?.rpc('trap_hit', { p_user_agent: navigator.userAgent }); }, []);
  return null;
}
