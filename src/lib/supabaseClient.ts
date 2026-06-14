import { createClient } from "@supabase/supabase-js";

// Retrieve keys from Environment variables with safe robust fallbacks to the provided project details
const supabaseUrl = 
  ((import.meta as any).env?.VITE_SUPABASE_URL as string) || 
  "https://pwxxowatmcorjfsfowim.supabase.co";

const supabaseAnonKey = 
  ((import.meta as any).env?.VITE_SUPABASE_ANON_KEY as string) || 
  "sb_publishable_9Nn2bhP0oLaILpHV36VdCg_5fQhif2N";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
