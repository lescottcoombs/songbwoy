import { 
  useListOrganizations,
  useCreateOrganization,
  useGetOrganizationsRollupSummary,
  useGetFleetSummary, 
  useGetCurrentStaff, 
  useListStaff, 
  useUpdateStaff,
  useListVehicles, 
  useCreateVehicle, 
  useUpdateVehicle, 
  useDeleteVehicle,
  useListZones, 
  useCreateZone, 
  useUpdateZone, 
  useDeleteZone,
  useListRatePlans, 
  useCreateRatePlan, 
  useUpdateRatePlan, 
  useDeleteRatePlan,
  useListMaintenanceLogs, 
  useCreateMaintenanceLog, 
  useListAlerts, 
  useListRides, 
  useCreateRide, 
  useUpdateRide,
  getListOrganizationsQueryKey,
  getGetOrganizationsRollupSummaryQueryKey,
  getGetFleetSummaryQueryKey,
  getGetCurrentStaffQueryKey,
  getListStaffQueryKey,
  getListVehiclesQueryKey,
  getListZonesQueryKey,
  getListRatePlansQueryKey,
  getListMaintenanceLogsQueryKey,
  getListAlertsQueryKey,
  getListRidesQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

// Export standard hooks
export {
  useListOrganizations,
  useCreateOrganization,
  useGetOrganizationsRollupSummary,
  useGetFleetSummary, 
  useGetCurrentStaff, 
  useListStaff, 
  useUpdateStaff,
  useListVehicles, 
  useCreateVehicle, 
  useUpdateVehicle, 
  useDeleteVehicle,
  useListZones, 
  useCreateZone, 
  useUpdateZone, 
  useDeleteZone,
  useListRatePlans, 
  useCreateRatePlan, 
  useUpdateRatePlan, 
  useDeleteRatePlan,
  useListMaintenanceLogs, 
  useCreateMaintenanceLog, 
  useListAlerts, 
  useListRides, 
  useCreateRide, 
  useUpdateRide,
  
  getListOrganizationsQueryKey,
  getGetOrganizationsRollupSummaryQueryKey,
  getGetFleetSummaryQueryKey,
  getGetCurrentStaffQueryKey,
  getListStaffQueryKey,
  getListVehiclesQueryKey,
  getListZonesQueryKey,
  getListRatePlansQueryKey,
  getListMaintenanceLogsQueryKey,
  getListAlertsQueryKey,
  getListRidesQueryKey
};

// Also export a centralized permission checker hook
export function usePermissions() {
  const { data: staff } = useGetCurrentStaff({ query: { queryKey: getGetCurrentStaffQueryKey(), staleTime: Infinity } });
  
  const role = staff?.role || 'ops'; // fallback
  
  return {
    role,
    isAdmin: role === 'admin',
    isOps: role === 'ops',
    isMechanic: role === 'mechanic',
    
    canManageStaff: role === 'admin',
    canManagePricing: role === 'admin',
    canManageVehicles: role === 'admin' || role === 'ops',
    canManageZones: role === 'admin' || role === 'ops',
    canManageRides: role === 'admin' || role === 'ops',
    // Mechanics can update vehicles (status/battery/etc) but not create/delete
    canUpdateVehicleState: role === 'admin' || role === 'ops' || role === 'mechanic',
    // Only admins can create sub-organizations or move staff between orgs
    canManageOrganizations: role === 'admin',
  };
}
