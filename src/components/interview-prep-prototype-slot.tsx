import * as React from 'react';

export const InterviewPrepPrototypeContext = React.createContext<React.ComponentType | null>(null);

export function InterviewPrepPrototypeSlot() {
  const Prototype = React.useContext(InterviewPrepPrototypeContext);
  return Prototype && <React.Suspense fallback={null}><Prototype /></React.Suspense>;
}
