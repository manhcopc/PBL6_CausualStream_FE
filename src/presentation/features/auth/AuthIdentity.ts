import { createContext, useContext } from 'react';

export type Identity = { email: string; signOut: () => Promise<void> };
export const IdentityContext = createContext<Identity>({ email: 'Chế độ cục bộ', signOut: async () => {} });
export const useIdentity = () => useContext(IdentityContext);
