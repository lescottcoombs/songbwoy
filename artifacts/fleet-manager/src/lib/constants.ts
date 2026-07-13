export const BRAND = {
  name: "VONZUU",
  fullName: "VONZUU Fleet Ops",
  shortName: "VZ",
};

export const COLORS = {
  status: {
    available: "hsl(160 85% 40%)", // Mint
    in_ride: "hsl(210 90% 50%)", // Blue
    low_battery: "hsl(43 100% 50%)", // Amber
    maintenance: "hsl(350 85% 55%)", // Red
    out_of_service: "hsl(220 10% 45%)", // Gray
  },
  severity: {
    warning: "hsl(43 100% 50%)",
    critical: "hsl(350 85% 55%)",
  }
};

export const LABELS = {
  status: {
    available: "Available",
    in_ride: "In Ride",
    low_battery: "Low Battery",
    maintenance: "Maintenance",
    out_of_service: "Out of Service",
  },
  alertSeverity: {
    warning: "Warning",
    critical: "Critical",
  },
  alertKind: {
    low_battery: "Low Battery",
    maintenance_flagged: "Maintenance Flagged",
    out_of_service: "Out of Service",
    maintenance_overdue: "Service Overdue",
  },
  zoneType: {
    operating_area: "Operating Area",
    parking_hub: "Parking Hub",
    no_ride: "No Ride",
    no_parking: "No Parking",
  },
  vehicleCategory: {
    escooter: "E-Scooter",
    ebike: "E-Bike",
    car: "Car",
    truck: "Truck",
    equipment: "Equipment",
  },
  ownership: {
    in_house: "In-House",
    partner: "Partner",
  },
  pricingModel: {
    per_minute: "Per-Minute",
    hourly_daily: "Hourly/Daily",
  },
  bookingStatus: {
    reserved: "Reserved",
    active: "Active",
    completed: "Completed",
    cancelled: "Cancelled",
  },
  bookingRateType: {
    hourly: "Hourly",
    daily: "Daily",
  },
};

export const BOOKABLE_CATEGORIES = ["car", "truck", "equipment"] as const;
export const RIDE_CATEGORIES = ["escooter", "ebike"] as const;

// Which category-specific `attributes` keys apply to each vehicle category, and how to
// present/edit them. Adding a new attribute (e.g. VIN, cargo capacity) is just a new entry
// here + a matching entry in the API server's vehicleAttributes.ts -- no schema migration.
export type VehicleAttributeFieldDef = {
  key: string;
  label: string;
  type: "text" | "number";
  placeholder?: string;
};

export const VEHICLE_ATTRIBUTE_FIELDS: Record<string, VehicleAttributeFieldDef[]> = {
  escooter: [],
  ebike: [],
  car: [
    { key: "licensePlate", label: "License Plate", type: "text", placeholder: "e.g. PJ-4521" },
    { key: "dailyRate", label: "Daily Rate Override ($)", type: "number", placeholder: "Uses rate plan if blank" },
  ],
  truck: [
    { key: "licensePlate", label: "License Plate", type: "text", placeholder: "e.g. PJ-4521" },
    { key: "dailyRate", label: "Daily Rate Override ($)", type: "number", placeholder: "Uses rate plan if blank" },
  ],
  equipment: [
    { key: "dailyRate", label: "Daily Rate Override ($)", type: "number", placeholder: "Uses rate plan if blank" },
  ],
};
