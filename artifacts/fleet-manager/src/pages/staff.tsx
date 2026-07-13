import React from "react";
import { Shell } from "@/components/shared/shell";
import { useListStaff, useUpdateStaff, usePermissions } from "@/hooks/use-fleet";
import { Button } from "@/components/ui/button";
import { 
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow 
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { StaffRole } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListStaffQueryKey } from "@/hooks/use-fleet";
import { useOrgContext } from "@/contexts/org-context";
import { toast } from "sonner";
import { format } from "date-fns";
import { Redirect } from "wouter";

export default function Staff() {
  const permissions = usePermissions();
  const { activeOrg, organizations, isHeadOffice } = useOrgContext();
  if (!permissions.isAdmin) {
    return <Redirect to="/dashboard" />;
  }

  const { data: staff = [], isLoading } = useListStaff();
  const updateMut = useUpdateStaff();
  const queryClient = useQueryClient();

  const handleRoleChange = (id: number, role: StaffRole) => {
    updateMut.mutate({ id, data: { role } }, {
      onSuccess: () => {
        toast.success("Staff role updated");
        queryClient.invalidateQueries({ queryKey: getListStaffQueryKey() });
      },
      onError: (err: any) => toast.error(err.message)
    });
  };

  const handleOrgChange = (id: number, orgId: number) => {
    updateMut.mutate({ id, data: { orgId } }, {
      onSuccess: () => {
        toast.success("Staff moved to new organization");
        queryClient.invalidateQueries({ queryKey: getListStaffQueryKey() });
      },
      onError: (err: any) => toast.error(err.message)
    });
  };

  return (
    <Shell>
      <div className="p-8 max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Staff Management</h1>
          <p className="text-muted-foreground mt-1">
            Manage platform access and roles{activeOrg ? ` for ${activeOrg.name}` : ""}.
          </p>
        </div>

        <div className="bg-white border rounded-lg shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                {isHeadOffice && <TableHead>Organization</TableHead>}
                <TableHead>Joined</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={isHeadOffice ? 5 : 4} className="text-center py-8">Loading staff...</TableCell></TableRow>
              ) : staff.length === 0 ? (
                <TableRow><TableCell colSpan={isHeadOffice ? 5 : 4} className="text-center py-8 text-muted-foreground">No staff found.</TableCell></TableRow>
              ) : (
                staff.map(s => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-muted-foreground">{s.email || '-'}</TableCell>
                    <TableCell>
                      <Select 
                        value={s.role} 
                        onValueChange={(val: any) => handleRoleChange(s.id, val)}
                        disabled={updateMut.isPending}
                      >
                        <SelectTrigger className="w-[140px] h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="admin">Administrator</SelectItem>
                          <SelectItem value="ops">Operations</SelectItem>
                          <SelectItem value="mechanic">Mechanic</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    {isHeadOffice && (
                      <TableCell>
                        <Select
                          value={String(s.orgId)}
                          onValueChange={(val) => handleOrgChange(s.id, Number(val))}
                          disabled={updateMut.isPending}
                        >
                          <SelectTrigger className="w-[160px] h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {organizations.map((org) => (
                              <SelectItem key={org.id} value={String(org.id)}>{org.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                    )}
                    <TableCell className="text-xs text-muted-foreground">
                      {format(new Date(s.createdAt), "MMM d, yyyy")}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </Shell>
  );
}
