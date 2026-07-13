import { z } from "zod/v4";

export type VehicleCategory = "escooter" | "ebike" | "car" | "truck" | "equipment";
export type VehicleAttributes = Record<string, string | number | boolean | null>;

// Which category-specific keys are valid -- and their types -- lives here rather
// than as columns on the vehicles table or fields in the OpenAPI contract, so
// adding a new per-category attribute (e.g. VIN for cars, cargo capacity for
// equipment) is a one-line change here instead of a DB migration + API bump.
const attributeSchemasByCategory: Record<VehicleCategory, z.ZodTypeAny> = {
  escooter: z.strictObject({}),
  ebike: z.strictObject({}),
  car: z.strictObject({
    licensePlate: z.string().min(1).nullable().optional(),
    dailyRate: z.number().min(0).nullable().optional(),
  }),
  truck: z.strictObject({
    licensePlate: z.string().min(1).nullable().optional(),
    dailyRate: z.number().min(0).nullable().optional(),
  }),
  equipment: z.strictObject({
    dailyRate: z.number().min(0).nullable().optional(),
  }),
};

/** Keys a partner is allowed to self-serve via the partner portal, regardless of category. */
export const PARTNER_EDITABLE_ATTRIBUTE_KEYS = new Set(["licensePlate", "dailyRate"]);

/**
 * Validates a vehicle's `attributes` object against the fields allowed for its category.
 * Returns the parsed (defaulted/stripped-of-undefined) attributes on success, or an error
 * message describing the first problem found.
 */
export function validateVehicleAttributes(
  category: VehicleCategory,
  attributes: Record<string, unknown> | null | undefined,
): { data: VehicleAttributes; error?: undefined } | { data?: undefined; error: string } {
  const schema = attributeSchemasByCategory[category];
  const parsed = schema.safeParse(attributes ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path.join(".");
    return { error: path ? `attributes.${path}: ${issue.message}` : parsed.error.message };
  }
  return { data: parsed.data as VehicleAttributes };
}

/** Restricts an attributes patch to keys a partner may self-serve, validated against the vehicle's category. */
export function validatePartnerVehicleAttributes(
  category: VehicleCategory,
  attributes: Record<string, unknown> | null | undefined,
): { data: VehicleAttributes; error?: undefined } | { data?: undefined; error: string } {
  if (attributes) {
    const disallowed = Object.keys(attributes).filter((key) => !PARTNER_EDITABLE_ATTRIBUTE_KEYS.has(key));
    if (disallowed.length > 0) {
      return { error: `Partners cannot set: ${disallowed.join(", ")}` };
    }
  }
  return validateVehicleAttributes(category, attributes);
}
