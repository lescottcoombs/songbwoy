---
name: Category-specific vehicle fields via JSONB attributes
description: How per-category vehicle fields (licensePlate, dailyRate, etc.) are modeled without per-attribute DB migrations.
---

Fleet vehicles store category-specific fields (licensePlate, dailyRate, and future ones like VIN)
in a single `attributes` JSONB column on `fleet_vehicles`, not as dedicated nullable columns.

**Why:** the table was accumulating one nullable column per category-specific field as new
verticals (car/truck/equipment) were added; that doesn't scale and most rows have most columns null.

**How to apply:**
- The OpenAPI schema (`lib/api-spec/openapi.yaml`) declares `attributes` as a free-form
  `object` with `additionalProperties` on `VehicleInput`/`VehicleUpdateInput`/`BulkVehicleRow`/
  `PartnerPortalVehicleUpdateInput` -- it does NOT enumerate per-category keys, so adding a new
  attribute never requires an OpenAPI/codegen change.
- Per-category validation (which keys are valid, their types) lives in application code:
  `artifacts/api-server/src/lib/vehicleAttributes.ts`. Adding a new attribute is a one-line
  zod schema edit there, not a migration.
- The frontend mirrors this with `VEHICLE_ATTRIBUTE_FIELDS` in
  `artifacts/fleet-manager/src/lib/constants.ts`, which drives the dynamic form fields and
  table display per category.
- Partners (via the partner portal) may only touch an allowlisted subset of attribute keys
  regardless of category -- enforced separately in `validatePartnerVehicleAttributes`.
- Migrating the old `licensePlate`/`dailyRate` columns into `attributes` on a populated table
  was done via a manual 3-step SQL pass (add JSONB column with default `{}` -> backfill with
  `jsonb_strip_nulls(jsonb_build_object(...))` -> drop old columns) run directly against the
  DB with psql, then confirmed `drizzle-kit push` saw no diff. Don't rely on push alone for
  data-preserving column consolidation.
