import * as React from 'react';

export const RoleSuggestionsPrototypeContext = React.createContext<React.ComponentType | null>(null);

export function RoleSuggestionsPrototypeSlot() {
  const Prototype = React.useContext(RoleSuggestionsPrototypeContext);
  return Prototype && <React.Suspense fallback={null}><Prototype /></React.Suspense>;
}
