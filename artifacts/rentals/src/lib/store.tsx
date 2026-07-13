import React, { createContext, useContext, useState, useEffect } from 'react';

type RiderContextType = {
  riderName: string | null;
  setRiderName: (name: string) => void;
  orgId: number | null;
  setOrgId: (id: number) => void;
  logout: () => void;
};

const RiderContext = createContext<RiderContextType | undefined>(undefined);

export function RiderProvider({ children }: { children: React.ReactNode }) {
  const [riderName, setRiderNameState] = useState<string | null>(() => {
    return localStorage.getItem('vonzuu_rider_name') || null;
  });
  
  const [orgId, setOrgIdState] = useState<number | null>(() => {
    const saved = localStorage.getItem('vonzuu_org_id');
    return saved ? parseInt(saved, 10) : null;
  });

  const setRiderName = (name: string) => {
    localStorage.setItem('vonzuu_rider_name', name);
    setRiderNameState(name);
  };

  const setOrgId = (id: number) => {
    localStorage.setItem('vonzuu_org_id', id.toString());
    setOrgIdState(id);
  };

  const logout = () => {
    localStorage.removeItem('vonzuu_rider_name');
    localStorage.removeItem('vonzuu_org_id');
    setRiderNameState(null);
    setOrgIdState(null);
  };

  return (
    <RiderContext.Provider value={{ riderName, setRiderName, orgId, setOrgId, logout }}>
      {children}
    </RiderContext.Provider>
  );
}

export const useRider = () => {
  const ctx = useContext(RiderContext);
  if (!ctx) throw new Error('useRider must be used within a RiderProvider');
  return ctx;
};
