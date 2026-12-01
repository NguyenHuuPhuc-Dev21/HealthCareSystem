import type { NurseTier, ServiceType, ServiceUnit } from '@healthcare-system/shared';

/** A service_categories row as stored (snake_case columns). */
export type ServiceCategoryRow = {
  id: string;
  code: string;
  name: string;
  service_type: ServiceType;
  is_invasive: boolean;
  is_prohibited: boolean;
  required_tier: NurseTier;
  base_price: number;
  unit: ServiceUnit;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
};

/** Columns an Admin may set. `code` only at creation. */
export type EditableFields = Pick<
  ServiceCategoryRow,
  'name' | 'service_type' | 'is_invasive' | 'is_prohibited' | 'required_tier' | 'base_price' | 'unit' | 'is_active'
>;

/** Same shape as admin-web features/catalog/catalog.types.ts ServiceCategory (camelCase). */
export interface ServiceCategoryDto {
  id: string;
  code: string;
  name: string;
  serviceType: ServiceType;
  isInvasive: boolean;
  isProhibited: boolean;
  requiredTier: NurseTier;
  basePrice: number;
  unit: ServiceUnit;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/** One row of the public catalog (GET /services): what a customer can book right now. */
export type PublicServiceRow = Pick<
  ServiceCategoryRow,
  'code' | 'name' | 'service_type' | 'is_invasive' | 'required_tier' | 'base_price' | 'unit'
> & { shift_hours: number | null };

/** GET /services item (camelCase). Only active, not prohibited services; no ids, no audit fields. */
export interface PublicServiceDto {
  code: string;
  name: string;
  serviceType: ServiceType;
  isInvasive: boolean;
  requiredTier: NurseTier;
  basePrice: number;
  unit: ServiceUnit;
  /** Fixed length of a shift package (4/8/12/24); null = PER_TIME, or a shift of any allowed length. */
  shiftHours: number | null;
}
