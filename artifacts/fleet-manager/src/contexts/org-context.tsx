import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { setActiveOrgIdGetter } from "@workspace/api-client-react";
import { useGetCurrentStaff, useListOrganizations, getGetCurrentStaffQueryKey, getListOrganizationsQueryKey } from "@/hooks/use-fleet";

const STORAGE_KEY = "fleet-manager:active-org-id";

// Module-level so the api-client-react fetch wrapper (which lives outside React) can read the
// currently selected org without a render cycle. Kept in sync with OrgProvider's state below.
let activeOrgIdRef: number | null = null;
setActiveOrgIdGetter(() => activeOrgIdRef);

interface Organization {
  id: number;
  name: string;
  slug: string;
  parentOrgId: number | null;
}

interface OrgContextValue {
  /** The organization whose data is currently being viewed/edited. */
  activeOrgId: number | null;
  activeOrg: Organization | null;
  /** The staff member's own organization -- always in `organizations`, never changes at runtime. */
  homeOrgId: number | null;
  /** Every organization the caller may switch into: their home org, plus all its descendants. */
  organizations: Organization[];
  /** True when the caller's home org has at least one child -- i.e. they can roll up / switch. */
  isHeadOffice: boolean;
  switchOrg: (orgId: number) => void;
  isLoading: boolean;
}

const OrgContext = createContext<OrgContextValue | null>(null);

export function OrgProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { isSignedIn } = useAuth();
  const { data: staff, isLoading: staffLoading } = useGetCurrentStaff({
    query: { queryKey: getGetCurrentStaffQueryKey(), staleTime: Infinity, enabled: !!isSignedIn },
  });
  const { data: organizations, isLoading: orgsLoading } = useListOrganizations({
    query: { queryKey: getListOrganizationsQueryKey(), enabled: !!staff },
  });

  const [activeOrgId, setActiveOrgIdState] = useState<number | null>(() => {
    if (typeof window === "undefined") return null;
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored ? Number(stored) : null;
  });

  // Once we know the reachable set, fall back to the home org if nothing (valid) was selected yet.
  useEffect(() => {
    if (!staff || !organizations) return;
    const validIds = organizations.map((o) => o.id);
    if (activeOrgId === null || !validIds.includes(activeOrgId)) {
      setActiveOrgIdState(staff.orgId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staff, organizations]);

  useEffect(() => {
    activeOrgIdRef = activeOrgId;
    if (activeOrgId !== null && typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, String(activeOrgId));
    }
  }, [activeOrgId]);

  function switchOrg(orgId: number) {
    setActiveOrgIdState(orgId);
    activeOrgIdRef = orgId;
    // Every org-scoped query needs to refetch under the new X-Org-Id header.
    queryClient.invalidateQueries();
  }

  const value = useMemo<OrgContextValue>(() => {
    const orgs = organizations ?? [];
    return {
      activeOrgId,
      activeOrg: orgs.find((o) => o.id === activeOrgId) ?? null,
      homeOrgId: staff?.orgId ?? null,
      organizations: orgs,
      isHeadOffice: orgs.length > 1,
      switchOrg,
      isLoading: staffLoading || orgsLoading,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeOrgId, organizations, staff, staffLoading, orgsLoading]);

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

export function useOrgContext(): OrgContextValue {
  const ctx = useContext(OrgContext);
  if (!ctx) throw new Error("useOrgContext must be used within an OrgProvider");
  return ctx;
}
