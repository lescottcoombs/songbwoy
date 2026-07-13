export const BRAND = {
  name: "IslandGlide",
  fullName: "IslandGlide Fleet Ops",
  shortName: "IG",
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
  }
};
