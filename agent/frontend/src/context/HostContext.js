import React, { createContext, useContext } from 'react';
import { useHostContext } from '../hooks/useHostContext';

const HostContext = createContext({ context: {}, userToken: null });

export function HostContextProvider({ children }) {
  const value = useHostContext();
  return <HostContext.Provider value={value}>{children}</HostContext.Provider>;
}

export function useHost() {
  return useContext(HostContext);
}
