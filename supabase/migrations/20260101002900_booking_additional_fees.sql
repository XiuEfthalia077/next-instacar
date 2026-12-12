-- ============================================================================
-- Migration: 20260101002900_booking_additional_fees.sql
-- Description:
--   Adds manual additional fee columns to public.bookings so Admin and Staff
--   can record Carwash, Delivery, Pick Up, Fuel, Driver, and Damage fees in
--   the Payment Breakdown and automatically reflect them in customer bookings.
-- ============================================================================

alter table public.bookings
  add column if not exists carwash_fee numeric(10,2) not null default 0,
  add column if not exists delivery_fee numeric(10,2) not null default 0,
  add column if not exists pickup_fee numeric(10,2) not null default 0,
  add column if not exists fuel_charge numeric(10,2) not null default 0,
  add column if not exists driver_fee numeric(10,2) not null default 0,
  add column if not exists damage_fee numeric(10,2) not null default 0;
