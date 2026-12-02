import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const isSupabaseConfigured = Boolean(url && key)
export const supabase = isSupabaseConfigured ? createClient(url, key) : null

export type Track = {
  id: string
  title: string
  description: string | null
  audio_path: string
  artwork_path: string | null
  release_type: string
  collection_title: string | null
  play_count: number
  release_date: string | null
  is_featured: boolean
  is_published: boolean
  created_at: string
}