-- ====================================================================
-- WavMaster - Complete Relational & Storage Schema (Supabase SQL)
-- Complete SQL script to set up tables, storage buckets, indexes, and RLS
-- ====================================================================

-- 1. Table for Saving Manual Mastering Studio Projects
CREATE TABLE IF NOT EXISTS public.projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    name VARCHAR(255) NOT NULL,
    track_name VARCHAR(512) NOT NULL,
    track_url TEXT NOT NULL,
    settings JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- Index for high-performance sorting of saved sessions
CREATE INDEX IF NOT EXISTS idx_projects_created_at ON public.projects (created_at DESC);


-- 2. Table for Master Audio Track Orders (AI Neural and 100% Human Pro Desk)
CREATE TABLE IF NOT EXISTS public.orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    client_name VARCHAR(255) NOT NULL,
    client_email VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL,                    -- 'AI' or 'PRO'
    style VARCHAR(100),                            -- Vibe/profile (e.g. 'warm_punch', 'stems_master')
    genre VARCHAR(100),                            -- Music genre (e.g. 'Techno', 'Hip Hop')
    track_name VARCHAR(512) NOT NULL,              -- Input audio asset name
    track_url TEXT,                                -- Public/Direct Storage URL for input track
    price INTEGER DEFAULT 199,                     -- Processing cost in Rupees (₹199 or ₹999 etc)
    status VARCHAR(50) DEFAULT 'Pending Approval', -- 'Pending Approval', 'Processing', 'Delivered'
    payment_screenshot TEXT,                       -- Base64 encoded screenshot image or public URL
    upi_txn_id VARCHAR(100),                       -- User stated UPI Transaction ID
    engineer_notes TEXT,                           -- Admin response comments
    delivered_url TEXT                             -- Finished download link for Pro Masters
);

-- Ensure track_url column exists if table was created previously without it
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema='public' AND table_name='orders' AND column_name='track_url'
    ) THEN
        ALTER TABLE public.orders ADD COLUMN track_url TEXT;
    END IF;
END $$;

-- Indexes for high-performance sorting & lookup in Admin Panel
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_client_email ON public.orders (client_email);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders (status);


-- 3. Enable Row Level Security (RLS) on Tables
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- Drop existing policies to allow clean re-runs
DROP POLICY IF EXISTS "Allow public read access to projects" ON public.projects;
DROP POLICY IF EXISTS "Allow public insert access to projects" ON public.projects;
DROP POLICY IF EXISTS "Allow public update access to projects" ON public.projects;
DROP POLICY IF EXISTS "Allow public delete access to projects" ON public.projects;

DROP POLICY IF EXISTS "Allow public read access to orders" ON public.orders;
DROP POLICY IF EXISTS "Allow public insert access to orders" ON public.orders;
DROP POLICY IF EXISTS "Allow public update access to orders" ON public.orders;
DROP POLICY IF EXISTS "Allow public delete access to orders" ON public.orders;

-- Table RLS Policies
CREATE POLICY "Allow public read access to projects" ON public.projects FOR SELECT USING (true);
CREATE POLICY "Allow public insert access to projects" ON public.projects FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update access to projects" ON public.projects FOR UPDATE USING (true);
CREATE POLICY "Allow public delete access to projects" ON public.projects FOR DELETE USING (true);

CREATE POLICY "Allow public read access to orders" ON public.orders FOR SELECT USING (true);
CREATE POLICY "Allow public insert access to orders" ON public.orders FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update access to orders" ON public.orders FOR UPDATE USING (true);
CREATE POLICY "Allow public delete access to orders" ON public.orders FOR DELETE USING (true);


-- 4. Storage Buckets Setup (For Source Audio Tracks & Payment Screenshots)
INSERT INTO storage.buckets (id, name, public) 
VALUES ('audio-tracks', 'audio-tracks', true)
ON CONFLICT (id) DO UPDATE SET public = true;

INSERT INTO storage.buckets (id, name, public) 
VALUES ('payment-screenshots', 'payment-screenshots', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Drop existing storage policies for clean script execution
DROP POLICY IF EXISTS "Public Access to Audio Tracks" ON storage.objects;
DROP POLICY IF EXISTS "Public Upload to Audio Tracks" ON storage.objects;
DROP POLICY IF EXISTS "Public Update to Audio Tracks" ON storage.objects;
DROP POLICY IF EXISTS "Public Delete to Audio Tracks" ON storage.objects;

DROP POLICY IF EXISTS "Public Access to Payment Screenshots" ON storage.objects;
DROP POLICY IF EXISTS "Public Upload to Payment Screenshots" ON storage.objects;
DROP POLICY IF EXISTS "Public Update to Payment Screenshots" ON storage.objects;
DROP POLICY IF EXISTS "Public Delete to Payment Screenshots" ON storage.objects;

-- Storage Security Policies for 'audio-tracks'
CREATE POLICY "Public Access to Audio Tracks" ON storage.objects FOR SELECT USING (bucket_id = 'audio-tracks');
CREATE POLICY "Public Upload to Audio Tracks" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'audio-tracks');
CREATE POLICY "Public Update to Audio Tracks" ON storage.objects FOR UPDATE USING (bucket_id = 'audio-tracks');
CREATE POLICY "Public Delete to Audio Tracks" ON storage.objects FOR DELETE USING (bucket_id = 'audio-tracks');

-- Storage Security Policies for 'payment-screenshots'
CREATE POLICY "Public Access to Payment Screenshots" ON storage.objects FOR SELECT USING (bucket_id = 'payment-screenshots');
CREATE POLICY "Public Upload to Payment Screenshots" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'payment-screenshots');
CREATE POLICY "Public Update to Payment Screenshots" ON storage.objects FOR UPDATE USING (bucket_id = 'payment-screenshots');
CREATE POLICY "Public Delete to Payment Screenshots" ON storage.objects FOR DELETE USING (bucket_id = 'payment-screenshots');
