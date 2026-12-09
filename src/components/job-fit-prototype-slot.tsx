import * as React from 'react';

export const JobFitPrototypeContext = React.createContext<React.ComponentType | null>(null);

export function JobFitPrototypeSlot() {
  const Prototype = React.useContext(JobFitPrototypeContext);
  return Prototype && <React.Suspense fallback={null}><Prototype /></React.Suspense>;
}
