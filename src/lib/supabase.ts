import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://jrjqdeszkyqxgvoujzoj.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpyanFkZXN6a3lxeGd2b3Vqem9qIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM3MDM4NTUsImV4cCI6MjA5OTI3OTg1NX0.kmw5bRMZ7SuFSMMalWFEbjFLKjKJjqDg8ptOOEGA-gg';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    flowType: 'implicit',
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
  },
});